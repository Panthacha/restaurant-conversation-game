import { NextResponse } from "next/server";
import type { GrammarCheckResult } from "@/lib/types";
import { takeAiQuota } from "@/lib/aiQuota";

// Checks a learner's own English sentence with an LLM (advisor feedback 6.1). Grading and all
// built-in content stay local; this is the only route that calls out to a third party, and only
// with the sentence the learner typed, never their name or email.

const MODEL = "gemini-flash-lite-latest";
const MAX_LEN = 300;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    correct: { type: "BOOLEAN", description: "true if the sentence has no grammar or spelling errors" },
    corrected: { type: "STRING", description: "the sentence rewritten correctly (unchanged if already correct)" },
    errors: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          issue: { type: "STRING", description: "the specific mistake, in English, e.g. \"subject-verb agreement\"" },
          explainTh: { type: "STRING", description: "a short, friendly explanation in Thai for a Thai high-school student" },
        },
        required: ["issue", "explainTh"],
      },
    },
  },
  required: ["correct", "corrected", "errors"],
};

const prompt = (text: string) => `You are a patient English teacher for Thai high-school students (CEFR A2-B1).
A student wrote this sentence for a restaurant role-play game:

"${text}"

Check it for grammar, spelling and word-choice mistakes. Keep feedback encouraging and simple.
Reply with JSON matching the given schema only: no markdown, no extra commentary.`;

// Gemini's reply is checked before it reaches the page: a malformed or oversized answer becomes an
// error instead of breaking the practice screen.
function readResult(raw: string): GrammarCheckResult | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  const r = value as Partial<GrammarCheckResult> | null;
  if (!r || typeof r.correct !== "boolean" || typeof r.corrected !== "string" || !Array.isArray(r.errors)) return null;
  const errors = r.errors
    .filter((e): e is GrammarCheckResult["errors"][number] => typeof e?.issue === "string" && typeof e?.explainTh === "string")
    .slice(0, 5)
    .map((e) => ({ issue: e.issue.slice(0, 120), explainTh: e.explainTh.slice(0, 400) }));
  const corrected = r.corrected.trim().slice(0, MAX_LEN * 2);
  if (!r.correct && !corrected) return null;
  return { correct: r.correct && errors.length === 0, corrected, errors };
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "ยังไม่ได้ตั้งค่า AI ตรวจไวยากรณ์ (GEMINI_API_KEY)" }, { status: 503 });
  }
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "ตรวจไวยากรณ์ได้จากหน้าเกมเท่านั้น" }, { status: 403 });
  }

  let text: string;
  try {
    const body = await request.json();
    text = String(body?.text ?? "").trim();
  } catch {
    return NextResponse.json({ error: "ข้อมูลที่ส่งมาไม่ถูกต้อง" }, { status: 400 });
  }
  if (!text) return NextResponse.json({ error: "พิมพ์ประโยคก่อนนะ" }, { status: 400 });
  if (text.length > MAX_LEN) return NextResponse.json({ error: `ประโยคยาวเกินไป (สูงสุด ${MAX_LEN} ตัวอักษร)` }, { status: 400 });
  // Spend quota only for a sentence that will really be sent (supabase/ai_quota.sql).
  const refused = await takeAiQuota("grammar", request);
  if (refused) return NextResponse.json({ error: refused }, { status: 429 });

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt(text) }] }],
        generationConfig: { responseMimeType: "application/json", responseSchema: RESPONSE_SCHEMA },
      }),
      // A loaded or newly-released model can hang far longer than a learner will wait.
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      console.error("Gemini grammar check failed:", res.status, await res.text());
      return NextResponse.json({ error: "ตรวจไวยากรณ์ไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
    }
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return NextResponse.json({ error: "ตรวจไวยากรณ์ไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
    const result = readResult(raw);
    if (!result) {
      console.warn("Gemini grammar check returned an unexpected shape");
      return NextResponse.json({ error: "ตรวจไวยากรณ์ไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("Gemini grammar check error:", err);
    return NextResponse.json({ error: "ตรวจไวยากรณ์ไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
  }
}
