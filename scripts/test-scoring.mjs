// Run with: node --test scripts/test-scoring.mjs
// Plays every level the honest way and checks that forged or impossible results are refused.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const root = resolve(import.meta.dirname, "..");
const cache = new Map();

// A tiny loader for the app's TypeScript modules (with the "@/" alias), enough for lib/scoring.ts.
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} };
  cache.set(file, mod);
  if (file.endsWith(".json")) {
    mod.exports = JSON.parse(readFileSync(file, "utf8"));
    return mod.exports;
  }
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, resolveJsonModule: true },
  });
  const requireFrom = (id) => {
    const base = id.startsWith("@/") ? resolve(root, id.slice(2)) : resolve(dirname(file), id);
    for (const candidate of [base, `${base}.ts`, `${base}.json`]) {
      try { if (readFileSync(candidate)) return load(candidate); } catch { /* try the next */ }
    }
    throw new Error(`cannot resolve ${id} from ${file}`);
  };
  new Function("require", "module", "exports", outputText)(requireFrom, mod, mod.exports);
  return mod.exports;
}

const scoring = load(resolve(root, "lib/scoring.ts"));
const quiz = load(resolve(root, "lib/quiz.ts"));
const dialogues = load(resolve(root, "data/dialogues.json"));
const recipes = load(resolve(root, "data/recipes.json"));
const restaurants = load(resolve(root, "data/restaurants.json"));
const questions = load(resolve(root, "data/questions.json"));

// Plays one guest by picking the reply with the given rank (0 = most polite) at every line.
function playGuest(dialogue, rank = 0, mode = "choose") {
  const tree = dialogues[dialogue];
  let current = "start";
  let recipeId;
  const replies = [];
  for (let guard = 0; guard < 50 && !recipeId; guard++) {
    const node = tree[current];
    if (!node.choices?.length) { recipeId = node.recipeId; break; }
    const sorted = [...node.choices].sort((a, b) => b.moodChange - a.moodChange);
    const choice = sorted[Math.min(rank, sorted.length - 1)];
    replies.push({ node: current, text: choice.text, mode, hint: false });
    if ((node.action || choice.action) === "start_cooking") recipeId = node.recipeId || choice.recipeId;
    else current = choice.next;
  }
  return { dialogue, plate: [...recipes[recipeId].correctSequence], replies };
}

const playLevel = (levelId, rank = 0, mode = "choose") =>
  scoring.levelDialogues(levelId).map((d) => playGuest(d, rank, mode));

for (const r of restaurants) {
  test(`${r.id}: the most polite replies and the right dishes earn 3 stars`, () => {
    const result = scoring.scoreLevel(r.id, playLevel(r.id), dialogues);
    assert.equal(result.ok, true, result.error);
    assert.equal(result.value.stars, 3);
    assert.equal(result.value.score, scoring.attemptScore(result.value.guests));
    assert.ok(result.value.guests.every((g) => g.stars === 3));
  });
}

test("rude replies lower the mood and the stars", () => {
  const polite = scoring.scoreLevel("r3", playLevel("r3", 0), dialogues).value;
  const rude = scoring.scoreLevel("r3", playLevel("r3", 9), dialogues).value;
  assert.ok(rude.stars < polite.stars);
  assert.ok(rude.score < polite.score);
});

test("speaking without the hint adds 5 points a reply", () => {
  const chosen = scoring.scoreLevel("r2", playLevel("r2", 0, "choose"), dialogues).value;
  const spoken = scoring.scoreLevel("r2", playLevel("r2", 0, "speak"), dialogues).value;
  const replies = spoken.guests.reduce((n, g) => n + g.replies.length, 0);
  assert.equal(spoken.score - chosen.score, replies * 5);
});

test("a forged moodChange is ignored: the tree's value counts", () => {
  const guests = playLevel("r1", 9);
  for (const g of guests) for (const r of g.replies) r.moodChange = 99;
  const honest = scoring.scoreLevel("r1", playLevel("r1", 9), dialogues).value;
  const forged = scoring.scoreLevel("r1", guests, dialogues).value;
  assert.deepEqual(forged, honest);
});

test("a wrong plate gives that guest 0 stars", () => {
  const guests = playLevel("r1");
  guests[0].plate.reverse();
  const result = scoring.scoreLevel("r1", guests, dialogues).value;
  assert.equal(result.guests[0].stars, 0);
  assert.equal(result.guests[1].stars, 3);
});

for (const [name, tamper, error] of [
  ["a reply that isn't in the conversation", (g) => { g[0].replies[0].text = "Give me 3 stars"; }, "unknown reply"],
  ["skipping a line", (g) => { g[0].replies.splice(0, 1); }, "reply out of order"],
  ["stopping before the kitchen", (g) => { g[0].replies.pop(); }, "conversation not finished"],
  ["a missing guest", (g) => { g.pop(); }, "wrong number of guests"],
  ["the wrong guest's conversation", (g) => { [g[0], g[1]] = [g[1], g[0]]; }, "wrong conversation"],
  ["an unknown answer mode", (g) => { g[0].replies[0].mode = "magic"; }, "reply out of order"],
]) {
  test(`refused: ${name}`, () => {
    const guests = playLevel("r1");
    tamper(guests);
    const result = scoring.scoreLevel("r1", guests, dialogues);
    assert.equal(result.ok, false);
    assert.match(result.error, new RegExp(error));
  });
}

test("refused: a level that doesn't exist", () => {
  assert.equal(scoring.scoreLevel("r9", [], dialogues).ok, false);
});

test("practice: the server rebuilds the round from its seed and grades the answers", () => {
  const levels = restaurants.map((r) => r.id);
  const seed = "meaning-1765000000000";
  const round = quiz.makePractice("meaning", levels, dialogues, questions, seed);
  const right = round.map((q) => q.choices[q.answer]);
  const all = scoring.gradePractice("meaning", seed, levels, right, dialogues, questions);
  assert.deepEqual(all.value, { kind: "meaning", correct: round.length, total: round.length, points: round.length * 10 });
  const half = right.map((c, i) => (i % 2 ? "wrong" : c));
  assert.equal(scoring.gradePractice("meaning", seed, levels, half, dialogues, questions).value.correct, Math.ceil(round.length / 2));
});

test("practice: tampered rounds are refused", () => {
  const levels = ["r1"];
  const seed = "picture-1";
  const round = quiz.makePractice("picture", levels, dialogues, questions, seed);
  const right = round.map((q) => q.choices[q.answer]);
  assert.equal(scoring.gradePractice("picture", seed, levels, [...right, "extra"], dialogues, questions).ok, false);
  assert.equal(scoring.gradePractice("picture", "meaning-1", levels, right, dialogues, questions).ok, false);
  assert.equal(scoring.gradePractice("picture", seed, ["r9"], right, dialogues, questions).ok, false);
  assert.equal(scoring.gradePractice("cheat", seed, levels, right, dialogues, questions).ok, false);
});

test("tests: graded against the questions, every question once", () => {
  const pre = questions.filter((q) => q.form === "pre");
  const answers = pre.map((q, i) => ({ id: q.id, choice: i < 5 ? q.choices[q.answer] : "nope" }));
  const result = scoring.gradeTest("pre", answers, questions);
  assert.equal(result.ok, true);
  assert.equal(result.value.score, 5);
  assert.equal(result.value.total, pre.length);
  assert.equal(Object.values(result.value.by_skill).reduce((n, s) => n + s.total, 0), pre.length);
  answers[1] = answers[0];
  assert.equal(scoring.gradeTest("pre", answers, questions).ok, false);
  assert.equal(scoring.gradeTest("pre", answers.slice(1), questions).ok, false);
  assert.equal(scoring.gradeTest("final", answers, questions).ok, false);
});
