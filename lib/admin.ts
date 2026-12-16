import { getSupabase } from "./supabase";
import { reloadContent } from "./content";
import type { DbProfile, LevelAttempt, PracticeResult, Records, TestResult } from "./types";

// Database policies scope teachers to their assigned classroom.

type WithUser<T> = T & { user_id: string };

export interface ClassData {
  profiles: DbProfile[];
  attempts: WithUser<LevelAttempt>[];
  practice: WithUser<PracticeResult>[];
  tests: WithUser<TestResult>[];
}

// Supabase returns at most 1,000 rows per request, so whole tables are read a page at a time.
const PAGE = 1000;
async function readAll<T>(table: string, columns: string, order: string): Promise<{ rows: T[]; error: string | null }> {
  const sb = getSupabase();
  if (!sb) return { rows: [], error: "ยังไม่ได้ตั้งค่า Supabase" };
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb.from(table).select(columns).order(order).order("id").range(from, from + PAGE - 1);
    if (error) return { rows, error: error.message };
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) return { rows, error: null };
  }
}

export async function fetchClassData(): Promise<{ data: ClassData | null; error: string | null }> {
  if (!getSupabase()) return { data: null, error: "ยังไม่ได้ตั้งค่า Supabase" };
  const [profiles, attempts, practice, tests] = await Promise.all([
    readAll<DbProfile>("profiles", "id, display_name, email, avatar, classroom, managed_classroom, role, created_at", "display_name"),
    readAll<WithUser<LevelAttempt>>("level_attempts", "user_id, level_id, stars, score, guests, created_at", "created_at"),
    readAll<WithUser<PracticeResult>>("practice_results", "user_id, kind, correct, total, points, created_at", "created_at"),
    readAll<WithUser<TestResult>>("test_results", "user_id, form, score, total, by_skill, answers, created_at", "created_at"),
  ]);
  const error = profiles.error ?? attempts.error ?? practice.error ?? tests.error;
  if (error) return { data: null, error };
  const students = profiles.rows.filter((p) => p.role === "student" && p.managed_classroom);
  const ids = new Set(students.map(p => p.id));
  return { data: { profiles: students, attempts: attempts.rows.filter(r => ids.has(r.user_id)), practice: practice.rows.filter(r => ids.has(r.user_id)), tests: tests.rows.filter(r => ids.has(r.user_id)) }, error: null };
}

export function fetchAccounts() {
  return readAll<DbProfile>("profiles", "id, display_name, email, avatar, classroom, managed_classroom, role, created_at", "display_name");
}

// One student's records out of the class data.
export function recordsOf(data: ClassData, userId: string): Records {
  return {
    attempts: data.attempts.filter((a) => a.user_id === userId),
    practice: data.practice.filter((p) => p.user_id === userId),
    tests: data.tests.filter((t) => t.user_id === userId),
  };
}

export async function saveAccountAccess(userId: string, role: DbProfile["role"], classroom: string) {
  const sb = getSupabase();
  if (!sb) return "ยังไม่ได้ตั้งค่า Supabase";
  const { data, error } = await sb.from("profiles")
    .update({ role, managed_classroom: role === "admin" ? "" : classroom.trim() })
    .eq("id", userId).select("id").maybeSingle();
  return error?.message ?? (data ? null : "ไม่พบสิทธิ์แก้ไขบัญชีนี้");
}

// --- editing conversations and questions -------------------------------------------------------

export async function saveContent(kind: "dialogue" | "question", id: string, data: object) {
  const sb = getSupabase();
  if (!sb) return "ยังไม่ได้ตั้งค่า Supabase";
  const { error } = await sb.from("content").upsert({ kind, id, data, updated_at: new Date().toISOString() });
  if (!error) reloadContent();
  return error?.message ?? null;
}

// Removes the teacher's version, so the built-in one (if any) is used again.
export async function resetContent(kind: "dialogue" | "question", id: string) {
  const sb = getSupabase();
  if (!sb) return "ยังไม่ได้ตั้งค่า Supabase";
  const { error } = await sb.from("content").delete().eq("kind", kind).eq("id", id);
  if (!error) reloadContent();
  return error?.message ?? null;
}
