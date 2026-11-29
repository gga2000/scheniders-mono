-- Behaviour test for public.log_team_notification (the bell's team lines),
-- run against its newest definition in packages/supabase/migrations (see
-- run.sh).
--
-- Rules under test (new-merchant test on shop #100167, 29 Nov: the bell said
-- «انضم lm إلى الفريق» on the shop's first day):
--   - the member who made the shop (sign-up, a demo store) posts nothing;
--   - every member after them posts one "joined" line under their own name;
--   - the actor is the signed-in person, else the admin who added them;
--   - a member with no name gets no English placeholder in the row;
--   - a role change posts one urgent-enough line with both roles; nothing
--     else about a membership posts anything;
--   - nobody but the database itself may run the trigger function.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

INSERT INTO public.tenants (id, business_name) VALUES
  ('20000000-0000-4000-8000-00000000000a', 'lm'),
  ('20000000-0000-4000-8000-00000000000b', 'متجر تجريبي');

-- Sign-up stores the shop's name as the owner's display name.
INSERT INTO public.user_profiles (id, email, display_name) VALUES
  ('21000000-0000-4000-8000-000000000001', 'owner@example.test', 'lm'),
  ('21000000-0000-4000-8000-000000000002', 'sara@example.test', 'سارة'),
  ('21000000-0000-4000-8000-000000000003', 'nameless@example.test', '   '),
  ('21000000-0000-4000-8000-000000000004', 'omar@example.test', 'عمر'),
  ('21000000-0000-4000-8000-000000000005', 'waiting@example.test', 'Waiting');

-- Sign-up writes the owner's membership with the service role.
SELECT set_config('test.uid', '', false);
INSERT INTO public.tenant_members (tenant_id, user_id, role, status, joined_at)
VALUES ('20000000-0000-4000-8000-00000000000a', '21000000-0000-4000-8000-000000000001', 'admin', 'active', now());
SELECT pg_temp.check((SELECT count(*) FROM public.notifications) = 0,
  'the owner who made the shop did not join a team');

-- The owner sets their own name, then adds Sara from Settings (create-user:
-- the service role writes, invited_by names the admin).
UPDATE public.user_profiles SET display_name = 'علي' WHERE id = '21000000-0000-4000-8000-000000000001';
INSERT INTO public.tenant_members (tenant_id, user_id, role, status, joined_at, invited_by)
VALUES ('20000000-0000-4000-8000-00000000000a', '21000000-0000-4000-8000-000000000002', 'employee', 'active', now(),
        '21000000-0000-4000-8000-000000000001');
SELECT pg_temp.check((
  SELECT count(*) = 1
     AND bool_and(type = 'team.member_joined' AND category = 'team' AND audience = 'tenant'
                  AND entity_type = 'user' AND entity_id = '21000000-0000-4000-8000-000000000002'
                  AND entity_label = 'سارة' AND actor_name = 'علي'
                  AND payload = '{"role": "employee"}'::jsonb AND priority = 'normal'
                  AND group_key = 'member:21000000-0000-4000-8000-000000000002')
  FROM public.notifications), 'a teammate added by an admin: her name, and the admin who added her');

-- A person with no name joins through an invite link, signed in themselves.
SELECT set_config('test.uid', '21000000-0000-4000-8000-000000000003', false);
INSERT INTO public.tenant_members (tenant_id, user_id, role, status, joined_at, invited_by)
VALUES ('20000000-0000-4000-8000-00000000000a', '21000000-0000-4000-8000-000000000003', 'viewer', 'active', now(),
        '21000000-0000-4000-8000-000000000001');
SELECT pg_temp.check((
  SELECT entity_label IS NULL AND actor_name = 'علي'
  FROM public.notifications WHERE entity_id = '21000000-0000-4000-8000-000000000003'),
  'no name: no English placeholder in the row, and the admin who invited them stands in as the actor');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notifications WHERE entity_label = 'A teammate'),
  'the old placeholder is never written');

-- Omar joins through a link, signed in: he is the one who did it.
SELECT set_config('test.uid', '21000000-0000-4000-8000-000000000004', false);
INSERT INTO public.tenant_members (tenant_id, user_id, role, status, joined_at, invited_by)
VALUES ('20000000-0000-4000-8000-00000000000a', '21000000-0000-4000-8000-000000000004', 'employee', 'active', now(),
        '21000000-0000-4000-8000-000000000001');
SELECT pg_temp.check((
  SELECT entity_label = 'عمر' AND actor_name = 'عمر'
  FROM public.notifications WHERE entity_id = '21000000-0000-4000-8000-000000000004'),
  'the signed-in person is the actor');

-- A membership that is not active yet posts nothing.
SELECT set_config('test.uid', '', false);
INSERT INTO public.tenant_members (tenant_id, user_id, role, status, invited_by)
VALUES ('20000000-0000-4000-8000-00000000000a', '21000000-0000-4000-8000-000000000005', 'employee', 'pending',
        '21000000-0000-4000-8000-000000000001');
SELECT pg_temp.check((SELECT count(*) FROM public.notifications) = 3, 'a pending membership posts nothing');

-- The owner makes Sara a viewer.
SELECT set_config('test.uid', '21000000-0000-4000-8000-000000000001', false);
UPDATE public.tenant_members SET role = 'viewer'
WHERE tenant_id = '20000000-0000-4000-8000-00000000000a' AND user_id = '21000000-0000-4000-8000-000000000002';
SELECT pg_temp.check((
  SELECT count(*) = 1
     AND bool_and(entity_label = 'سارة' AND actor_name = 'علي' AND priority = 'high'
                  AND payload = '{"old_role": "employee", "new_role": "viewer"}'::jsonb
                  AND group_key = 'member:21000000-0000-4000-8000-000000000002')
  FROM public.notifications WHERE type = 'team.role_changed'), 'a role change: both roles, by the admin who made it');

-- Anything else about a membership posts nothing.
UPDATE public.tenant_members SET status = 'suspended'
WHERE tenant_id = '20000000-0000-4000-8000-00000000000a' AND user_id = '21000000-0000-4000-8000-000000000004';
UPDATE public.tenant_members SET role = 'viewer'
WHERE tenant_id = '20000000-0000-4000-8000-00000000000a' AND user_id = '21000000-0000-4000-8000-000000000002';
SELECT pg_temp.check((SELECT count(*) FROM public.notifications) = 4, 'a status change or the same role posts nothing');

-- A role changed with no one signed in is not pinned on whoever invited them.
SELECT set_config('test.uid', '', false);
UPDATE public.tenant_members SET role = 'admin'
WHERE tenant_id = '20000000-0000-4000-8000-00000000000a' AND user_id = '21000000-0000-4000-8000-000000000002';
SELECT pg_temp.check((
  SELECT actor_name = 'Automation' FROM public.notifications
  WHERE type = 'team.role_changed' AND payload ->> 'new_role' = 'admin'), 'a role change by the system says so');

-- The same person making a second shop (a demo store) is its first member too.
INSERT INTO public.tenant_members (tenant_id, user_id, role, status, joined_at)
VALUES ('20000000-0000-4000-8000-00000000000b', '21000000-0000-4000-8000-000000000001', 'admin', 'active', now());
SELECT pg_temp.check(NOT EXISTS (
  SELECT 1 FROM public.notifications WHERE tenant_id = '20000000-0000-4000-8000-00000000000b'),
  'the first member of every shop made it');

-- Only the database runs it.
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.log_team_notification()', 'EXECUTE'),
  'signed-in users cannot run the trigger function');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.log_team_notification()', 'EXECUTE'),
  'anonymous callers cannot run the trigger function');
