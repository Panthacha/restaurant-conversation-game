import { useGameStore } from "./store";
import { getSupabase, currentUserId } from "./supabase";
import type { LevelAttempt, PracticeResult, Records, TestResult } from "./types";

// Saving and loading what a learner has done. Everything is kept on the device (so guests have a
// dashboard too). When signed in, the result also goes to /api/records, which works the stars and
// points out again on the server from what the learner did (lib/scoring.ts) and stores them for the
// teacher, the ranking and other devices. The browser can't write scores to Supabase itself.

const now = () => new Date().toISOString();

async function submit(body: object) {
  if (!getSupabase() || !(await currentUserId())) return null;
  try {
    const res = await fetch("/api/records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("Could not save the result:", data.error ?? res.status);
      return null;
    }
    return data;
  } catch (error) {
    console.error("Could not save the result:", error);
    return null;
  }
}

export async function saveLevelAttempt(attempt: Omit<LevelAttempt, "created_at">) {
  useGameStore.getState().addAttempt({ ...attempt, created_at: now() });
  await submit({
    type: "level",
    level_id: attempt.level_id,
    guests: attempt.guests.map((g) => ({
      customer: g.customer,
      dialogue: g.dialogue,
      plate: g.plate ?? [],
      replies: g.replies.map(({ node, text, mode, hint, heard }) => ({ node, text, mode, hint, ...(heard ? { heard } : {}) })),
    })),
  });
}

/** `round` lets the server rebuild the same ten questions and grade the chosen answers. */
export async function savePractice(result: Omit<PracticeResult, "created_at">, round: { seed: string; levels: string[]; choices: string[] }) {
  useGameStore.getState().addPractice({ ...result, created_at: now() });
  await submit({ type: "practice", kind: result.kind, ...round });
}

export async function saveTest(result: Omit<TestResult, "created_at">) {
  useGameStore.getState().addTest({ ...result, created_at: now() });
  await submit({ type: "test", form: result.form, answers: result.answers.map(({ id, choice }) => ({ id, choice })) });
}

// A learner's whole history from Supabase (used when they sign in, and by the teacher's view).
export async function fetchRecords(userId: string): Promise<Records | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const [attempts, practice, tests] = await Promise.all([
    sb.from("level_attempts").select("level_id, stars, score, guests, created_at").eq("user_id", userId).order("created_at"),
    sb.from("practice_results").select("kind, correct, total, points, created_at").eq("user_id", userId).order("created_at"),
    sb.from("test_results").select("form, score, total, by_skill, answers, created_at").eq("user_id", userId).order("created_at"),
  ]);
  const error = attempts.error ?? practice.error ?? tests.error;
  if (error) {
    console.error("Could not load records:", error.message);
    return null;
  }
  return {
    attempts: (attempts.data ?? []) as LevelAttempt[],
    practice: (practice.data ?? []) as PracticeResult[],
    tests: (tests.data ?? []) as TestResult[],
  };
}

export { attemptScore } from "./scoring";

export const preTestDone = (records: Records) => records.tests.some((t) => t.form === "pre");
export const postTestDone = (records: Records) => records.tests.some((t) => t.form === "post");
