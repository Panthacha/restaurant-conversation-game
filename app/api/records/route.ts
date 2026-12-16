import { NextResponse } from "next/server";
import { builtInDialogues, mergeQuestions, overridesFromRows } from "@/lib/contentData";
import { gradePractice, gradeTest, scoreLevel } from "@/lib/scoring";
import { serverSecret, supabaseForRequest, verifiedUser } from "@/lib/serverSupabase";
import type { DialogueTree } from "@/lib/types";

// Saves a signed-in learner's level attempt, practice round or test. The browser sends what the
// learner did (replies, plates, chosen answers); this route works out the stars and points with
// lib/scoring.ts and stores them through security-definer functions that only accept calls made
// with the server secret (supabase/server_scoring.sql). Browsers can no longer insert results.

export const runtime = "nodejs";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
const MAX_BODY = 200_000;

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail("บันทึกผลได้จากหน้าเกมเท่านั้น", 403);
  const secret = serverSecret();
  const sb = supabaseForRequest(request);
  if (!secret || !sb) return fail("ยังไม่ได้ตั้งค่าการบันทึกผลบนเซิร์ฟเวอร์", 503);
  if (Number(request.headers.get("content-length")) > MAX_BODY) return fail("ข้อมูลใหญ่เกินไป", 413);

  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return fail("ข้อมูลใหญ่เกินไป", 413);
    body = JSON.parse(text);
  } catch {
    return fail("ข้อมูลที่ส่งมาไม่ถูกต้อง", 400);
  }

  const user = await verifiedUser(sb);
  if (!user) return fail("ต้องเข้าสู่ระบบก่อนบันทึกผล", 401);

  // The teacher's edited conversations and questions count, exactly as the game showed them.
  const { data: rows, error: contentError } = await sb.from("content").select("kind, id, data");
  if (contentError) return fail("โหลดเนื้อหาไม่สำเร็จ ลองใหม่อีกครั้ง", 502);
  const edits = overridesFromRows(rows ?? []);
  const dialogues = { ...builtInDialogues, ...edits.dialogue } as Record<string, DialogueTree>;
  const questions = mergeQuestions(edits.question);

  let call: { fn: string; args: Record<string, unknown>; result: unknown };
  if (body.type === "level") {
    const scored = scoreLevel(String(body.level_id), body.guests, dialogues);
    if (!scored.ok) return fail(`ผลการเล่นไม่ถูกต้อง (${scored.error})`, 422);
    const v = scored.value;
    call = { fn: "record_level_attempt", args: { p_level: v.level_id, p_stars: v.stars, p_score: v.score, p_guests: v.guests }, result: v };
  } else if (body.type === "practice") {
    const scored = gradePractice(body.kind, body.seed, body.levels, body.choices, dialogues, questions);
    if (!scored.ok) return fail(`ผลแบบฝึกไม่ถูกต้อง (${scored.error})`, 422);
    const v = scored.value;
    call = { fn: "record_practice", args: { p_kind: v.kind, p_correct: v.correct, p_total: v.total, p_points: v.points }, result: v };
  } else if (body.type === "test") {
    const scored = gradeTest(body.form, body.answers, questions);
    if (!scored.ok) return fail(`ผลแบบทดสอบไม่ถูกต้อง (${scored.error})`, 422);
    const v = scored.value;
    call = { fn: "record_test", args: { p_form: v.form, p_score: v.score, p_total: v.total, p_by_skill: v.by_skill, p_answers: v.answers }, result: v };
  } else {
    return fail("ไม่รู้จักประเภทผลที่ส่งมา", 400);
  }

  const { error } = await sb.rpc(call.fn, { p_secret: secret, p_user: user.id, ...call.args });
  if (error) {
    if (error.code === "23505") return fail("ทำแบบทดสอบนี้ไปแล้ว", 409);
    if (error.code === "PT429") return fail("บันทึกผลถี่เกินไป รอสักครู่", 429);
    console.error(`Could not save ${body.type}:`, error.message);
    return fail("บันทึกผลไม่สำเร็จ ลองใหม่อีกครั้ง", 502);
  }
  return NextResponse.json(call.result, { headers: { "Cache-Control": "no-store" } });
}
