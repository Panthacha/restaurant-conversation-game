// Server code only (route handlers): a Supabase client acting as the signed-in visitor, read
// from the request's own cookies (this also works inside a streamed response).
import { createServerClient, parseCookieHeader } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, isSupabaseConfigured } from "./supabase";

export function supabaseForRequest(request: Request): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  const sent = parseCookieHeader(request.headers.get("cookie") ?? "");
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: { getAll: () => sent.map(({ name, value }) => ({ name, value: value ?? "" })), setAll: () => {} },
  });
}

/** The visitor's account, confirmed by Supabase (a forged cookie gets null). */
export async function verifiedUser(sb: SupabaseClient): Promise<User | null> {
  const { data } = await sb.auth.getUser();
  return data.user ?? null;
}

/**
 * The secret that lets this server do what browsers may not: spend AI quota and save scores.
 * The database keeps only its SHA-256 hash (private.ai_quota_key, see supabase/ai_quota.sql).
 */
export const serverSecret = () => process.env.AI_QUOTA_SECRET || null;
