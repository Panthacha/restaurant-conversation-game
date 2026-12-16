-- Shared limit on AI calls (voice analysis and grammar check), counted in the database so every
-- Vercel instance sees the same totals. Run once in Supabase SQL Editor; safe to run again.
--
-- Only the game's server may spend quota: take_ai_quota() needs AI_QUOTA_SECRET, which lives in
-- the Vercel environment. The database keeps only its SHA-256 hash (set it with the statement at
-- the end, never commit the secret itself). Without the right secret the call is refused.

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
