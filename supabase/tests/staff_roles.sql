-- Run against a disposable database after schema.sql (or after upgrading with staff_roles.sql).
-- A final rollback removes all fixtures.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-a001-000000000001', 'student-a@staff-test.invalid'),
  ('00000000-0000-4000-a001-000000000002', 'student-b@staff-test.invalid'),
  ('00000000-0000-4000-a001-000000000003', 'teacher-a@staff-test.invalid'),
  ('00000000-0000-4000-a001-000000000004', 'admin@staff-test.invalid'),
  ('00000000-0000-4000-a001-000000000005', 'teacher-unassigned@staff-test.invalid');
update public.profiles set role = 'admin' where email = 'admin@staff-test.invalid';
update public.profiles set role = 'teacher' where email in ('teacher-a@staff-test.invalid', 'teacher-unassigned@staff-test.invalid');
insert into public.test_results (user_id, form, score, total)
  select id, 'pre', 2, 3 from public.profiles where email in ('student-a@staff-test.invalid', 'student-b@staff-test.invalid');
insert into public.level_attempts (user_id, level_id, stars)
  select id, 'r1', 2 from public.profiles where email in ('student-a@staff-test.invalid', 'student-b@staff-test.invalid');
insert into public.practice_results (user_id, kind, correct, total)
  select id, 'vocab', 2, 3 from public.profiles where email in ('student-a@staff-test.invalid', 'student-b@staff-test.invalid');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-a001-000000000004', true);
update public.profiles set managed_classroom = 'TEST-A' where email in ('student-a@staff-test.invalid','teacher-a@staff-test.invalid');
update public.profiles set managed_classroom = 'TEST-B' where email = 'student-b@staff-test.invalid';
insert into public.content (kind, id, data) values ('question', 'staff-role-test', '{}');
do $$
begin
  assert (select count(*) from public.profiles where email like '%@staff-test.invalid') = 5, 'admin did not see accounts';
  assert not exists(select 1 from public.test_results where user_id::text like '00000000-0000-4000-a001-%'), 'admin saw someone else’s test';
  begin
    update public.profiles set role = 'student' where id = auth.uid();
    raise exception 'admin changed their own role';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-a001-000000000003', true);
do $$
begin
  assert (select count(*) from public.profiles where role = 'student') = 1, 'teacher saw the wrong roster';
  assert (select array_agg(user_id::text) from public.test_results) = array['00000000-0000-4000-a001-000000000001'], 'teacher saw the wrong test rows';
  assert (select count(*) from public.level_attempts) = 1, 'teacher saw the wrong attempt rows';
  assert (select count(*) from public.practice_results) = 1, 'teacher saw the wrong practice rows';
  update public.profiles set display_name = 'changed' where email = 'student-a@staff-test.invalid';
  assert not found, 'teacher changed a student profile';
  begin
    update public.profiles set managed_classroom = 'TEST-B' where id = auth.uid();
    raise exception 'teacher reassigned their own classroom';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.content (kind, id, data) values ('question', 'staff-role-denied', '{}');
    raise exception 'teacher inserted game content';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-a001-000000000005', true);
do $$ begin
  assert not exists(select 1 from public.test_results), 'unassigned teacher saw test results';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-a001-000000000002', true);
update public.profiles set classroom = 'TEST-A' where id = auth.uid();
do $$
begin
  assert (select array_agg(user_id::text) from public.test_results) = array['00000000-0000-4000-a001-000000000002'], 'student saw someone else’s test';
  begin
    update public.profiles set role = 'teacher' where id = auth.uid();
    raise exception 'student changed their own role';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-a001-000000000003', true);
do $$ begin
  assert not exists(select 1 from public.profiles where email = 'student-b@staff-test.invalid'), 'self-reported classroom changed the roster';
end $$;

rollback;
