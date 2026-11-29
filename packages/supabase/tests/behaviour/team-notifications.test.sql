-- Behaviour test for public.log_team_notification (the bell's team lines),
-- run against its newest definition in packages/supabase/migrations (see
-- run.sh), with the newest accept_team_invite (invite links) and
-- dispatch_notification (phone pushes) on top of it.
--
-- Rules under test (new-merchant test on shop #100167, 29 Nov: the bell said
-- «انضم lm إلى الفريق» on the shop's first day):
--   - the member who made the shop (sign-up, a demo store) posts nothing;
--   - every member after them posts one "joined" line under their own name;
--   - the actor is whoever did it: the signed-in person; a member who took an
--     invite link themselves (accept_team_invite runs as the service role and
--     copies the link's creator into invited_by, who must not be credited);
--     the shop's admin who added the member (create-user); else Automation;
--   - so the owner still gets the push when a teammate joins through a link,
--     and nobody is pushed their own action;
--   - a member with no name gets no English placeholder in the row, and
--     nobody else's name stands in for theirs;
--   - a role change posts one urgent-enough line with both roles; nothing
--     else about a membership posts anything;
--   - nobody but the database itself may run the trigger function.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- The users the push for one notification went to.
CREATE FUNCTION pg_temp.pushed_to(p_entity uuid, p_type text) RETURNS uuid[] LANGUAGE sql AS $$
  SELECT coalesce(array_agg(r::uuid ORDER BY r), '{}')
  FROM public.test_pushes p, jsonb_array_elements_text(p.body -> 'recipients') r
  WHERE (p.body ->> 'entity_id')::uuid = p_entity AND p.body ->> 'type' = p_type
$$;

INSERT INTO public.tenants (id, business_name) VALUES
  ('20000000-0000-4000-8000-00000000000a', 'lm'),
  ('20000000-0000-4000-8000-00000000000b', 'متجر تجريبي');

-- Sign-up stores the shop's name as the owner's display name.
INSERT INTO public.user_profiles (id, email, display_name) VALUES
  ('21000000-0000-4000-8000-000000000001', 'owner@example.test', 'lm'),
  ('21000000-0000-4000-8000-000000000002', 'sara@example.test', 'سارة'),
  ('21000000-0000-4000-8000-000000000003', 'nameless@example.test', '   '),
  ('21000000-0000-4000-8000-000000000004', 'omar@example.test', 'عمر'),
  ('21000000-0000-4000-8000-000000000005', 'waiting@example.test', 'Waiting'),
  ('21000000-0000-4000-8000-000000000006', 'staff@example.test', 'Fermi staff'),
  ('21000000-0000-4000-8000-000000000007', 'huda@example.test', 'هدى');

-- Everyone in the shop has a phone push set up.
INSERT INTO public.chat_push_subscriptions (user_id)
SELECT id FROM public.user_profiles;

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
SELECT pg_temp.check(
  pg_temp.pushed_to('21000000-0000-4000-8000-000000000002', 'team.member_joined')
    = ARRAY['21000000-0000-4000-8000-000000000002']::uuid[],
  'the admin who added her is not pushed their own action; she is');

-- The owner makes an invite link for Omar; Omar opens it and joins. The join
-- route takes the invite as the service role: nobody is signed in to the
-- database, and the membership says the owner invited him.
INSERT INTO public.team_invites (id, tenant_id, role, invited_by, token_hash)
VALUES ('22000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-00000000000a', 'employee',
        '21000000-0000-4000-8000-000000000001', 'hash-omar');
-- The join route calls it with the service-role client, so the caller is the
-- service role (accept_team_invite refuses any other caller, 20261129212151).
SELECT set_config('test.role', 'service_role', false);
SELECT pg_temp.check(
  (public.accept_team_invite('22000000-0000-4000-8000-000000000004', '21000000-0000-4000-8000-000000000004',
                             'omar@example.test', NULL) ->> 'success')::boolean,
  'Omar takes the link');
SELECT set_config('test.role', '', false);
SELECT pg_temp.check((
  SELECT invited_by = '21000000-0000-4000-8000-000000000001' FROM public.tenant_members
  WHERE tenant_id = '20000000-0000-4000-8000-00000000000a' AND user_id = '21000000-0000-4000-8000-000000000004'),
  'the membership names the owner who made the link');
SELECT pg_temp.check((
  SELECT entity_label = 'عمر' AND actor_name = 'عمر'
  FROM public.notifications WHERE type = 'team.member_joined' AND entity_id = '21000000-0000-4000-8000-000000000004'),
  'a teammate who took a link joined by himself: he is the actor, not the owner who made the link');
SELECT pg_temp.check(
  pg_temp.pushed_to('21000000-0000-4000-8000-000000000004', 'team.member_joined')
    = ARRAY['21000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000002']::uuid[],
  'the owner and Sara are pushed that Omar joined; Omar is not pushed his own join');

-- A person with no name takes a link the owner made.
INSERT INTO public.team_invites (id, tenant_id, role, invited_by, token_hash)
VALUES ('22000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-00000000000a', 'viewer',
        '21000000-0000-4000-8000-000000000001', 'hash-nameless');
SELECT set_config('test.role', 'service_role', false);
SELECT public.accept_team_invite('22000000-0000-4000-8000-000000000003', '21000000-0000-4000-8000-000000000003',
                                 'nameless@example.test', NULL);
SELECT set_config('test.role', '', false);
SELECT pg_temp.check((
  SELECT entity_label IS NULL AND actor_name = 'Automation'
  FROM public.notifications WHERE entity_id = '21000000-0000-4000-8000-000000000003'),
  'no name: no English placeholder in the row, and no one else named in their place');
SELECT pg_temp.check(
  '21000000-0000-4000-8000-000000000001' = ANY (pg_temp.pushed_to('21000000-0000-4000-8000-000000000003', 'team.member_joined')),
  'the owner is pushed that a nameless teammate joined');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notifications WHERE entity_label = 'A teammate'),
  'the old placeholder is never written');

-- Fermi staff approve an access request: staff are not the shop's admins.
INSERT INTO public.tenant_members (tenant_id, user_id, role, status, joined_at, invited_by)
VALUES ('20000000-0000-4000-8000-00000000000a', '21000000-0000-4000-8000-000000000007', 'employee', 'active', now(),
        '21000000-0000-4000-8000-000000000006');
SELECT pg_temp.check((
  SELECT entity_label = 'هدى' AND actor_name = 'Automation'
  FROM public.notifications WHERE entity_id = '21000000-0000-4000-8000-000000000007'),
  'someone added by Fermi staff is not credited to a person outside the shop');

-- A membership that is not active yet posts nothing.
INSERT INTO public.tenant_members (tenant_id, user_id, role, status, invited_by)
VALUES ('20000000-0000-4000-8000-00000000000a', '21000000-0000-4000-8000-000000000005', 'employee', 'pending',
        '21000000-0000-4000-8000-000000000001');
SELECT pg_temp.check((SELECT count(*) FROM public.notifications) = 4, 'a pending membership posts nothing');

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
SELECT pg_temp.check((SELECT count(*) FROM public.notifications) = 5, 'a status change or the same role posts nothing');

-- A role changed with no one signed in is not pinned on whoever invited them.
SELECT set_config('test.uid', '', false);
UPDATE public.tenant_members SET role = 'admin'
WHERE tenant_id = '20000000-0000-4000-8000-00000000000a' AND user_id = '21000000-0000-4000-8000-000000000002';
SELECT pg_temp.check((
  SELECT actor_name = 'Automation' FROM public.notifications
  WHERE type = 'team.role_changed' AND payload ->> 'new_role' = 'admin'), 'a role change by the system says so');

-- Omar, suspended, comes back through a new link as a viewer: he did it.
INSERT INTO public.team_invites (id, tenant_id, role, invited_by, token_hash)
VALUES ('22000000-0000-4000-8000-000000000014', '20000000-0000-4000-8000-00000000000a', 'viewer',
        '21000000-0000-4000-8000-000000000001', 'hash-omar-again');
SELECT set_config('test.role', 'service_role', false);
SELECT public.accept_team_invite('22000000-0000-4000-8000-000000000014', '21000000-0000-4000-8000-000000000004',
                                 'omar@example.test', NULL);
SELECT set_config('test.role', '', false);
SELECT pg_temp.check((
  SELECT actor_name = 'عمر' AND payload = '{"old_role": "employee", "new_role": "viewer"}'::jsonb
  FROM public.notifications WHERE type = 'team.role_changed' AND entity_id = '21000000-0000-4000-8000-000000000004'),
  'coming back through a link with a new role: the member is the actor');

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
