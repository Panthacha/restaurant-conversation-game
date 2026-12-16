-- Account-owned Pet World saves. Run after schema.sql on existing projects.
begin;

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

notify pgrst, 'reload schema';

commit;
