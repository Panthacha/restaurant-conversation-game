import restaurantsData from "@/data/restaurants.json";
import recipesData from "@/data/recipes.json";
import { makePractice, PRACTICE_KINDS, scoreBySkill, type PracticeKind } from "./quiz";
import type { DialogueTree, GuestRecord, LevelAttempt, PracticeResult, Question, ReplyRecord, TestForm, TestResult } from "./types";

// Scores worked out from what the learner did, not from numbers the browser sends. The server
// (app/api/records) replays every conversation against the dialogue trees, checks the plate against
// the recipe and grades quiz answers against the questions, then saves the result itself.
// The same rules run in the browser for guests and for the result screen.

export const MOOD_START = 50;
export const MOOD_HAPPY = 75;
export const MOOD_OK = 40;
export const PRACTICE_POINTS_EACH = 10;

const recipes = recipesData as Record<string, { correctSequence: string[] }>;

type Restaurant = { id: string; customers?: { dialogue?: string }[]; customer?: { dialogue?: string } };
const restaurants = restaurantsData as unknown as Restaurant[];

/** The dialogue tree of each guest a level serves, in order. */
export function levelDialogues(levelId: string): string[] | null {
  const r = restaurants.find((x) => x.id === levelId);
  if (!r) return null;
  const guests = r.customers ?? [r.customer ?? {}];
  return guests.map((c) => c.dialogue ?? levelId);
}

export const starsFor = (dishCorrect: boolean, mood: number) =>
  !dishCorrect ? 0 : mood >= MOOD_HAPPY ? 3 : mood >= MOOD_OK ? 2 : 1;

// Points for one level attempt: 100 per star, 10 per polite reply, 5 more for each reply said
// or typed without opening the hint.
export function attemptScore(guests: Pick<GuestRecord, "stars" | "replies">[]) {
  return guests.reduce(
    (sum, g) =>
      sum + g.stars * 100 + g.replies.reduce((s, r) => s + (r.moodChange > 0 ? 10 : 0) + (r.mode !== "choose" && !r.hint ? 5 : 0), 0),
    0
  );
}

export const levelStars = (guests: Pick<GuestRecord, "stars">[]) =>
  guests.length ? Math.round(guests.reduce((sum, g) => sum + g.stars, 0) / guests.length) : 0;

/** What the browser sends for one guest: their replies (as picked) and the plate that was served. */
export interface GuestInput {
  customer?: string;
  dialogue: string;
  plate: string[];
  replies: { node: string; text: string; mode: ReplyRecord["mode"]; hint: boolean; heard?: string }[];
}

export type Scored<T> = { ok: true; value: T } | { ok: false; error: string };

const MODES = new Set(["choose", "speak", "type"]);
const isStr = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;

/** Replays a level from the learner's replies and plates. Fails if any step isn't possible in the game. */
export function scoreLevel(levelId: string, input: unknown, dialogues: Record<string, DialogueTree>): Scored<Omit<LevelAttempt, "created_at">> {
  const expected = levelDialogues(levelId);
  if (!expected) return { ok: false, error: "unknown level" };
  if (!Array.isArray(input) || input.length !== expected.length) return { ok: false, error: "wrong number of guests" };

  const guests: GuestRecord[] = [];
  for (const [i, raw] of input.entries()) {
    const g = raw as GuestInput;
    if (!g || g.dialogue !== expected[i]) return { ok: false, error: `guest ${i + 1}: wrong conversation` };
    if (!Array.isArray(g.replies) || g.replies.length > 40 || !Array.isArray(g.plate) || g.plate.length > 40 || !g.plate.every((p) => isStr(p, 60))) {
      return { ok: false, error: `guest ${i + 1}: malformed` };
    }
    const tree = dialogues[g.dialogue];
    if (!tree?.start) return { ok: false, error: `guest ${i + 1}: missing conversation` };

    let current = "start";
    let mood = MOOD_START;
    let recipeId: string | undefined;
    const replies: ReplyRecord[] = [];
    for (const r of g.replies) {
      if (recipeId) return { ok: false, error: `guest ${i + 1}: reply after the kitchen opened` };
      if (!r || r.node !== current || !isStr(r.text, 400) || !MODES.has(r.mode) || typeof r.hint !== "boolean" || (r.heard !== undefined && !isStr(r.heard, 400))) {
        return { ok: false, error: `guest ${i + 1}: reply out of order` };
      }
      const node = tree[current];
      const choice = node?.choices?.find((c) => c.text === r.text);
      if (!node || !choice) return { ok: false, error: `guest ${i + 1}: unknown reply` };
      mood = Math.min(100, Math.max(0, mood + choice.moodChange * 25));
      replies.push({ node: r.node, text: r.text, moodChange: choice.moodChange, mode: r.mode, hint: r.hint, ...(r.heard ? { heard: r.heard } : {}) });
      if ((node.action || choice.action) === "start_cooking") recipeId = node.recipeId || choice.recipeId;
      else current = choice.next;
    }
    if (!recipeId) {
      // The conversation can also end on a line with a "Go to Kitchen" button.
      const end = tree[current];
      if (end?.action !== "start_cooking" || !end.recipeId) return { ok: false, error: `guest ${i + 1}: conversation not finished` };
      recipeId = end.recipeId;
    }
    const recipe = recipes[recipeId];
    if (!recipe) return { ok: false, error: `guest ${i + 1}: unknown recipe` };
    const dishCorrect = g.plate.length === recipe.correctSequence.length && g.plate.every((step, k) => step === recipe.correctSequence[k]);
    guests.push({
      customer: isStr(g.customer, 60) ? g.customer : "",
      dialogue: g.dialogue,
      recipeId,
      stars: starsFor(dishCorrect, mood),
      mood,
      replies,
      plate: g.plate,
    });
  }
  return { ok: true, value: { level_id: levelId, stars: levelStars(guests), score: attemptScore(guests), guests } };
}

/** Rebuilds a practice round from its seed and grades the chosen answers. */
export function gradePractice(
  kind: unknown, seed: unknown, levels: unknown, choices: unknown,
  dialogues: Record<string, DialogueTree>, questions: Question[],
): Scored<Omit<PracticeResult, "created_at">> {
  if (!PRACTICE_KINDS.some((k) => k.kind === kind)) return { ok: false, error: "unknown practice kind" };
  if (!isStr(seed, 80) || !seed.startsWith(`${kind}-`)) return { ok: false, error: "bad seed" };
  const known = new Set(restaurants.map((r) => r.id));
  if (!Array.isArray(levels) || !levels.length || levels.length > known.size || !levels.every((l) => known.has(l))) {
    return { ok: false, error: "bad levels" };
  }
  const round = makePractice(kind as PracticeKind, levels as string[], dialogues, questions, seed);
  if (!Array.isArray(choices) || choices.length !== round.length || !choices.every((c) => isStr(c, 400))) {
    return { ok: false, error: "answers don't match the round" };
  }
  const correct = round.filter((q, i) => choices[i] === q.choices[q.answer]).length;
  return { ok: true, value: { kind: kind as string, correct, total: round.length, points: correct * PRACTICE_POINTS_EACH } };
}

/** Grades a pre-test or post-test: every question of the form answered once. */
export function gradeTest(form: unknown, answers: unknown, questions: Question[]): Scored<Omit<TestResult, "created_at">> {
  if (form !== "pre" && form !== "post") return { ok: false, error: "unknown test" };
  const items = questions.filter((q) => q.form === form);
  if (!Array.isArray(answers) || answers.length !== items.length) return { ok: false, error: "answers don't match the test" };
  const byId = new Map(answers.map((a) => [a?.id, a?.choice]));
  if (byId.size !== items.length) return { ok: false, error: "duplicate answers" };
  const graded: TestResult["answers"] = [];
  for (const q of items) {
    const choice = byId.get(q.id);
    if (!isStr(choice, 400)) return { ok: false, error: `missing answer for ${q.id}` };
    graded.push({ id: q.id, choice, correct: choice === q.choices[q.answer] });
  }
  const correct = graded.map((a) => a.correct);
  return {
    ok: true,
    value: { form: form as TestForm, score: correct.filter(Boolean).length, total: items.length, by_skill: scoreBySkill(items, correct), answers: graded },
  };
}
