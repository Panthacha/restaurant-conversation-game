-- Existing deployments: run once in Supabase SQL Editor before deploying the staff portals.
-- The migration preserves existing accounts, roles and learning records.
begin;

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

drop policy if exists "profiles: read own, teachers read all" on public.profiles;
create policy "profiles: read own, teachers read all" on public.profiles
  for select to authenticated using (
    id = (select auth.uid()) or (select public.is_admin()) or id in (select private.teaching_roster())
  );

drop policy if exists "attempts: read own, teachers read all" on public.level_attempts;
create policy "attempts: read own, teachers read all" on public.level_attempts
  for select to authenticated using (
    user_id = (select auth.uid()) or user_id in (select private.teaching_roster())
  );
drop policy if exists "attempts: teachers delete" on public.level_attempts;

drop policy if exists "practice: read own, teachers read all" on public.practice_results;
create policy "practice: read own, teachers read all" on public.practice_results
  for select to authenticated using (
    user_id = (select auth.uid()) or user_id in (select private.teaching_roster())
  );
drop policy if exists "practice: teachers delete" on public.practice_results;

drop policy if exists "tests: read own, teachers read all" on public.test_results;
create policy "tests: read own, teachers read all" on public.test_results
  for select to authenticated using (
    user_id = (select auth.uid()) or user_id in (select private.teaching_roster())
  );
drop policy if exists "tests: teachers delete" on public.test_results;
revoke delete on public.level_attempts, public.practice_results, public.test_results from authenticated;

commit;
