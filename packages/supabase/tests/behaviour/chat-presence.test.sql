-- =============================================================================
-- chat-presence: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after 20261130031305_chat_presence_members_only, D-05)
--   The shop's team presence channel, chat:tenant:<shop>:presence:
--     * an active member of the shop joins (reads) and broadcasts (writes);
--     * a support viewer whose look at the shop is running, and whose token
--       does read the shop (get_user_tenant_ids), can do neither;
--     * a member of another shop, an invited member, a member whose profile
--       is turned off and a signed-out caller can do neither;
--     * a topic that only looks like the shop's (another shape, a longer
--       name, no id) is refused and never errors;
--     * anon cannot run the check; a signed-in caller can (Realtime runs the
--       policy as the user).
--   "Who is viewing this order", presence:<order id> (after
--   20261130031621_order_presence_members_only):
--     * an active member of the order's shop joins and broadcasts;
--     * the support viewer looking at that shop can do neither;
--     * another shop's member, an invited member, a member whose profile is
--       off and a signed-out caller can do neither;
--     * an unknown order, and a topic the policies' pattern lets through that
--       is no uuid, are refused and never error;
--     * anon cannot run the check; a signed-in caller can.
--   The store editor's co-editor channel, presence:store-editor:<shop> (after
--   20261201145729_store_editor_presence_members_only, TI-R4-04): an active
--   member of the shop joins and broadcasts; the support viewer, another
--   shop's member, an invited member, a member whose profile is off and a
--   signed-out caller cannot; look-alike topics are refused without an error.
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

-- As the signed-in user _uid on channel _topic: does the user see the
-- channel's row (a join), and may the user broadcast on it?
CREATE OR REPLACE FUNCTION pg_temp.joins(_uid text, _jwt text, _topic text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
    _seen integer;
BEGIN
    PERFORM set_config('test.uid', _uid, true), set_config('test.jwt', _jwt, true), set_config('realtime.topic', _topic, true);
    SET LOCAL ROLE authenticated;
    SELECT count(*) INTO _seen FROM realtime.messages WHERE topic = _topic;
    RESET ROLE;
    PERFORM set_config('test.uid', '', true), set_config('test.jwt', '', true), set_config('realtime.topic', '', true);
    RETURN _seen > 0;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.broadcasts(_uid text, _jwt text, _topic text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
    _ok boolean;
BEGIN
    PERFORM set_config('test.uid', _uid, true), set_config('test.jwt', _jwt, true), set_config('realtime.topic', _topic, true);
    SET LOCAL ROLE authenticated;
    BEGIN
        INSERT INTO realtime.messages (topic, extension, event, payload) VALUES (_topic, 'presence', 'track', '{}');
        _ok := true;
    EXCEPTION WHEN insufficient_privilege THEN
        _ok := false;
    END;
    RESET ROLE;
    PERFORM set_config('test.uid', '', true), set_config('test.jwt', '', true), set_config('realtime.topic', '', true);
    RETURN _ok;
END $$;

-- Shop A and shop B; A's owner, an invited member and a member whose
-- profile is off; B's owner; a support viewer looking at A.
INSERT INTO public.tenants (id, business_name) VALUES
    ('10000000-0000-4000-8000-00000000000a', 'A'),
    ('10000000-0000-4000-8000-00000000000b', 'B');
INSERT INTO public.user_profiles (id, is_active) VALUES
    ('20000000-0000-4000-8000-00000000000a', true),
    ('20000000-0000-4000-8000-000000000001', true),
    ('20000000-0000-4000-8000-000000000d15', false),
    ('20000000-0000-4000-8000-00000000000b', true),
    ('30000000-0000-4000-8000-000000000001', true);
INSERT INTO public.tenant_members (tenant_id, user_id, role, status) VALUES
    ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', 'admin', 'active'),
    ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', 'employee', 'invited'),
    ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000d15', 'employee', 'active'),
    ('10000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-00000000000b', 'admin', 'active');
INSERT INTO public.support_view_sessions (viewer_user_id, tenant_id, expires_at) VALUES
    ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', now() + interval '20 minutes');
INSERT INTO auth.sessions (id, user_id) VALUES
    ('5e550000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001');

-- Someone is already on each channel.
INSERT INTO realtime.messages (topic, extension, event, payload) VALUES
    ('chat:tenant:10000000-0000-4000-8000-00000000000a:presence', 'presence', 'track', '{}'),
    ('chat:tenant:10000000-0000-4000-8000-00000000000b:presence', 'presence', 'track', '{}'),
    ('chat:tenant:not-a-shop:presence', 'presence', 'track', '{}'),
    ('chat:tenant:10000000-0000-4000-8000-00000000000a:presence:x', 'presence', 'track', '{}'),
    ('chat:tenant:10000000-0000-4000-8000-00000000000a-presence', 'presence', 'track', '{}'),
    ('chat:tenant:------------------------------------:presence', 'presence', 'track', '{}');

-- An order in each shop, and someone already viewing each.
INSERT INTO public.orders (id, tenant_id) VALUES
    ('40000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a'),
    ('40000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b');
INSERT INTO realtime.messages (topic, extension, event, payload) VALUES
    ('presence:40000000-0000-4000-8000-00000000000a', 'presence', 'track', '{}'),
    ('presence:40000000-0000-4000-8000-00000000000b', 'presence', 'track', '{}'),
    ('presence:40000000-0000-4000-8000-0000000000ff', 'presence', 'track', '{}'),
    ('presence:------------------------------------', 'presence', 'track', '{}');

-- Someone is already in each shop's store editor.
INSERT INTO realtime.messages (topic, extension, event, payload) VALUES
    ('presence:store-editor:10000000-0000-4000-8000-00000000000a', 'presence', 'track', '{}'),
    ('presence:store-editor:10000000-0000-4000-8000-00000000000b', 'presence', 'track', '{}'),
    ('presence:store-editor:not-a-shop', 'presence', 'track', '{}'),
    ('presence:store-editor:10000000-0000-4000-8000-00000000000a:x', 'presence', 'track', '{}'),
    ('presence:store-editor:------------------------------------', 'presence', 'track', '{}');

DO $t$
DECLARE
    a_topic constant text := 'chat:tenant:10000000-0000-4000-8000-00000000000a:presence';
    b_topic constant text := 'chat:tenant:10000000-0000-4000-8000-00000000000b:presence';
    viewer_jwt constant text := '{"app_metadata":{"support_viewer":true},"session_id":"5e550000-0000-4000-8000-000000000001"}';
    seen uuid[];
BEGIN
    -- The owner of A.
    PERFORM pg_temp.check('member: joins the shop''s channel', pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}', a_topic));
    PERFORM pg_temp.check('member: broadcasts on it', pg_temp.broadcasts('20000000-0000-4000-8000-00000000000a', '{}', a_topic));
    PERFORM pg_temp.check('member: not another shop''s channel', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}', b_topic));
    PERFORM pg_temp.check('member: no broadcast on another shop''s channel', NOT pg_temp.broadcasts('20000000-0000-4000-8000-00000000000a', '{}', b_topic));

    -- The viewer's look is real: its token reads shop A ...
    PERFORM set_config('test.uid', '30000000-0000-4000-8000-000000000001', true), set_config('test.jwt', viewer_jwt, true);
    seen := ARRAY(SELECT public.get_user_tenant_ids());
    PERFORM set_config('test.uid', '', true), set_config('test.jwt', '', true);
    PERFORM pg_temp.check('viewer: the look reads the shop', seen = ARRAY['10000000-0000-4000-8000-00000000000a'::uuid]);
    -- ... and still it is not on the team's channel.
    PERFORM pg_temp.check('viewer: does not join the shop''s channel', NOT pg_temp.joins('30000000-0000-4000-8000-000000000001', viewer_jwt, a_topic));
    PERFORM pg_temp.check('viewer: does not broadcast on it', NOT pg_temp.broadcasts('30000000-0000-4000-8000-000000000001', viewer_jwt, a_topic));

    -- Everyone else.
    PERFORM pg_temp.check('other shop: does not join A''s channel', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000b', '{}', a_topic));
    PERFORM pg_temp.check('other shop: joins its own', pg_temp.joins('20000000-0000-4000-8000-00000000000b', '{}', b_topic));
    PERFORM pg_temp.check('invited: does not join', NOT pg_temp.joins('20000000-0000-4000-8000-000000000001', '{}', a_topic));
    PERFORM pg_temp.check('invited: does not broadcast', NOT pg_temp.broadcasts('20000000-0000-4000-8000-000000000001', '{}', a_topic));
    PERFORM pg_temp.check('profile off: does not join', NOT pg_temp.joins('20000000-0000-4000-8000-000000000d15', '{}', a_topic));
    PERFORM pg_temp.check('signed out: does not join', NOT pg_temp.joins('', '{}', a_topic));
    PERFORM pg_temp.check('signed out: does not broadcast', NOT pg_temp.broadcasts('', '{}', a_topic));

    -- Topics that only look like the shop's: refused, never an error.
    PERFORM pg_temp.check('shape: no shop id', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}', 'chat:tenant:not-a-shop:presence'));
    PERFORM pg_temp.check('shape: a longer name', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}',
        'chat:tenant:10000000-0000-4000-8000-00000000000a:presence:x'));
    PERFORM pg_temp.check('shape: another shape', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}',
        'chat:tenant:10000000-0000-4000-8000-00000000000a-presence'));
    PERFORM pg_temp.check('shape: 36 dashes is not a shop id', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}',
        'chat:tenant:------------------------------------:presence'));
    PERFORM pg_temp.check('shape: no broadcast on a look-alike', NOT pg_temp.broadcasts('20000000-0000-4000-8000-00000000000a', '{}',
        'chat:tenant:10000000-0000-4000-8000-00000000000a:presence:x'));

    -- The check itself.
    PERFORM pg_temp.check('grants: anon cannot run the check', NOT has_function_privilege('anon', 'public.chat_presence_member(text)', 'EXECUTE'));
    PERFORM pg_temp.check('grants: a signed-in caller runs the check', has_function_privilege('authenticated', 'public.chat_presence_member(text)', 'EXECUTE'));
    PERFORM pg_temp.check('policies: one read and one write, for signed-in callers',
        (SELECT count(*) FROM pg_policies
          WHERE schemaname = 'realtime' AND tablename = 'messages'
            AND policyname IN ('chat_realtime_presence_read', 'chat_realtime_presence_write')
            AND roles = '{authenticated}') = 2);
END
$t$;

-- Who is viewing an order.
DO $t$
DECLARE
    oa constant text := 'presence:40000000-0000-4000-8000-00000000000a';
    ob constant text := 'presence:40000000-0000-4000-8000-00000000000b';
    viewer_jwt constant text := '{"app_metadata":{"support_viewer":true},"session_id":"5e550000-0000-4000-8000-000000000001"}';
BEGIN
    PERFORM pg_temp.check('order: member joins', pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}', oa));
    PERFORM pg_temp.check('order: member broadcasts', pg_temp.broadcasts('20000000-0000-4000-8000-00000000000a', '{}', oa));
    PERFORM pg_temp.check('order: member not on another shop''s order', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}', ob));
    PERFORM pg_temp.check('order: member no broadcast on another shop''s order', NOT pg_temp.broadcasts('20000000-0000-4000-8000-00000000000a', '{}', ob));

    PERFORM pg_temp.check('order: viewer does not join', NOT pg_temp.joins('30000000-0000-4000-8000-000000000001', viewer_jwt, oa));
    PERFORM pg_temp.check('order: viewer does not broadcast', NOT pg_temp.broadcasts('30000000-0000-4000-8000-000000000001', viewer_jwt, oa));

    PERFORM pg_temp.check('order: other shop does not join A''s order', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000b', '{}', oa));
    PERFORM pg_temp.check('order: other shop joins its own order', pg_temp.joins('20000000-0000-4000-8000-00000000000b', '{}', ob));
    PERFORM pg_temp.check('order: invited does not join', NOT pg_temp.joins('20000000-0000-4000-8000-000000000001', '{}', oa));
    PERFORM pg_temp.check('order: profile off does not join', NOT pg_temp.joins('20000000-0000-4000-8000-000000000d15', '{}', oa));
    PERFORM pg_temp.check('order: signed out does not join', NOT pg_temp.joins('', '{}', oa));
    PERFORM pg_temp.check('order: signed out does not broadcast', NOT pg_temp.broadcasts('', '{}', oa));

    PERFORM pg_temp.check('order: an unknown order', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}',
        'presence:40000000-0000-4000-8000-0000000000ff'));
    PERFORM pg_temp.check('order: no uuid, refused without an error', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}',
        'presence:------------------------------------'));

    PERFORM pg_temp.check('order grants: anon cannot run the check', NOT has_function_privilege('anon', 'public.realtime_order_presence_allowed(text)', 'EXECUTE'));
    PERFORM pg_temp.check('order grants: a signed-in caller runs the check', has_function_privilege('authenticated', 'public.realtime_order_presence_allowed(text)', 'EXECUTE'));
END
$t$;

-- The store editor's co-editor channel.
DO $t$
DECLARE
    ea constant text := 'presence:store-editor:10000000-0000-4000-8000-00000000000a';
    eb constant text := 'presence:store-editor:10000000-0000-4000-8000-00000000000b';
    viewer_jwt constant text := '{"app_metadata":{"support_viewer":true},"session_id":"5e550000-0000-4000-8000-000000000001"}';
BEGIN
    PERFORM pg_temp.check('editor: member joins', pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}', ea));
    PERFORM pg_temp.check('editor: member broadcasts', pg_temp.broadcasts('20000000-0000-4000-8000-00000000000a', '{}', ea));
    PERFORM pg_temp.check('editor: member not on another shop''s editor', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}', eb));
    PERFORM pg_temp.check('editor: no broadcast on another shop''s editor', NOT pg_temp.broadcasts('20000000-0000-4000-8000-00000000000a', '{}', eb));
    PERFORM pg_temp.check('editor: viewer does not join', NOT pg_temp.joins('30000000-0000-4000-8000-000000000001', viewer_jwt, ea));
    PERFORM pg_temp.check('editor: viewer does not broadcast', NOT pg_temp.broadcasts('30000000-0000-4000-8000-000000000001', viewer_jwt, ea));
    PERFORM pg_temp.check('editor: other shop does not join A', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000b', '{}', ea));
    PERFORM pg_temp.check('editor: other shop joins its own', pg_temp.joins('20000000-0000-4000-8000-00000000000b', '{}', eb));
    PERFORM pg_temp.check('editor: invited does not join', NOT pg_temp.joins('20000000-0000-4000-8000-000000000001', '{}', ea));
    PERFORM pg_temp.check('editor: profile off does not join', NOT pg_temp.joins('20000000-0000-4000-8000-000000000d15', '{}', ea));
    PERFORM pg_temp.check('editor: signed out does not join', NOT pg_temp.joins('', '{}', ea));
    PERFORM pg_temp.check('editor: signed out does not broadcast', NOT pg_temp.broadcasts('', '{}', ea));
    PERFORM pg_temp.check('editor shape: no shop id', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}', 'presence:store-editor:not-a-shop'));
    PERFORM pg_temp.check('editor shape: a longer name', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}', ea || ':x'));
    PERFORM pg_temp.check('editor shape: 36 dashes', NOT pg_temp.joins('20000000-0000-4000-8000-00000000000a', '{}',
        'presence:store-editor:------------------------------------'));
    PERFORM pg_temp.check('editor grants: anon cannot run the check', NOT has_function_privilege('anon', 'public.realtime_editor_presence_allowed(text)', 'EXECUTE'));
    PERFORM pg_temp.check('editor grants: a signed-in caller runs the check', has_function_privilege('authenticated', 'public.realtime_editor_presence_allowed(text)', 'EXECUTE'));
END
$t$;

DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS result;

ROLLBACK;
