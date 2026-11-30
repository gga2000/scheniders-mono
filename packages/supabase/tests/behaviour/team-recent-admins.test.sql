-- Behaviour test for team_recent_admin_promotions (round 3, R3-01: the admins
-- listed after a password reset), run against the newest definition in
-- packages/supabase/migrations (run.sh). Every check raises on a wrong
-- result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   it answers the shop, the member and the time of every "role changed to
--   admin" line of the shops named, since the time named, and nothing else:
--   not another shop's, not an older one, not a change to another role, not
--   another kind of line, not a line with no member;
--   only the service role may call it: a session with no JWT (NULL role) and
--   an authenticated JWT are refused by the strict check, and no browser role
--   has EXECUTE.

\set ON_ERROR_STOP 1

INSERT INTO public.notifications (tenant_id, type, entity_id, payload, created_at) VALUES
  -- Shop A: made admin 3 days ago (listed).
  ('11111111-1111-4111-8111-111111111111', 'team.role_changed', 'aaaaaaaa-0000-4000-8000-000000000001', '{"old_role": "staff", "new_role": "admin"}', now() - interval '3 days'),
  -- Shop A: made admin 40 days ago (too old).
  ('11111111-1111-4111-8111-111111111111', 'team.role_changed', 'aaaaaaaa-0000-4000-8000-000000000002', '{"old_role": "staff", "new_role": "admin"}', now() - interval '40 days'),
  -- Shop A: made staff (not admin).
  ('11111111-1111-4111-8111-111111111111', 'team.role_changed', 'aaaaaaaa-0000-4000-8000-000000000003', '{"old_role": "admin", "new_role": "staff"}', now() - interval '1 day'),
  -- Shop A: another kind of line naming admin.
  ('11111111-1111-4111-8111-111111111111', 'team.member_joined', 'aaaaaaaa-0000-4000-8000-000000000004', '{"new_role": "admin"}', now() - interval '1 day'),
  -- Shop A: a line with no member.
  ('11111111-1111-4111-8111-111111111111', 'team.role_changed', NULL, '{"new_role": "admin"}', now() - interval '1 day'),
  -- Shop B: made admin yesterday (listed).
  ('22222222-2222-4222-8222-222222222222', 'team.role_changed', 'bbbbbbbb-0000-4000-8000-000000000001', '{"old_role": "staff", "new_role": "admin"}', now() - interval '1 day'),
  -- Shop C, not named: made admin today.
  ('33333333-3333-4333-8333-333333333333', 'team.role_changed', 'cccccccc-0000-4000-8000-000000000001', '{"old_role": "staff", "new_role": "admin"}', now());

-- As the app's server: the service role's JWT.
DO $t$
DECLARE
    got text;
BEGIN
    PERFORM set_config('request.jwt.claims', '{"role": "service_role"}', true);
    SET LOCAL ROLE service_role;
    SELECT string_agg(tenant_id::text || '/' || user_id::text || '/' || round(extract(epoch FROM now() - promoted_at) / 86400), ',' ORDER BY promoted_at)
      INTO got
      FROM public.team_recent_admin_promotions(
          ARRAY['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']::uuid[],
          now() - interval '30 days');
    RESET ROLE;

    IF got IS DISTINCT FROM '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-000000000001/3,'
                         || '22222222-2222-4222-8222-222222222222/bbbbbbbb-0000-4000-8000-000000000001/1' THEN
        RAISE EXCEPTION 'only the named shops'' admin promotions since the time named: %', got;
    END IF;

    PERFORM set_config('request.jwt.claims', '{"role": "service_role"}', true);
    SET LOCAL ROLE service_role;
    IF EXISTS (SELECT 1 FROM public.team_recent_admin_promotions(ARRAY[]::uuid[], now() - interval '30 days')) THEN
        RAISE EXCEPTION 'no shop named answers nothing';
    END IF;
    RESET ROLE;
END;
$t$;

-- A session with no JWT (NULL role), and an authenticated JWT, are refused.
DO $t$
BEGIN
    PERFORM set_config('request.jwt.claims', '', true);
    BEGIN
        PERFORM 1 FROM public.team_recent_admin_promotions(ARRAY['11111111-1111-4111-8111-111111111111']::uuid[], now() - interval '30 days');
        RAISE EXCEPTION 'a session with no JWT could read the promotions' USING ERRCODE = 'P0001';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    PERFORM set_config('request.jwt.claims', '{"role": "authenticated"}', true);
    BEGIN
        PERFORM 1 FROM public.team_recent_admin_promotions(ARRAY['11111111-1111-4111-8111-111111111111']::uuid[], now() - interval '30 days');
        RAISE EXCEPTION 'an authenticated JWT could read the promotions' USING ERRCODE = 'P0001';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END;
$t$;

-- No browser role may call it at all.
DO $t$
DECLARE
    r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF has_function_privilege(r, 'public.team_recent_admin_promotions(uuid[], timestamptz)', 'EXECUTE') THEN
            RAISE EXCEPTION 'role % has EXECUTE on team_recent_admin_promotions', r;
        END IF;
    END LOOP;
    IF NOT has_function_privilege('service_role', 'public.team_recent_admin_promotions(uuid[], timestamptz)', 'EXECUTE') THEN
        RAISE EXCEPTION 'the service role cannot call team_recent_admin_promotions';
    END IF;
END;
$t$;
