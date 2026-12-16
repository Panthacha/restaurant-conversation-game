-- Restaurant Conversation Game: database for Supabase.
-- Run it once in the Supabase dashboard: SQL Editor → New query → paste this file → Run.
-- Safe to run again after changes: it creates what is missing and replaces functions and policies.
--
-- Who can see what (row-level security):
--   * a learner reads and adds only their own results, and edits only their own name/class/avatar;
--   * a teacher reads results only for the assigned roster; an admin manages accounts and content;
--   * the leaderboard function shares only names, classes and totals, never emails or answers.

-- Profiles ---------------------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text not null default '',
  avatar text,
  classroom text not null default '',
  role text not null default 'student' check (role in ('student', 'teacher', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists managed_classroom text not null default '';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('student', 'teacher', 'admin'));
create index if not exists profiles_managed_classroom_idx on public.profiles (managed_classroom, id) where role = 'student';

create schema if not exists private;

-- Only the authenticated teacher's roster is returned. The player's editable classroom is not used.
create or replace function private.teaching_roster()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select pupil.id
  from public.profiles as teacher
  join public.profiles as pupil on pupil.managed_classroom = teacher.managed_classroom
  where teacher.id = (select auth.uid())
    and teacher.role = 'teacher'
    and teacher.managed_classroom <> ''
    and pupil.role = 'student';
$$;
revoke execute on function private.teaching_roster() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.teaching_roster() to authenticated;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

-- Every new auth account gets a student profile, using its name metadata when available.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 15))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.protect_role()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is not null then
    if new.id is distinct from old.id or new.email is distinct from old.email then
      raise exception 'account identity cannot be edited here' using errcode = '42501';
    end if;
    if new.role is distinct from old.role or new.managed_classroom is distinct from old.managed_classroom then
      if not public.is_admin() or (old.id = actor and new.role is distinct from old.role) then
        raise exception 'account access cannot be edited by this user' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_role on public.profiles;
create trigger protect_role
  before update on public.profiles
  for each row execute function public.protect_role();

-- Results ----------------------------------------------------------------------------------------

-- One played level: stars for the level, points, and every guest's conversation (replies, how they
-- were given, and what the speech recogniser heard).
create table if not exists public.level_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  level_id text not null,
  stars smallint not null check (stars between 0 and 3),
  score integer not null default 0 check (score between 0 and 5000),
  guests jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists level_attempts_user_idx on public.level_attempts (user_id, created_at);

-- One practice round (10 questions).
create table if not exists public.practice_results (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null,
  correct integer not null check (correct >= 0),
  total integer not null check (total > 0 and correct <= total),
  points integer not null default 0 check (points between 0 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists practice_results_user_idx on public.practice_results (user_id, created_at);

-- The pre-test and post-test: one result each per learner.
create table if not exists public.test_results (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  form text not null check (form in ('pre', 'post')),
  score integer not null check (score >= 0),
  total integer not null check (total > 0 and score <= total),
  by_skill jsonb not null default '{}',
  answers jsonb not null default '[]',
  created_at timestamptz not null default now(),
  unique (user_id, form)
);

-- Teacher edits ----------------------------------------------------------------------------------

-- Conversations and questions edited or added by a teacher; the game lays them over the built-in
-- ones in data/ (kind 'dialogue': id = dialogue tree id; kind 'question': id = question id).
create table if not exists public.content (
  kind text not null check (kind in ('dialogue', 'question')),
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  primary key (kind, id)
);

-- Pet World account saves (also available as the standalone pet_progress.sql migration).
create table if not exists public.pet_progress (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 65536),
  revision bigint not null default 1 check (revision > 0)
);

alter table public.pet_progress enable row level security;
revoke all on public.pet_progress from public, anon, authenticated;
grant select, insert, update on public.pet_progress to authenticated;

drop policy if exists "pet progress: read own" on public.pet_progress;
create policy "pet progress: read own" on public.pet_progress
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "pet progress: add own" on public.pet_progress;
create policy "pet progress: add own" on public.pet_progress
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "pet progress: edit own" on public.pet_progress;
create policy "pet progress: edit own" on public.pet_progress
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Row-level security -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.level_attempts enable row level security;
alter table public.practice_results enable row level security;
alter table public.test_results enable row level security;
alter table public.content enable row level security;

drop policy if exists "profiles: read own, teachers read all" on public.profiles;
create policy "profiles: read own, teachers read all" on public.profiles
  for select to authenticated using (
    id = (select auth.uid()) or (select public.is_admin()) or id in (select private.teaching_roster())
  );

drop policy if exists "profiles: edit own, teachers edit all" on public.profiles;
create policy "profiles: edit own, teachers edit all" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

drop policy if exists "attempts: read own, teachers read all" on public.level_attempts;
create policy "attempts: read own, teachers read all" on public.level_attempts
  for select to authenticated using (
    user_id = (select auth.uid()) or user_id in (select private.teaching_roster())
  );
-- No insert policy: results are saved by the server (record_* functions below).
drop policy if exists "attempts: add own" on public.level_attempts;
drop policy if exists "attempts: teachers delete" on public.level_attempts;

drop policy if exists "practice: read own, teachers read all" on public.practice_results;
create policy "practice: read own, teachers read all" on public.practice_results
  for select to authenticated using (
    user_id = (select auth.uid()) or user_id in (select private.teaching_roster())
  );
-- No insert policy: results are saved by the server (record_* functions below).
drop policy if exists "practice: add own" on public.practice_results;
drop policy if exists "practice: teachers delete" on public.practice_results;

drop policy if exists "tests: read own, teachers read all" on public.test_results;
create policy "tests: read own, teachers read all" on public.test_results
  for select to authenticated using (
    user_id = (select auth.uid()) or user_id in (select private.teaching_roster())
  );
-- No insert policy: results are saved by the server (record_* functions below).
drop policy if exists "tests: add own" on public.test_results;
drop policy if exists "tests: teachers delete" on public.test_results;

drop policy if exists "content: everyone reads" on public.content;
create policy "content: everyone reads" on public.content
  for select to anon, authenticated using (true);
drop policy if exists "content: teachers add" on public.content;
create policy "content: teachers add" on public.content
  for insert to authenticated with check (public.is_admin());
drop policy if exists "content: teachers edit" on public.content;
create policy "content: teachers edit" on public.content
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "content: teachers delete" on public.content;
create policy "content: teachers delete" on public.content
  for delete to authenticated using (public.is_admin());

grant usage on schema public to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert on public.level_attempts, public.practice_results, public.test_results to authenticated;
revoke delete on public.level_attempts, public.practice_results, public.test_results from authenticated;
grant select on public.content to anon, authenticated;
grant insert, update, delete on public.content to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- Leaderboard ------------------------------------------------------------------------------------

-- Learners ordered by stars (best per level), then points (best score per level + practice points).
create or replace function public.leaderboard(p_classroom text default null)
returns table (user_id uuid, display_name text, avatar text, classroom text, stars integer, points integer, levels_done integer)
language sql stable security definer set search_path = ''
as $$
  -- One row per (user, level): the best attempt as a whole (most stars, then highest score),
  -- so stars and score always come from the same attempt instead of mixing each field's best
  -- across different attempts (which could show a stars/score combo no single attempt earned).
  with best as (
    select distinct on (a.user_id, a.level_id) a.user_id, a.level_id, a.stars, a.score
    from public.level_attempts a
    order by a.user_id, a.level_id, a.stars desc, a.score desc
  ), levels as (
    select b.user_id, sum(b.stars)::int as stars, sum(b.score)::int as score, (count(*) filter (where b.stars > 0))::int as levels_done
    from best b
    group by b.user_id
  ), practice as (
    select p.user_id, sum(p.points)::int as points
    from public.practice_results p
    group by p.user_id
  )
  select pr.id, pr.display_name, pr.avatar, pr.classroom,
         coalesce(l.stars, 0), coalesce(l.score, 0) + coalesce(pt.points, 0), coalesce(l.levels_done, 0)
  from public.profiles pr
  left join levels l on l.user_id = pr.id
  left join practice pt on pt.user_id = pr.id
  where pr.role = 'student' and (p_classroom is null or pr.classroom = p_classroom)
  order by 5 desc, 6 desc, pr.display_name
  limit 200;
$$;

revoke execute on function public.leaderboard(text) from public, anon;
grant execute on function public.leaderboard(text) to authenticated;

-- AI usage limit ---------------------------------------------------------------------------------
-- (Same as supabase/ai_quota.sql.)

create schema if not exists private;

create table if not exists private.ai_quota_key (
  id boolean primary key default true check (id),
  secret_hash text not null
);

create table if not exists private.ai_usage (
  bucket text not null,
  window_start timestamptz not null,
  used integer not null default 0,
  primary key (bucket, window_start)
);

alter table private.ai_quota_key enable row level security;
alter table private.ai_usage enable row level security;
revoke all on private.ai_quota_key, private.ai_usage from public, anon, authenticated;

-- Counts one call of p_kind ('voice' or 'grammar') for p_client (a user id, or a hashed address
-- for guests) and says whether it may go ahead:
--   'ok'     allowed
--   'client' this learner has used their share for the minute
--   'minute' the whole game has reached its per-minute cap
--   'day'    the whole game has reached its daily cap
create or replace function public.take_ai_quota(p_secret text, p_kind text, p_client text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  per_client integer;
  per_minute integer;
  per_day integer;
  minute_start timestamptz := date_trunc('minute', now());
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok';
  n integer;
begin
  if p_secret is null or not exists (
    select 1 from private.ai_quota_key
    where secret_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  case p_kind
    when 'voice' then per_client := 6; per_minute := 40; per_day := 1500;
    when 'grammar' then per_client := 10; per_minute := 60; per_day := 3000;
    else raise exception 'unknown kind %', p_kind using errcode = '22023';
  end case;
  if p_client is null or length(p_client) not between 1 and 100 then
    raise exception 'bad client' using errcode = '22023';
  end if;

  -- Check the totals before counting, so refused calls don't fill the shared buckets.
  if coalesce((select used from private.ai_usage where bucket = p_kind || ':day' and window_start = day_start), 0) >= per_day then
    return 'day';
  end if;
  if coalesce((select used from private.ai_usage where bucket = p_kind || ':minute' and window_start = minute_start), 0) >= per_minute then
    return 'minute';
  end if;

  insert into private.ai_usage as u (bucket, window_start, used)
  values (p_kind || ':client:' || p_client, minute_start, 1)
  on conflict (bucket, window_start) do update set used = u.used + 1
  returning used into n;
  if n > per_client then
    return 'client';
  end if;

  insert into private.ai_usage as u (bucket, window_start, used) values (p_kind || ':minute', minute_start, 1)
  on conflict (bucket, window_start) do update set used = u.used + 1;
  insert into private.ai_usage as u (bucket, window_start, used) values (p_kind || ':day', day_start, 1)
  on conflict (bucket, window_start) do update set used = u.used + 1;

  -- Now and then, drop counters older than two days.
  if random() < 0.02 then
    delete from private.ai_usage where window_start < now() - interval '2 days';
  end if;
  return 'ok';
end;
$$;

revoke execute on function public.take_ai_quota(text, text, text) from public;
grant execute on function public.take_ai_quota(text, text, text) to anon, authenticated;

-- Set or rotate the secret (replace the placeholder with the AI_QUOTA_SECRET value, run this line
-- in the SQL Editor only, and don't save it in any file):
-- insert into private.ai_quota_key (id, secret_hash)
--   values (true, encode(sha256(convert_to('<AI_QUOTA_SECRET>', 'UTF8')), 'hex'))
--   on conflict (id) do update set secret_hash = excluded.secret_hash;

-- Server-side scoring (also in supabase/server_scoring.sql) ---------------------------------------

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
