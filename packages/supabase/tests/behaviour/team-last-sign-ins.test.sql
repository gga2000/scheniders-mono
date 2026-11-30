-- Team last sign-ins (new-merchant test C9, 20261129205146). Every check
-- raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- S: the store under test. O its owner (admin), signed in with a magic link:
-- Auth has the time, the profile never got it. C a cashier whose last sign-in
-- the browser saw. N invited, never signed in. F a former member (suspended).
-- D an admin whose login staff switched off. X another store, XA its admin.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- SQLSTATE a statement raises, or NULL.
CREATE FUNCTION pg_temp.raised(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE _state text;
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS _state = RETURNED_SQLSTATE;
  RETURN _state;
END $$;
CREATE FUNCTION pg_temp.as_user(p_uid text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('test.uid', p_uid, false);
$$;
-- The store's list as the screens read it: the last two characters of each
-- member's id with the time in UTC, or "never".
CREATE FUNCTION pg_temp.sign_ins(p_tenant text) RETURNS text[] LANGUAGE sql AS $$
  SELECT array_agg(right(r.user_id::text, 2) || '=' || coalesce(to_char(r.last_sign_in_at AT TIME ZONE 'UTC', 'MM-DD HH24:MI'), 'never')
                   ORDER BY r.user_id)
    FROM public.team_last_sign_ins(p_tenant::uuid) r;
$$;

INSERT INTO public.tenants (id) VALUES
  ('c0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002');
INSERT INTO public.user_profiles (id, email, is_active, last_login_at) VALUES
  ('d0000000-0000-4000-8000-00000000000a', 'owner@example.test', true, NULL),
  ('d0000000-0000-4000-8000-00000000000c', 'cashier@example.test', true, '2026-11-29 09:00+00'),
  ('d0000000-0000-4000-8000-00000000000d', 'off@example.test', false, NULL),
  ('d0000000-0000-4000-8000-00000000000e', 'new@example.test', true, NULL),
  ('d0000000-0000-4000-8000-00000000000f', 'former@example.test', true, '2026-10-01 09:00+00'),
  ('d0000000-0000-4000-8000-0000000000aa', 'other@example.test', true, NULL);
INSERT INTO auth.users (id, email, encrypted_password, last_sign_in_at) VALUES
  ('d0000000-0000-4000-8000-00000000000a', 'owner@example.test', 'hash-o', '2026-11-29 07:30+00'),
  ('d0000000-0000-4000-8000-00000000000c', 'cashier@example.test', 'hash-c', '2026-11-28 09:00+00'),
  ('d0000000-0000-4000-8000-00000000000d', 'off@example.test', 'hash-d', '2026-11-29 06:00+00'),
  ('d0000000-0000-4000-8000-00000000000e', 'new@example.test', NULL, NULL),
  ('d0000000-0000-4000-8000-00000000000f', 'former@example.test', 'hash-f', '2026-11-20 09:00+00'),
  ('d0000000-0000-4000-8000-0000000000aa', 'other@example.test', 'hash-x', '2026-11-29 05:00+00');
INSERT INTO public.tenant_members (tenant_id, user_id, role, status) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-00000000000a', 'admin', 'active'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-00000000000c', 'employee', 'active'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-00000000000d', 'admin', 'active'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-00000000000e', 'employee', 'active'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-00000000000f', 'employee', 'suspended'),
  ('c0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-0000000000aa', 'admin', 'active');

-- 1. The owner sees every active member's last sign-in, whatever way they
--    signed in: the later of the profile's time and Auth's. The former
--    member is not listed; the new one has never signed in.
SELECT pg_temp.as_user('d0000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(pg_temp.sign_ins('c0000000-0000-4000-8000-000000000001')
                     = ARRAY['0a=11-29 07:30', '0c=11-29 09:00', '0d=11-29 06:00', '0e=never'],
                     'the owner reads each member''s later time; a magic-link sign-in is no longer "never"');
SELECT pg_temp.check((SELECT last_login_at IS NULL FROM public.user_profiles WHERE id = 'd0000000-0000-4000-8000-00000000000a'),
                     'reading changes no stored row');

-- 2. The same from the role the app calls with.
SET ROLE authenticated;
SELECT pg_temp.check(cardinality(pg_temp.sign_ins('c0000000-0000-4000-8000-000000000001')) = 4,
                     'a signed-in admin can call it');
RESET ROLE;

-- 3. Only the store's admins, and only for their own store.
SELECT pg_temp.as_user('d0000000-0000-4000-8000-00000000000c');
SELECT pg_temp.check(pg_temp.raised($$SELECT * FROM public.team_last_sign_ins('c0000000-0000-4000-8000-000000000001')$$) = '42501',
                     'a cashier is refused');
SELECT pg_temp.as_user('d0000000-0000-4000-8000-00000000000d');
SELECT pg_temp.check(pg_temp.raised($$SELECT * FROM public.team_last_sign_ins('c0000000-0000-4000-8000-000000000001')$$) = '42501',
                     'an admin whose login is switched off is refused');
SELECT pg_temp.as_user('d0000000-0000-4000-8000-0000000000aa');
SELECT pg_temp.check(pg_temp.raised($$SELECT * FROM public.team_last_sign_ins('c0000000-0000-4000-8000-000000000001')$$) = '42501',
                     'another store''s admin is refused');
SELECT pg_temp.check(pg_temp.sign_ins('c0000000-0000-4000-8000-000000000002') = ARRAY['aa=11-29 05:00'],
                     'and reads only their own store');
SELECT pg_temp.as_user('');
SELECT pg_temp.check(pg_temp.raised($$SELECT * FROM public.team_last_sign_ins('c0000000-0000-4000-8000-000000000001')$$) = '42501',
                     'no signed-in caller is refused');
SELECT pg_temp.as_user('d0000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(pg_temp.raised($$SELECT * FROM public.team_last_sign_ins(NULL)$$) = '42501',
                     'no store is refused');

-- 4. Who may call it at all, and what it gives back: ids and times only.
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.team_last_sign_ins(uuid)', 'EXECUTE'),
                     'anon cannot run it');
SELECT pg_temp.check(has_function_privilege('authenticated', 'public.team_last_sign_ins(uuid)', 'EXECUTE'),
                     'signed-in callers can run it');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a
                                  WHERE p.oid = 'public.team_last_sign_ins(uuid)'::regprocedure AND a.grantee = 0),
                     'PUBLIC has no execute');
SELECT pg_temp.check(pg_get_function_result('public.team_last_sign_ins(uuid)'::regprocedure)
                     = 'TABLE(user_id uuid, last_sign_in_at timestamp with time zone)',
                     'it returns ids and times, nothing else of auth.users');
SELECT pg_temp.check((SELECT prosecdef AND provolatile = 's' AND proconfig = ARRAY['search_path=""']
                        FROM pg_proc WHERE oid = 'public.team_last_sign_ins(uuid)'::regprocedure),
                     'security definer, read only, with an empty search_path');
SET ROLE anon;
SELECT pg_temp.check(pg_temp.raised($$SELECT * FROM public.team_last_sign_ins('c0000000-0000-4000-8000-000000000001')$$) = '42501',
                     'anon is refused by the grant');
RESET ROLE;
