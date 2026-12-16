import dialoguesData from "@/data/dialogues.json";
import questionsData from "@/data/questions.json";
import type { DialogueTree, Question } from "./types";

// The built-in conversations and questions, and how the teacher's edits (rows of the Supabase
// `content` table) lay over them. No React here, so server routes can use it too (lib/content.ts
// is the browser side).

export const builtInDialogues = dialoguesData as unknown as Record<string, DialogueTree>;
export const builtInQuestions = questionsData as Question[];

export interface Overrides {
  dialogue: Record<string, DialogueTree>;
  question: Record<string, Question>;
}

export const NO_OVERRIDES: Overrides = { dialogue: {}, question: {} };

// Rows of the `content` table → the teacher's edits.
export function overridesFromRows(rows: { kind: string; id: string; data: unknown }[]): Overrides {
  const out: Overrides = { dialogue: {}, question: {} };
  for (const row of rows) {
    if (row.kind === "dialogue") out.dialogue[row.id] = row.data as DialogueTree;
    if (row.kind === "question") out.question[row.id] = { ...(row.data as Question), id: row.id };
  }
  return out;
}

export function mergeQuestions(overrides: Record<string, Question>) {
  const merged = builtInQuestions.map((q) => overrides[q.id] ?? q);
  const added = Object.values(overrides).filter((q) => !builtInQuestions.some((b) => b.id === q.id));
  return [...merged, ...added].filter((q) => !q.deleted);
}
