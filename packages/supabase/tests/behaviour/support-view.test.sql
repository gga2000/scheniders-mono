-- =============================================================================
-- support-view: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after the support_view_as migration)
--   Look:
--     * a viewer with a live session reads the shop like a member
--       (get_user_tenant_ids) and gets only the money and settings read
--       permissions; no session, an ended one or an expired one gives nothing;
--     * members keep exactly their old shops and permissions.
--   Lock:
--     * a viewer's insert, update, delete or truncate fails with
--       support_view_read_only on every table, through an RPC that writes as
--       its owner too, and on storage.objects;
--     * the token flag alone is enough, and the table alone is enough;
--     * members and the service role still write;
--     * a table created later is locked as it is made.
--   Start and end:
--     * start refuses another staff member's viewer, an unknown shop, and any
--       unlocked table; it ends the earlier session, gives 30 minutes and
--       points the viewer at the shop; end closes it;
--     * a session can never be longer than 30 minutes;
--     * anon and authenticated cannot run start, end or the table check;
--     * start and end take the staff member, and the email in the log, from
--       admin_users: an unknown, inactive or missing staff id is refused and
--       changes nothing, and the email the console sends is not used
--       (20261130031531, B-02).
--   Sign-out (audit F-02, 20261129211707):
--     * start ends every sign-in the staff member's viewer held before the
--       look, and no one else's; a refused start ends none;
--     * end signs that viewer out, whether a look was still running or not,
--       and no one else;
--     * neither signs out an account that is not flagged support_viewer;
--     * a look reads only through a token whose sign-in still exists: one
--       ended by a later start (its token not expired yet), one of another
--       account, or a token with no session_id read nothing; members and
--       the service role are as before;
--     * the money and settings reads follow the same sign-in: an ended
--       sign-in's token, another account's token, a token with no session_id
--       and the service role get neither, and nobody else's token can ask
--       for the viewer's (20261130031303, TI-R3-01).
--
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or an error that lists every
-- failed check.
-- =============================================================================

BEGIN;

SELECT set_config('tt.failures', '', true);

CREATE OR REPLACE FUNCTION pg_temp.check(_name text, _ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF _ok IS NOT TRUE THEN
        PERFORM set_config('tt.failures', current_setting('tt.failures') || _name || '; ', true);
    END IF;
END $$;

-- Runs _sql; true when it fails with the read-only lock.
CREATE OR REPLACE FUNCTION pg_temp.blocked(_sql text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE _sql;
    RETURN false;
EXCEPTION WHEN raise_exception THEN
    RETURN SQLERRM = 'support_view_read_only';
END $$;

CREATE OR REPLACE FUNCTION pg_temp.refusal(_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE _sql;
    RETURN 'none';
EXCEPTION WHEN OTHERS THEN
    RETURN SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.as_user(_uid text, _jwt text) RETURNS void LANGUAGE sql AS $$
    SELECT set_config('test.uid', _uid, true), set_config('test.jwt', _jwt, true);
$$;

-- Shops, a member, two staff and their viewers.
INSERT INTO public.tenants (id, business_name) VALUES
    ('10000000-0000-4000-8000-000000000001', 'Amal'),
    ('10000000-0000-4000-8000-000000000002', 'Other');
-- Huda left the team: her row stays, inactive, with her viewer.
INSERT INTO public.admin_users (user_id, display_name, admin_role, is_active, email) VALUES
    ('a0000000-0000-4000-8000-000000000001', 'Noor', 'support_staff', true, 'noor@example.com'),
    ('a0000000-0000-4000-8000-000000000002', 'Karrar', 'support_staff', true, 'karrar@example.com'),
    ('a0000000-0000-4000-8000-000000000004', 'Huda', 'super_admin', false, 'huda@example.com');
INSERT INTO auth.users (id, raw_app_meta_data) VALUES
    ('20000000-0000-4000-8000-000000000001', '{"provider": "email"}'),
    ('30000000-0000-4000-8000-000000000001', '{"provider": "email", "support_viewer": true}'),
    ('30000000-0000-4000-8000-000000000002', '{"provider": "email", "support_viewer": true}'),
    ('30000000-0000-4000-8000-000000000004', '{"provider": "email", "support_viewer": true}');
INSERT INTO public.user_profiles (id, email) VALUES
    ('20000000-0000-4000-8000-000000000001', 'owner@shop.test'),
    ('30000000-0000-4000-8000-000000000001', 'viewer1@test'),
    ('30000000-0000-4000-8000-000000000002', 'viewer2@test'),
    ('30000000-0000-4000-8000-000000000004', 'viewer4@test');
INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES
    ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'employee');
INSERT INTO public.role_permissions (role, permission) VALUES ('employee', 'orders.edit');
INSERT INTO public.support_viewer_users (user_id, admin_id) VALUES
    ('30000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001'),
    ('30000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002'),
    ('30000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000004');
INSERT INTO public.orders (id, tenant_id, note) VALUES
    ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'first');

DO $$
DECLARE
    v jsonb;
BEGIN
    PERFORM pg_temp.check('access: authenticated start', NOT has_function_privilege('authenticated', 'public.support_view_start(uuid,uuid,uuid,text)', 'EXECUTE'));
    PERFORM pg_temp.check('access: anon end', NOT has_function_privilege('anon', 'public.support_view_end(uuid,text)', 'EXECUTE'));
    PERFORM pg_temp.check('access: authenticated tables', NOT has_function_privilege('authenticated', 'public.support_view_unguarded_tables()', 'EXECUTE'));
    PERFORM pg_temp.check('access: service start', has_function_privilege('service_role', 'public.support_view_start(uuid,uuid,uuid,text)', 'EXECUTE'));
    PERFORM pg_temp.check('access: service end', has_function_privilege('service_role', 'public.support_view_end(uuid,text)', 'EXECUTE'));
    PERFORM pg_temp.check('access: one start, the old signature is gone', to_regprocedure('public.support_view_start(uuid,uuid,uuid)') IS NULL);
    PERFORM pg_temp.check('access: one end, the old signature is gone', to_regprocedure('public.support_view_end(uuid)') IS NULL);
    PERFORM pg_temp.check('access: anon may ask the lock question', has_function_privilege('anon', 'public.is_support_viewer()', 'EXECUTE'));
    PERFORM pg_temp.check('lock: every table is locked', cardinality(public.support_view_unguarded_tables()) = 0);

    -- Start refusals.
    PERFORM pg_temp.check('start: not your viewer', pg_temp.refusal($q$SELECT public.support_view_start(
        'a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001')$q$)
        = 'support_view_not_your_viewer');
    PERFORM pg_temp.check('start: unknown shop', pg_temp.refusal($q$SELECT public.support_view_start(
        'a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000009')$q$)
        = 'support_shop_not_found');

    -- Only an active staff member in admin_users starts or ends a look; a
    -- refusal comes before anything else, so no sign-in ends and no row is
    -- written (the log counts below include none of these).
    INSERT INTO auth.sessions (id, user_id) VALUES ('5e550000-0000-4000-8000-0000000000d4', '30000000-0000-4000-8000-000000000004');
    PERFORM pg_temp.check('start: an unknown staff id is refused', pg_temp.refusal($q$SELECT public.support_view_start(
        'a0000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001')$q$)
        = 'not an active staff member allowed to do this');
    PERFORM pg_temp.check('start: no staff id is refused', pg_temp.refusal($q$SELECT public.support_view_start(
        NULL, '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001')$q$)
        = 'not an active staff member allowed to do this');
    PERFORM pg_temp.check('start: an inactive staff member is refused', pg_temp.refusal($q$SELECT public.support_view_start(
        'a0000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001')$q$)
        = 'not an active staff member allowed to do this');
    PERFORM pg_temp.check('start: an inactive staff member gets no look',
        NOT EXISTS (SELECT 1 FROM public.support_view_sessions WHERE admin_id = 'a0000000-0000-4000-8000-000000000004'));
    PERFORM pg_temp.check('start: an inactive staff member''s refusal ends no sign-in',
        EXISTS (SELECT 1 FROM auth.sessions WHERE id = '5e550000-0000-4000-8000-0000000000d4'));
    PERFORM pg_temp.check('start: a refusal does not move the viewer',
        (SELECT current_tenant_id FROM public.user_profiles WHERE id = '30000000-0000-4000-8000-000000000004') IS NULL);

    INSERT INTO public.support_view_sessions (admin_id, viewer_user_id, tenant_id, started_at, expires_at)
    VALUES ('a0000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001',
            now() - interval '5 minutes', now() + interval '25 minutes');
    PERFORM pg_temp.check('end: an unknown staff id is refused',
        pg_temp.refusal($q$SELECT public.support_view_end('a0000000-0000-4000-8000-000000000009')$q$)
        = 'not an active staff member allowed to do this');
    PERFORM pg_temp.check('end: no staff id is refused',
        pg_temp.refusal($q$SELECT public.support_view_end(NULL)$q$) = 'not an active staff member allowed to do this');
    PERFORM pg_temp.check('end: an inactive staff member is refused',
        pg_temp.refusal($q$SELECT public.support_view_end('a0000000-0000-4000-8000-000000000004', 'noor@example.com')$q$)
        = 'not an active staff member allowed to do this');
    PERFORM pg_temp.check('end: a refusal closes no look and ends no sign-in',
        EXISTS (SELECT 1 FROM public.support_view_sessions WHERE admin_id = 'a0000000-0000-4000-8000-000000000004' AND ended_at IS NULL)
        AND EXISTS (SELECT 1 FROM auth.sessions WHERE id = '5e550000-0000-4000-8000-0000000000d4'));
    PERFORM pg_temp.check('log: a refused start or end writes no row',
        NOT EXISTS (SELECT 1 FROM public.admin_activity_logs));
    DELETE FROM public.support_view_sessions WHERE admin_id = 'a0000000-0000-4000-8000-000000000004';
    DELETE FROM auth.sessions WHERE id = '5e550000-0000-4000-8000-0000000000d4';

    -- Before any session the viewer sees nothing.
    PERFORM pg_temp.as_user('30000000-0000-4000-8000-000000000001', '{"app_metadata":{"support_viewer":true}}');
    PERFORM pg_temp.check('look: no session, no shop', NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids()));
    PERFORM pg_temp.as_user('', '');

    v := public.support_view_start('a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001');
    PERFORM pg_temp.check('start: 30 minutes', (v ->> 'expires_at')::timestamptz - now() BETWEEN interval '29 minutes' AND interval '31 minutes');
    PERFORM pg_temp.check('start: points the viewer at the shop',
        (SELECT current_tenant_id FROM public.user_profiles WHERE id = '30000000-0000-4000-8000-000000000001') = '10000000-0000-4000-8000-000000000001');

    -- A second start ends the first.
    PERFORM public.support_view_start('a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
    PERFORM pg_temp.check('start: one live session per staff member',
        (SELECT count(*) FROM public.support_view_sessions WHERE admin_id = 'a0000000-0000-4000-8000-000000000001' AND ended_at IS NULL) = 1);
    PERFORM public.support_view_start('a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001');

    PERFORM pg_temp.check('start: never longer than 30 minutes', pg_temp.refusal($q$INSERT INTO public.support_view_sessions
        (admin_id, viewer_user_id, tenant_id, started_at, expires_at) VALUES ('a0000000-0000-4000-8000-000000000001',
        '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', now(), now() + interval '31 minutes')$q$) <> 'none');
END $$;

-- Look as the viewer, signed in by the look's link (the start ended every
-- older sign-in): the token names that sign-in.
INSERT INTO auth.sessions (id, user_id) VALUES ('5e550000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001');
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000001',
    '{"app_metadata":{"support_viewer":true},"session_id":"5e550000-0000-4000-8000-000000000001"}');
DO $$
BEGIN
    PERFORM pg_temp.check('look: reads the shop', ARRAY(SELECT public.get_user_tenant_ids()) = ARRAY['10000000-0000-4000-8000-000000000001'::uuid]);
    PERFORM pg_temp.check('look: money view', public.member_has_permission('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.financials.view'));
    PERFORM pg_temp.check('look: settings page', public.member_has_permission('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.settings.access'));
    PERFORM pg_temp.check('look: no edit permission', NOT public.member_has_permission('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'orders.edit'));
    PERFORM pg_temp.check('look: not another shop', NOT public.member_has_permission('10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'system.financials.view'));

    PERFORM pg_temp.check('lock: insert', pg_temp.blocked($q$INSERT INTO public.orders (tenant_id) VALUES ('10000000-0000-4000-8000-000000000001')$q$));
    PERFORM pg_temp.check('lock: update', pg_temp.blocked($q$UPDATE public.orders SET note = 'x'$q$));
    PERFORM pg_temp.check('lock: update of no rows', pg_temp.blocked($q$UPDATE public.orders SET note = 'x' WHERE false$q$));
    PERFORM pg_temp.check('lock: delete', pg_temp.blocked($q$DELETE FROM public.orders$q$));
    PERFORM pg_temp.check('lock: truncate', pg_temp.blocked($q$TRUNCATE public.orders$q$));
    PERFORM pg_temp.check('lock: through an owner RPC', pg_temp.blocked($q$SELECT public.rename_order('40000000-0000-4000-8000-000000000001', 'x')$q$));
    PERFORM pg_temp.check('lock: own profile', pg_temp.blocked($q$UPDATE public.user_profiles SET email = 'x' WHERE id = '30000000-0000-4000-8000-000000000001'$q$));
    PERFORM pg_temp.check('lock: storage upload', pg_temp.blocked($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('product-images', 'x.png')$q$));
END $$;

-- The token flag alone, and the table alone, each lock.
SELECT pg_temp.as_user('50000000-0000-4000-8000-000000000001', '{"app_metadata":{"support_viewer":true}}');
SELECT pg_temp.check('lock: token flag alone', pg_temp.blocked($q$UPDATE public.orders SET note = 'x'$q$));
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000002', '{}');
SELECT pg_temp.check('lock: viewer table alone', pg_temp.blocked($q$UPDATE public.orders SET note = 'x'$q$));

-- A member and the service role still write; the member's shops are unchanged.
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000001', '{"role":"authenticated"}');
DO $$
BEGIN
    PERFORM pg_temp.check('member: same shops', ARRAY(SELECT public.get_user_tenant_ids()) = ARRAY['10000000-0000-4000-8000-000000000001'::uuid]);
    PERFORM pg_temp.check('member: same permission', public.member_has_permission('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'orders.edit'));
    PERFORM pg_temp.check('member: no money view', NOT public.member_has_permission('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'system.financials.view'));
    PERFORM pg_temp.check('member: writes', NOT pg_temp.blocked($q$UPDATE public.orders SET note = 'member'$q$));
    PERFORM pg_temp.check('member: uploads', NOT pg_temp.blocked($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('b', 'm.png')$q$));
END $$;
SELECT pg_temp.as_user('', '{"role":"service_role"}');
SELECT pg_temp.check('service: writes', NOT pg_temp.blocked($q$UPDATE public.orders SET note = 'service'$q$));

-- A table made later is locked as it is made.
CREATE TABLE public.made_later (id int);
-- A table with a foreign key is reported twice by the event (CREATE and the
-- ALTER that adds the key); it must still get the lock once.
CREATE TABLE public.made_later_linked (id int PRIMARY KEY, tenant_id uuid REFERENCES public.tenants (id), CHECK (id > 0));
SELECT pg_temp.check('lock: new table gets the lock', cardinality(public.support_view_unguarded_tables()) = 0);
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000001', '{"app_metadata":{"support_viewer":true}}');
SELECT pg_temp.check('lock: new table refuses the viewer', pg_temp.blocked($q$INSERT INTO public.made_later VALUES (1)$q$));
SELECT pg_temp.as_user('', '');

-- An unlocked table stops every start.
ALTER TABLE public.made_later DISABLE TRIGGER zz_support_view_read_only;
SELECT pg_temp.check('lock: a disabled lock is listed', public.support_view_unguarded_tables() = ARRAY['public.made_later']);
SELECT pg_temp.check('start: refuses while a table is unlocked', pg_temp.refusal($q$SELECT public.support_view_start(
    'a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001')$q$)
    = 'support_view_unguarded');
ALTER TABLE public.made_later ENABLE TRIGGER zz_support_view_read_only;

-- End closes the look; an expired session gives nothing either.
SELECT pg_temp.check('end: closes one session', public.support_view_end('a0000000-0000-4000-8000-000000000001') = 1);
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000001', '{"app_metadata":{"support_viewer":true}}');
SELECT pg_temp.check('end: no shop after end', NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids()));
SELECT pg_temp.as_user('', '');
INSERT INTO public.support_view_sessions (admin_id, viewer_user_id, tenant_id, started_at, expires_at)
VALUES ('a0000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
        now() - interval '40 minutes', now() - interval '10 minutes');
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000002', '{}');
SELECT pg_temp.check('end: expired session gives nothing', NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids()));
SELECT pg_temp.check('end: expired session has no money view', NOT public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'system.financials.view'));

-- Each start and end writes its staff log row in the same step; a refused
-- start writes none. The merchant's Support activity reads these rows.
SELECT pg_temp.as_user('', '');
DO $$
DECLARE
    v jsonb;
    r public.admin_activity_logs;
BEGIN
    -- Three starts above went through; three were refused.
    PERFORM pg_temp.check('log: one row per start, none for a refusal',
        (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'support_view') = 3);
    PERFORM pg_temp.check('log: the end above wrote its row',
        (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'support_view_end' AND details ->> 'ended' = '1') = 1);
    PERFORM pg_temp.check('log: a start with no email sent still has the staff email',
        NOT EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE actor_email IS DISTINCT FROM 'noor@example.com'));
    -- The rows below are counted on their own.
    DELETE FROM public.admin_activity_logs WHERE action = 'support_view_end';

    -- The console's email is not what the log keeps: admin_users' is.
    v := public.support_view_start('a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000002', 'forged@example.com');
    SELECT * INTO r FROM public.admin_activity_logs l
    WHERE l.action = 'support_view' AND l.details ->> 'session_id' = v ->> 'session_id';
    PERFORM pg_temp.check('log: start names the staff member', r.admin_user_id = 'a0000000-0000-4000-8000-000000000001');
    PERFORM pg_temp.check('log: start takes the email from admin_users', r.actor_email = 'noor@example.com');
    PERFORM pg_temp.check('log: start names the shop the merchant sees it in', r.tenant_id = '10000000-0000-4000-8000-000000000002');
    PERFORM pg_temp.check('log: start details are the session only', r.details = jsonb_build_object('session_id', v ->> 'session_id'));
    PERFORM pg_temp.check('log: no label for a named staff member', r.admin_label IS NULL);

    PERFORM pg_temp.check('end: says how many it closed', public.support_view_end('a0000000-0000-4000-8000-000000000001', 'forged@example.com') = 1);
    SELECT * INTO r FROM public.admin_activity_logs l
    WHERE l.action = 'support_view_end' AND l.actor_email = 'noor@example.com';
    PERFORM pg_temp.check('log: end names the staff member', r.admin_user_id = 'a0000000-0000-4000-8000-000000000001');
    PERFORM pg_temp.check('log: end takes the email from admin_users',
        NOT EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE actor_email = 'forged@example.com'));
    PERFORM pg_temp.check('log: end details', r.details = '{"ended": 1}'::jsonb);
    PERFORM pg_temp.check('log: end has no shop', r.tenant_id IS NULL);
    PERFORM pg_temp.check('end: a second end closes nothing', public.support_view_end('a0000000-0000-4000-8000-000000000001', 'noor@example.com') = 0);
    PERFORM pg_temp.check('log: an end that closed nothing writes no row',
        (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'support_view_end' AND actor_email = 'noor@example.com') = 1
        AND NOT EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'support_view_end' AND details ->> 'ended' = '0'));
    PERFORM pg_temp.check('lock: still no unlocked table', cardinality(public.support_view_unguarded_tables()) = 0);

    -- A look whose 30 minutes ran out is over: "End now" after that closes it
    -- at its own end and writes no row; a look still running beside it is
    -- the one the press ends.
    INSERT INTO public.support_view_sessions (admin_id, viewer_user_id, tenant_id, started_at, expires_at)
    VALUES ('a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
            now() - interval '40 minutes', now() - interval '10 minutes');
    PERFORM pg_temp.check('end: a run-out look is not ended by hand',
        public.support_view_end('a0000000-0000-4000-8000-000000000001', 'noor@example.com') = 0);
    PERFORM pg_temp.check('end: a run-out look ends at its own end',
        NOT EXISTS (SELECT 1 FROM public.support_view_sessions
                    WHERE admin_id = 'a0000000-0000-4000-8000-000000000001' AND (ended_at IS NULL OR ended_at > expires_at))
        AND EXISTS (SELECT 1 FROM public.support_view_sessions
                    WHERE admin_id = 'a0000000-0000-4000-8000-000000000001' AND ended_at = expires_at));
    PERFORM pg_temp.check('log: a run-out look writes no end row',
        (SELECT count(*) FROM public.admin_activity_logs WHERE action = 'support_view_end' AND actor_email = 'noor@example.com') = 1);

    INSERT INTO public.support_view_sessions (admin_id, viewer_user_id, tenant_id, started_at, expires_at)
    VALUES ('a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
            now() - interval '50 minutes', now() - interval '20 minutes');
    v := public.support_view_start('a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000001', 'noor@example.com');
    -- Round 13: the start closes a run-out look at its own end, as End now does.
    PERFORM pg_temp.check('start: a run-out look ends at its own end',
        (SELECT ended_at = expires_at FROM public.support_view_sessions
         WHERE admin_id = 'a0000000-0000-4000-8000-000000000001' AND started_at = now() - interval '50 minutes'));
    -- The start closed the run-out one too; put one back beside the running look.
    INSERT INTO public.support_view_sessions (admin_id, viewer_user_id, tenant_id, started_at, expires_at)
    VALUES ('a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002',
            now() - interval '35 minutes', now() - interval '5 minutes');
    PERFORM pg_temp.check('end: ends the running look only',
        public.support_view_end('a0000000-0000-4000-8000-000000000001', 'noor@example.com') = 1);
    PERFORM pg_temp.check('log: one row for the running look',
        (SELECT count(*) FROM public.admin_activity_logs
         WHERE action = 'support_view_end' AND actor_email = 'noor@example.com' AND details = '{"ended": 1}'::jsonb) = 2);
    PERFORM pg_temp.check('end: nothing left open',
        NOT EXISTS (SELECT 1 FROM public.support_view_sessions WHERE admin_id = 'a0000000-0000-4000-8000-000000000001' AND ended_at IS NULL));
END $$;

-- A viewer sign-in kept from an earlier look (another browser, another
-- device) cannot read the next one: start and end sign the viewer out.
SELECT pg_temp.as_user('', '');
DO $$
DECLARE
    noor_viewer constant uuid := '30000000-0000-4000-8000-000000000001';
    karrar_viewer constant uuid := '30000000-0000-4000-8000-000000000002';
    shop_owner constant uuid := '20000000-0000-4000-8000-000000000001';
BEGIN
    DELETE FROM auth.sessions;
    INSERT INTO auth.sessions (user_id) VALUES (noor_viewer), (noor_viewer), (karrar_viewer), (shop_owner);

    -- Noor asks for Karrar's viewer: refused, and nobody is signed out.
    PERFORM pg_temp.check('sign-out: a refused start ends no sign-in', pg_temp.refusal($q$SELECT public.support_view_start(
        'a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001')$q$)
        = 'support_view_not_your_viewer');
    PERFORM pg_temp.check('sign-out: a refused start leaves every sign-in', (SELECT count(*) FROM auth.sessions) = 4);

    PERFORM public.support_view_start('a0000000-0000-4000-8000-000000000001', noor_viewer, '10000000-0000-4000-8000-000000000001');
    PERFORM pg_temp.check('sign-out: start ends every older sign-in of the viewer',
        NOT EXISTS (SELECT 1 FROM auth.sessions WHERE user_id = noor_viewer));
    PERFORM pg_temp.check('sign-out: start leaves other staff''s viewers and the shop''s people signed in',
        (SELECT count(*) FROM auth.sessions WHERE user_id = karrar_viewer) = 1
        AND (SELECT count(*) FROM auth.sessions WHERE user_id = shop_owner) = 1);

    -- The look's own link signs in after the start: that sign-in reads the look.
    INSERT INTO auth.sessions (user_id) VALUES (noor_viewer);
    PERFORM pg_temp.check('sign-out: end ends one running look', public.support_view_end('a0000000-0000-4000-8000-000000000001') = 1);
    PERFORM pg_temp.check('sign-out: end signs the viewer out',
        NOT EXISTS (SELECT 1 FROM auth.sessions WHERE user_id = noor_viewer));
    PERFORM pg_temp.check('sign-out: end leaves everyone else signed in', (SELECT count(*) FROM auth.sessions) = 2);

    -- An end with no running look still signs the viewer out.
    INSERT INTO auth.sessions (user_id) VALUES (noor_viewer);
    PERFORM pg_temp.check('sign-out: an end with no look closes nothing', public.support_view_end('a0000000-0000-4000-8000-000000000001') = 0);
    PERFORM pg_temp.check('sign-out: an end with no look still signs the viewer out',
        NOT EXISTS (SELECT 1 FROM auth.sessions WHERE user_id = noor_viewer));
    PERFORM pg_temp.check('sign-out: still only the viewer', (SELECT count(*) FROM auth.sessions) = 2);
END $$;

-- An account that is not flagged as a viewer is never signed out, even when
-- a viewer row names it.
SELECT pg_temp.as_user('', '');
DO $$
DECLARE
    unflagged constant uuid := '30000000-0000-4000-8000-000000000003';
BEGIN
    -- Zainab is a super admin: both roles start and end a look.
    INSERT INTO public.admin_users (user_id, display_name, admin_role, email)
    VALUES ('a0000000-0000-4000-8000-000000000003', 'Zainab', 'super_admin', 'zainab@example.com');
    INSERT INTO auth.users (id, raw_app_meta_data) VALUES (unflagged, '{"provider": "email"}');
    INSERT INTO public.user_profiles (id, email) VALUES (unflagged, 'someone@shop.test');
    INSERT INTO public.support_viewer_users (user_id, admin_id) VALUES (unflagged, 'a0000000-0000-4000-8000-000000000003');
    INSERT INTO auth.sessions (user_id) VALUES (unflagged), (unflagged);

    PERFORM public.support_view_start('a0000000-0000-4000-8000-000000000003', unflagged, '10000000-0000-4000-8000-000000000001');
    PERFORM pg_temp.check('sign-out: start leaves an unflagged account signed in',
        (SELECT count(*) FROM auth.sessions WHERE user_id = unflagged) = 2);
    PERFORM public.support_view_end('a0000000-0000-4000-8000-000000000003');
    PERFORM pg_temp.check('sign-out: end leaves an unflagged account signed in',
        (SELECT count(*) FROM auth.sessions WHERE user_id = unflagged) = 2);
    PERFORM pg_temp.check('log: a super admin''s start and end keep her email',
        (SELECT count(*) FROM public.admin_activity_logs
         WHERE admin_user_id = 'a0000000-0000-4000-8000-000000000003' AND actor_email = 'zainab@example.com') = 2);
END $$;

-- A look belongs to the sign-in its link opened. A token of a sign-in a later
-- start ended stays valid until it expires; it reads nothing.
SELECT pg_temp.as_user('', '');
DO $$
BEGIN
    DELETE FROM auth.sessions;
    -- An older window, still signed in, then a new look: the start ends it.
    INSERT INTO auth.sessions (id, user_id) VALUES ('5e550000-0000-4000-8000-0000000000a1', '30000000-0000-4000-8000-000000000001');
    PERFORM public.support_view_start('a0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000001');
    -- The new look's link signs in; Karrar's viewer and the shop owner are signed in too.
    INSERT INTO auth.sessions (id, user_id) VALUES
        ('5e550000-0000-4000-8000-0000000000a2', '30000000-0000-4000-8000-000000000001'),
        ('5e550000-0000-4000-8000-0000000000b1', '30000000-0000-4000-8000-000000000002'),
        ('5e550000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-000000000001');
END $$;

SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000001',
    '{"app_metadata":{"support_viewer":true},"session_id":"5e550000-0000-4000-8000-0000000000a2"}');
SELECT pg_temp.check('binding: the look''s own sign-in reads the shop',
    ARRAY(SELECT public.get_user_tenant_ids()) = ARRAY['10000000-0000-4000-8000-000000000001'::uuid]);
SELECT pg_temp.check('binding: the look''s own sign-in has the money view', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.financials.view'));
SELECT pg_temp.check('binding: the look''s own sign-in has the settings page', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.settings.access'));
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000001',
    '{"app_metadata":{"support_viewer":true},"session_id":"5e550000-0000-4000-8000-0000000000a1"}');
SELECT pg_temp.check('binding: an ended sign-in''s token reads no shop', NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids()));
SELECT pg_temp.check('binding: an ended sign-in''s token has no look', public.support_view_tenant() IS NULL);
-- TI-R3-01: the money and settings reads went by the look alone, so this
-- token still read costs in the shop the staff member was looking at now.
SELECT pg_temp.check('binding: an ended sign-in''s token has no money view', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.financials.view') IS FALSE);
SELECT pg_temp.check('binding: an ended sign-in''s token has no settings page', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.settings.access') IS FALSE);
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000001',
    '{"app_metadata":{"support_viewer":true},"session_id":"5e550000-0000-4000-8000-0000000000b1"}');
SELECT pg_temp.check('binding: another account''s sign-in reads no shop', NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids()));
SELECT pg_temp.check('binding: another account''s sign-in has no money view', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.financials.view') IS FALSE);
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000001', '{"app_metadata":{"support_viewer":true}}');
SELECT pg_temp.check('binding: a token with no session_id reads no shop', NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids()));
SELECT pg_temp.check('binding: a token with no session_id has no money view', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.financials.view') IS FALSE);
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000001', '{"app_metadata":{"support_viewer":true},"session_id":""}');
SELECT pg_temp.check('binding: an empty session_id reads no shop', NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids()));

-- Members and the service role are as before, with or without a session_id.
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000001', '{"role":"authenticated"}');
SELECT pg_temp.check('binding: a member with no session_id keeps their shops',
    ARRAY(SELECT public.get_user_tenant_ids()) = ARRAY['10000000-0000-4000-8000-000000000001'::uuid]);
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000001', '{"role":"authenticated","session_id":"5e550000-0000-4000-8000-0000000000ff"}');
SELECT pg_temp.check('binding: a member whose sign-in is gone keeps their shops (their rule is unchanged)',
    ARRAY(SELECT public.get_user_tenant_ids()) = ARRAY['10000000-0000-4000-8000-000000000001'::uuid]);
SELECT pg_temp.check('binding: a member has no look', public.support_view_tenant() IS NULL);
-- The shop owner's own sign-in, asking about the viewer: only the viewer's
-- own token gets the look's reads.
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000001', '{"role":"authenticated","session_id":"5e550000-0000-4000-8000-0000000000c1"}');
SELECT pg_temp.check('binding: another person''s token gets no money view for the viewer', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.financials.view') IS FALSE);
SELECT pg_temp.check('binding: the owner''s own answer is unchanged', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'orders.edit')
    AND NOT public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'system.financials.view'));
SELECT pg_temp.as_user('', '{"role":"service_role"}');
SELECT pg_temp.check('binding: the service role has no look and no error', public.support_view_tenant() IS NULL);
SELECT pg_temp.check('binding: the service role asking for the viewer gets false, not null', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'system.financials.view') IS FALSE);
SELECT pg_temp.check('binding: the service role still gets a member''s answer', public.member_has_permission(
    '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'orders.edit'));
SELECT pg_temp.as_user('', '');
SELECT pg_temp.check('binding: the grants are as live',
    has_function_privilege('authenticated', 'public.support_view_tenant()', 'EXECUTE')
    AND has_function_privilege('service_role', 'public.support_view_tenant()', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.support_view_tenant()', 'EXECUTE'));

-- The wrong-score report writes outside the locked tables: refused in a look
-- (20261224145058), while a merchant gets its own checks.
SELECT pg_temp.as_user('30000000-0000-4000-8000-000000000001', '{"app_metadata":{"support_viewer":true}}');
SELECT pg_temp.check('report: a look cannot send one',
    pg_temp.refusal($q$SELECT public.shield_report_wrong('07701234567', 'x')$q$) = 'support_view_read_only');
SELECT pg_temp.as_user('20000000-0000-4000-8000-000000000001', '{"role":"authenticated"}');
SELECT pg_temp.check('report: a merchant reaches the usual checks',
    pg_temp.refusal($q$SELECT public.shield_report_wrong('1', 'x')$q$) = 'invalid phone');
SELECT pg_temp.as_user('', '');

-- Admin access taken away takes the rest with it (20261224144936).
DO $$
DECLARE
    noor constant uuid := 'a0000000-0000-4000-8000-000000000001';
    noor_viewer constant uuid := '30000000-0000-4000-8000-000000000001';
    karrar constant uuid := 'a0000000-0000-4000-8000-000000000002';
    karrar_viewer constant uuid := '30000000-0000-4000-8000-000000000002';
    boss constant uuid := 'a0000000-0000-4000-8000-0000000000b1';
    boss2 constant uuid := 'a0000000-0000-4000-8000-0000000000b2';
    shop constant uuid := '10000000-0000-4000-8000-000000000001';
BEGIN
    DELETE FROM auth.sessions;
    UPDATE public.support_view_sessions SET ended_at = started_at WHERE ended_at IS NULL;
    PERFORM public.support_view_start(noor, noor_viewer, shop);
    PERFORM public.support_view_start(karrar, karrar_viewer, shop);
    INSERT INTO auth.sessions (user_id) VALUES (noor_viewer), (karrar_viewer), (noor);
    INSERT INTO public.admin_push_subscriptions VALUES (noor, 'https://p/noor'), (karrar, 'https://p/karrar');

    UPDATE public.admin_users SET display_name = 'Noor A' WHERE user_id = noor;
    PERFORM pg_temp.check('access: another edit ends nothing',
        (SELECT count(*) FROM public.support_view_sessions WHERE ended_at IS NULL) = 2
        AND (SELECT count(*) FROM public.admin_push_subscriptions) = 2);

    UPDATE public.admin_users SET is_active = false WHERE user_id = noor;
    PERFORM pg_temp.check('access: switched off ends the look',
        NOT EXISTS (SELECT 1 FROM public.support_view_sessions WHERE admin_id = noor AND ended_at IS NULL)
        AND NOT EXISTS (SELECT 1 FROM auth.sessions WHERE user_id = noor_viewer));
    PERFORM pg_temp.check('access: switched off ends the phone alerts',
        NOT EXISTS (SELECT 1 FROM public.admin_push_subscriptions WHERE admin_user_id = noor));
    PERFORM pg_temp.check('access: nobody else''s look, sign-in or alerts end',
        EXISTS (SELECT 1 FROM public.support_view_sessions WHERE admin_id = karrar AND ended_at IS NULL)
        AND EXISTS (SELECT 1 FROM auth.sessions WHERE user_id = karrar_viewer)
        AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions WHERE admin_user_id = karrar));

    DELETE FROM public.admin_users WHERE user_id = karrar;
    PERFORM pg_temp.check('access: a deleted row ends them too',
        NOT EXISTS (SELECT 1 FROM auth.sessions WHERE user_id = karrar_viewer)
        AND NOT EXISTS (SELECT 1 FROM public.admin_push_subscriptions WHERE admin_user_id = karrar));

    INSERT INTO public.user_profiles (id, email, role) VALUES (boss, 'b1@test', 'super_admin'), (boss2, 'b2@test', 'super_admin');
    INSERT INTO public.admin_users (user_id, admin_role) VALUES (boss, 'super_admin'), (boss2, 'super_admin');
    UPDATE public.admin_users SET admin_role = 'support_staff' WHERE user_id = boss;
    PERFORM pg_temp.check('access: a demoted super admin keeps no super_admin profile',
        (SELECT role FROM public.user_profiles WHERE id = boss) = 'employee'
        AND (SELECT role FROM public.user_profiles WHERE id = boss2) = 'super_admin');
    UPDATE public.admin_users SET is_active = false WHERE user_id = boss2;
    PERFORM pg_temp.check('access: nor does one switched off', (SELECT role FROM public.user_profiles WHERE id = boss2) = 'employee');
END $$;

DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS result;

ROLLBACK;
