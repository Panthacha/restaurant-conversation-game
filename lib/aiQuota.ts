// Server code only (route handlers).
import { createHash } from "node:crypto";
import { createServerClient, parseCookieHeader } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL, isSupabaseConfigured } from "./supabase";

// Shared limit on Gemini calls, so a public URL can't drain the API quota. The counters live in
// Supabase (supabase/ai_quota.sql), so every serverless instance sees the same totals. Each
// learner is counted by their account, or, for guests, by a hash of their network address, so a
// whole classroom behind one school router isn't treated as a single guest unless nobody signed in.
//
// Without AI_QUOTA_SECRET or Supabase (local development), or if the database can't be reached,
// it falls back to a per-instance counter, which still slows down a single runaway client.

export type AiKind = "voice" | "grammar";

const MESSAGES: Record<string, string> = {
  client: "ใช้ AI ถี่เกินไป รอสักครู่แล้วลองใหม่นะ",
  minute: "ตอนนี้มีคนใช้ AI พร้อมกันหลายคน รอประมาณหนึ่งนาทีแล้วลองใหม่",
  day: "วันนี้ใช้ AI ครบโควตาของเกมแล้ว ลองใหม่พรุ่งนี้",
};

const LOCAL_PER_MINUTE: Record<AiKind, number> = { voice: 30, grammar: 30 };
const local: Record<AiKind, { ends: number; used: number }> = {
  voice: { ends: 0, used: 0 },
  grammar: { ends: 0, used: 0 },
};

function takeLocal(kind: AiKind) {
  const now = Date.now();
  if (now >= local[kind].ends) local[kind] = { ends: now + 60_000, used: 0 };
  if (local[kind].used >= LOCAL_PER_MINUTE[kind]) return MESSAGES.minute;
  local[kind].used++;
  return null;
}

function guestKey(request: Request) {
  // On Vercel the first x-forwarded-for entry is the visitor's address, set by the platform.
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return "guest:" + createHash("sha256").update(address).digest("hex").slice(0, 32);
}

/** Spends one AI call for this request. Returns null to go ahead, or a Thai message to show. */
export async function takeAiQuota(kind: AiKind, request: Request): Promise<string | null> {
  const secret = process.env.AI_QUOTA_SECRET;
  if (!secret || !isSupabaseConfigured) return takeLocal(kind);
  try {
    // Read the session from the request itself, which also works inside a streamed response.
    const sent = parseCookieHeader(request.headers.get("cookie") ?? "");
    const sb = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
      cookies: { getAll: () => sent.map(({ name, value }) => ({ name, value: value ?? "" })), setAll: () => {} },
    });
    // getUser() asks Supabase to confirm the session, so a forged cookie can't pick its bucket.
    const { data } = await sb.auth.getUser();
    const client = data.user ? `user:${data.user.id}` : guestKey(request);
    const { data: verdict, error } = await sb.rpc("take_ai_quota", { p_secret: secret, p_kind: kind, p_client: client });
    if (error) throw error;
    return verdict === "ok" ? null : (MESSAGES[verdict as string] ?? MESSAGES.minute);
  } catch (error) {
    console.warn("AI quota check failed, using the per-instance limit:", error instanceof Error ? error.message : error);
    return takeLocal(kind);
  }
}
