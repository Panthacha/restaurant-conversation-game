import { useEffect, useMemo, useSyncExternalStore } from "react";
import { getSupabase } from "./supabase";
import type { DialogueTree } from "./types";
import { builtInDialogues, mergeQuestions, NO_OVERRIDES, overridesFromRows, type Overrides } from "./contentData";

export { builtInDialogues, builtInQuestions, mergeQuestions, overridesFromRows } from "./contentData";

// Conversations and quiz questions: the built-in ones from data/, with the teacher's edits from the
// Supabase `content` table laid over them. An edited conversation replaces the built-in one with
// the same id; an edited question replaces its namesake, a new id adds a question, and
// `deleted: true` hides one.

const NONE = NO_OVERRIDES;
type Snapshot = { overrides: Overrides | null };
const SERVER: Snapshot = { overrides: null };

let snapshot: Snapshot = { overrides: null };
let loading = false;
const listeners = new Set<() => void>();

async function fetchOverrides(): Promise<Overrides> {
  const sb = getSupabase();
  if (!sb) return NONE;
  const { data, error } = await sb.from("content").select("kind, id, data");
  if (error) {
    console.error("Could not load edited content:", error.message);
    return NONE;
  }
  return overridesFromRows(data ?? []);
}

function ensureLoaded() {
  if (snapshot.overrides || loading) return;
  loading = true;
  fetchOverrides().then((overrides) => {
    loading = false;
    snapshot = { overrides };
    listeners.forEach((l) => l());
  });
}

// After the teacher saves an edit: fetch the content again everywhere it is shown.
export function reloadContent() {
  snapshot = { overrides: null };
  listeners.forEach((l) => l());
  ensureLoaded();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useContent() {
  const current = useSyncExternalStore(subscribe, () => snapshot, () => SERVER);
  useEffect(ensureLoaded, [current]);
  return useMemo(() => {
    const o = current.overrides ?? NONE;
    return {
      ready: current.overrides !== null,
      dialogues: { ...builtInDialogues, ...o.dialogue } as Record<string, DialogueTree>,
      questions: mergeQuestions(o.question),
      edited: o,
    };
  }, [current]);
}
