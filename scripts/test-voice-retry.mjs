// Run with: node --test scripts/test-voice-retry.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const root = resolve(import.meta.dirname, "..");
const requireFixture = createRequire(import.meta.url);
const alias = id => resolve(root, id.slice(2));
function load(relativePath, resolveImport) {
  const source = readFileSync(resolve(root, relativePath), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  const mod = { exports: {} };
  const testProcess = { env: { GEMINI_API_KEY: "mock-key", AI_VOICE_ENABLED: "true" } };
  new Function("require", "module", "exports", "process", outputText)(resolveImport, mod, mod.exports, testProcess);
  return mod.exports;
}
const speaking = load("lib/speakingPractice.ts", id => requireFixture(alias(id)));
const voiceStream = load("lib/voiceAnalysisStream.ts", requireFixture);
// Without AI_QUOTA_SECRET the quota falls back to its per-instance counter, which these tests cover.
const loadQuota = () => load("lib/aiQuota.ts", id => id === "./serverSupabase"
  ? { serverSecret: () => null, supabaseForRequest: () => null, verifiedUser: async () => null } : requireFixture(id));

function testClip() {
  const clip = Buffer.alloc(44 + speaking.SAMPLE_RATE * 2);
  clip.write("RIFF");
  clip.writeUInt32LE(clip.length - 8, 4);
  clip.write("WAVEfmt ", 8);
  clip.writeUInt32LE(16, 16);
  clip.writeUInt16LE(1, 20);
  clip.writeUInt16LE(1, 22);
  clip.writeUInt32LE(speaking.SAMPLE_RATE, 24);
  clip.writeUInt32LE(speaking.SAMPLE_RATE * 2, 28);
  clip.writeUInt16LE(2, 32);
  clip.writeUInt16LE(16, 34);
  clip.write("data", 36);
  clip.writeUInt32LE(clip.length - 44, 40);
  return clip;
}

function setup(t) {
  t.mock.method(console, "warn", () => {});
  const quota = loadQuota();
  const { POST } = load("app/api/analyze-voice/route.ts", id =>
    id === "@/lib/speakingPractice" ? speaking : id === "@/lib/voiceAnalysisStream" ? voiceStream
      : id === "@/lib/aiQuota" ? quota : requireFixture(id));
  return (prompt, signal, accept = "application/json") => POST(new Request(`http://localhost/api/analyze-voice?prompt=${prompt}`, {
    method: "POST", headers: { "Content-Type": "audio/wav", Accept: accept }, body: testClip(), signal,
  }));
}

const result = () => Response.json({ candidates: [{ content: { parts: [{
  text: JSON.stringify({ status: "clear", goal: "met", heard: "Example", summary: "ชัดเจน", tips: [] }),
}] } }] });

for (const [prompt, mode, goal] of [["r1-greet", "repeat", "not_assessed"], ["r2-vegetarian", "role-play", "met"]]) {
  test(`${mode} automatically sends the identical clip after a 503`, async t => {
    const analyze = setup(t);
    const bodies = [];
    const signals = [];
    t.mock.method(global, "fetch", async (_, options) => {
      bodies.push(options.body);
      signals.push(options.signal);
      return bodies.length === 1 ? new Response(null, { status: 503 }) : result();
    });
    const response = await analyze(prompt);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).goal, goal);
    assert.equal(bodies.length, 2);
    assert.equal(bodies[0], bodies[1]);
    assert.equal(signals[0], signals[1]);
    assert.match(JSON.parse(bodies[0]).contents[0].parts[0].text, new RegExp(`Mode: ${mode}`));
  });

  test(`${mode} reports the retry while the second Gemini call is still pending`, { timeout: 4000 }, async t => {
    const analyze = setup(t);
    const second = Promise.withResolvers();
    let calls = 0;
    t.mock.method(global, "fetch", async () => ++calls === 1 ? new Response(null, { status: 503 }) : second.promise);
    const response = await analyze(prompt, undefined, voiceStream.VOICE_STREAM_TYPE);
    const retry = Promise.withResolvers();
    let finished = false;
    const reading = voiceStream.readVoiceAnalysis(response, retry.resolve).then(feedback => {
      finished = true;
      return feedback;
    });
    try {
      await retry.promise;
      assert.equal(calls, 2);
      assert.equal(finished, false);
    } finally { second.resolve(result()); }
    assert.equal((await reading).goal, goal);
  });
}

test("no progress notification on first-attempt success", async t => {
  const analyze = setup(t);
  t.mock.method(global, "fetch", async () => result());
  const response = await analyze("r1-greet", undefined, voiceStream.VOICE_STREAM_TYPE);
  const feedback = await voiceStream.readVoiceAnalysis(response, () => assert.fail("unexpected retry message"));
  assert.equal(feedback.heard, "Example");
});

for (const prompt of ["r1-greet", "r2-vegetarian"]) {
  test(`${prompt} offers another attempt after two 503s and accepts the same clip`, async t => {
    const analyze = setup(t);
    const bodies = [];
    t.mock.method(global, "fetch", async (_, options) => {
      bodies.push(options.body);
      return bodies.length <= 2 ? new Response(null, { status: 503 }) : result();
    });
    const response = await analyze(prompt, undefined, voiceStream.VOICE_STREAM_TYPE);
    let retries = 0;
    await assert.rejects(voiceStream.readVoiceAnalysis(response, () => { retries++; }), {
      name: "VoiceAnalysisError", canRetryClip: true, message: /ไม่ต้องอัดใหม่/,
    });
    assert.equal(retries, 1);
    const manual = await analyze(prompt, undefined, voiceStream.VOICE_STREAM_TYPE);
    assert.equal((await voiceStream.readVoiceAnalysis(manual, () => assert.fail("unexpected retry"))).heard, "Example");
    assert.deepEqual(bodies, [bodies[0], bodies[0], bodies[0]]);
  });
}

test("feature-disabled 503 does not offer to resend the clip", async () => {
  const response = new Response(JSON.stringify({ error: "ระบบวิเคราะห์เสียงยังไม่เปิดใช้งาน" }), { status: 503 });
  await assert.rejects(voiceStream.readVoiceAnalysis(response, () => assert.fail("unexpected retry")), {
    name: "VoiceAnalysisError", canRetryClip: false,
  });
});

for (const [upstream, expected, count] of [[503, 503, 2], [429, 429, 1], [400, 502, 1], [200, 200, 1]]) {
  test(`${upstream} yields ${expected} after ${count} request(s)`, async t => {
    const analyze = setup(t);
    const fetch = t.mock.method(global, "fetch", async () => upstream === 200
      ? result() : new Response(null, { status: upstream }));
    const response = await analyze("r1-greet");
    assert.equal(response.status, expected);
    assert.equal(fetch.mock.callCount(), count);
    if (upstream === 503) {
      const { error, code } = await response.json();
      assert.match(error, /ไม่ต้องอัดใหม่/);
      assert.equal(code, voiceStream.VOICE_PROVIDER_BUSY);
    }
  });
}

test("cancelling during the wait prevents the second request", async t => {
  const analyze = setup(t);
  const controller = new AbortController();
  const fetch = t.mock.method(global, "fetch", async () => {
    setTimeout(() => controller.abort(), 10);
    return new Response(null, { status: 503 });
  });
  assert.equal((await analyze("r1-greet", controller.signal)).status, 400);
  assert.equal(fetch.mock.callCount(), 1);
});

test("the automatic retry cannot exceed the provider request budget", async t => {
  const analyze = setup(t);
  let calls = 0;
  t.mock.method(global, "fetch", async () => ++calls === 30
    ? new Response(null, { status: 503 }) : result());
  for (let i = 0; i < 29; i++) assert.equal((await analyze("r1-greet")).status, 200);
  assert.equal((await analyze("r1-greet")).status, 503);
  assert.equal((await analyze("r1-greet")).status, 429);
  assert.equal(calls, 30);
});
