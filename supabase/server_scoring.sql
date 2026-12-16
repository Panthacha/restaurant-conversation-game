-- Scores are worked out on the server (app/api/records with lib/scoring.ts), not in the browser.
-- Browsers lose the right to insert results; the server saves them through the functions below,
-- which accept only calls made with the server secret (the same AI_QUOTA_SECRET whose hash is in
-- private.ai_quota_key; run supabase/ai_quota.sql first). Run once in Supabase SQL Editor; safe to
-- run again. Results saved earlier stay as they are.

create schema if not exists private;

create or replace function private.server_call_allowed(p_secret text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_secret is not null and exists (
    select 1 from private.ai_quota_key
    where secret_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex'));
$$;
revoke execute on function private.server_call_allowed(text) from public, anon, authenticated;

-- Checks shared by the three functions: the server secret, a real learner, and a flood limit.
create or replace function private.check_result_call(p_secret text, p_user uuid, p_table text, p_per_minute integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  recent integer;
begin
  if not private.server_call_allowed(p_secret) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_user is null or not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'unknown learner' using errcode = '22023';
  end if;
  execute format('select count(*) from public.%I where user_id = $1 and created_at > now() - interval ''1 minute''', p_table)
    into recent using p_user;
  if recent >= p_per_minute then
    raise exception 'too many results' using errcode = 'PT429';
  end if;
end;
$$;
revoke execute on function private.check_result_call(text, uuid, text, integer) from public, anon, authenticated;

create or replace function public.record_level_attempt(
  p_secret text, p_user uuid, p_level text, p_stars integer, p_score integer, p_guests jsonb)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  new_id bigint;
begin
  perform private.check_result_call(p_secret, p_user, 'level_attempts', 10);
  insert into public.level_attempts (user_id, level_id, stars, score, guests)
  values (p_user, p_level, p_stars, p_score, p_guests)
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.record_practice(
  p_secret text, p_user uuid, p_kind text, p_correct integer, p_total integer, p_points integer)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  new_id bigint;
begin
  perform private.check_result_call(p_secret, p_user, 'practice_results', 20);
  insert into public.practice_results (user_id, kind, correct, total, points)
  values (p_user, p_kind, p_correct, p_total, p_points)
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.record_test(
  p_secret text, p_user uuid, p_form text, p_score integer, p_total integer, p_by_skill jsonb, p_answers jsonb)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  new_id bigint;
begin
  perform private.check_result_call(p_secret, p_user, 'test_results', 5);
  insert into public.test_results (user_id, form, score, total, by_skill, answers)
  values (p_user, p_form, p_score, p_total, p_by_skill, p_answers)
  returning id into new_id;
  return new_id;
end;
$$;

revoke execute on function public.record_level_attempt(text, uuid, text, integer, integer, jsonb) from public;
revoke execute on function public.record_practice(text, uuid, text, integer, integer, integer) from public;
revoke execute on function public.record_test(text, uuid, text, integer, integer, jsonb, jsonb) from public;
grant execute on function public.record_level_attempt(text, uuid, text, integer, integer, jsonb) to anon, authenticated;
grant execute on function public.record_practice(text, uuid, text, integer, integer, integer) to anon, authenticated;
grant execute on function public.record_test(text, uuid, text, integer, integer, jsonb, jsonb) to anon, authenticated;

-- Browsers may no longer add results themselves (reading and the teachers' deletes are unchanged).
drop policy if exists "attempts: add own" on public.level_attempts;
drop policy if exists "practice: add own" on public.practice_results;
drop policy if exists "tests: add own" on public.test_results;
