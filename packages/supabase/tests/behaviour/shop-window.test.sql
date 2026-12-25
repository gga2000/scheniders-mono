-- =============================================================================
-- Shop window, package 3: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (migrations 20261216030000 to 20261216031500)
--   Access: anon and authenticated can run none of the five functions; the
--   service role can, and every call below runs as the service role, which
--   may not read auth.users (the 14 Dec outage).
--   Four facts (admin_shop_window_facts):
--     * wallet days = balance / the average daily order and WhatsApp fees,
--       over 14 days or since the first fee; the monthly plan never counts;
--       under 3 days of fees it is "too early" with no number;
--     * the owner is the first admin to join, never a staff or viewer login;
--       the seven seen-days come from sign-ins, the app's logs, order steps
--       and messages to support, never from staff; the owner's other shops;
--     * undecided receipts (oldest first) and unsolved support questions.
--   Log a call (admin_shop_window_log_call / _edit_call):
--     * "later" needs a time and only "later" takes one;
--     * "later" makes one promised call (task), and gives the shop a support
--       person when it has none; the next call keeps the promise;
--     * a repeat of the same request id logs once;
--     * a person may change their own latest call for 10 minutes, never
--       someone else's, an older one or after 10 minutes;
--     * the call about a renewal the shop turned off is no promise: answered
--       closes it, no answer brings it back in 3 hours, later moves it;
--     * a call logged on a task, then changed: the task follows the answer.
--   Take back money (admin_take_back_topup): within 30 minutes, once, only
--   while the wallet holds it and no plan charge came after, only a top-up
--   by hand, only a super admin; a minus line, the first line kept.
--   Owner phone and email (admin_change_owner_contact): super admins only;
--   a phone is checked against every other shop and needs a yes to share;
--   the email copies follow only a login that already moved.
--   Onboarding job (support_onboard_shops, 20261216032000): its ON CONFLICT
--   matches the widened one-kind index, and a staff promised call does not
--   stop a new shop's first week.
--
-- Runs in CI through run.sh. DO NOT RUN AGAINST PRODUCTION.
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

-- What a statement answers: 'ok', or the refusal's message.
CREATE OR REPLACE FUNCTION pg_temp.refusal(_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE _sql;
    RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
    RETURN CASE WHEN SQLSTATE = '42501' THEN 'denied' ELSE SQLERRM END;
END $$;

DO $$
DECLARE
    _fn text;
BEGIN
    FOREACH _fn IN ARRAY ARRAY[
        'public.admin_shop_window_facts(uuid, timestamptz)',
        'public.admin_shop_window_log_call(uuid, uuid, text, text, text, timestamptz, uuid)',
        'public.admin_shop_window_edit_call(uuid, uuid, text, text, timestamptz)',
        'public.admin_take_back_topup(uuid, uuid, uuid, text)',
        'public.admin_change_owner_contact(uuid, uuid, text, text, text, boolean, boolean, uuid)'
    ] LOOP
        PERFORM pg_temp.check('access: anon can run ' || _fn, NOT has_function_privilege('anon', _fn, 'EXECUTE'));
        PERFORM pg_temp.check('access: authenticated can run ' || _fn, NOT has_function_privilege('authenticated', _fn, 'EXECUTE'));
        PERFORM pg_temp.check('access: service role cannot run ' || _fn, has_function_privilege('service_role', _fn, 'EXECUTE'));
    END LOOP;
END $$;

-- ── People and shops ─────────────────────────────────────────────────────────
-- Staff: a super admin (boss), support staff (agent).
INSERT INTO public.admin_users (user_id, admin_role, is_active, display_name, email) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'super_admin', true, 'Boss', 'boss@example.com'),
    ('aaaaaaaa-0000-4000-8000-000000000002', 'support_staff', true, 'Agent', 'agent@example.com');

-- Logins: the owner, a later admin, an employee, a staff login added to the
-- shop (joined first), and a support viewer.
INSERT INTO auth.users (id, email, last_sign_in_at) VALUES
    ('bbbbbbbb-0000-4000-8000-000000000001', 'owner@shop.iq', now()),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'second@shop.iq', now() - interval '20 days'),
    ('bbbbbbbb-0000-4000-8000-000000000003', 'worker@shop.iq', NULL),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'boss@example.com', now() - interval '5 days'),
    ('bbbbbbbb-0000-4000-8000-000000000009', 'viewer@example.com', now() - interval '3 days');
INSERT INTO public.user_profiles (id, email) VALUES
    ('bbbbbbbb-0000-4000-8000-000000000001', 'owner@shop.iq');
INSERT INTO public.support_viewer_users (user_id, admin_id) VALUES
    ('bbbbbbbb-0000-4000-8000-000000000009', 'aaaaaaaa-0000-4000-8000-000000000001');

INSERT INTO public.tenants (id, display_id, business_name, contact_phone, contact_email, contact_phone_verified_at, created_at) VALUES
    ('11111111-0000-4000-8000-000000000001', 100101, 'Rafidain Perfumes', '07701234567', 'owner@shop.iq', now(), now() - interval '40 days'),
    ('11111111-0000-4000-8000-000000000002', 100102, 'Second Shop', '07709999999', NULL, NULL, now() - interval '30 days'),
    ('11111111-0000-4000-8000-000000000003', 100103, 'Tigris Watches', '+964 770 111 2222', NULL, NULL, now() - interval '20 days');

INSERT INTO public.tenant_members (tenant_id, user_id, role, joined_at) VALUES
    ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'admin', now() - interval '41 days'),
    ('11111111-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000009', 'admin', now() - interval '41 days'),
    ('11111111-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'admin', now() - interval '40 days'),
    ('11111111-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002', 'admin', now() - interval '20 days'),
    ('11111111-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000003', 'employee', now() - interval '10 days'),
    ('11111111-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001', 'admin', now() - interval '30 days');

DO $$
DECLARE
    _shop constant uuid := '11111111-0000-4000-8000-000000000001';
    _young constant uuid := '11111111-0000-4000-8000-000000000002';
    _owner constant uuid := 'bbbbbbbb-0000-4000-8000-000000000001';
    _worker constant uuid := 'bbbbbbbb-0000-4000-8000-000000000003';
    _boss constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
    -- Noon in Baghdad today: every "N days ago" below lands on its own day.
    _noon constant timestamptz := (date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') + interval '12 hours') AT TIME ZONE 'Asia/Baghdad';
    _f jsonb;
    _days jsonb;
BEGIN
    -- Wallet 10,000. Order fees of 1,000 on 5 days, the first 9 days ago:
    -- 5,000 over 10 days = 500 a day = 20 days. A plan charge today, the
    -- shop's own WhatsApp message bought today (once, 15,000) and a fee 20
    -- days ago (before the 14 days) do not count.
    INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES (_shop, 10000), (_young, 4000);
    INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_at)
    SELECT _shop, 'charge', -1000, 0, 'delivered:' || d, _noon - (d || ' days')::interval
      FROM unnest(ARRAY[9, 6, 4, 2, 0]) AS d;
    INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_at) VALUES
        (_shop, 'charge', -25000, 0, 'subscription:x', _noon),
        (_shop, 'charge', -15000, 0, 'custom_wa:x', _noon),
        (_young, 'charge', -55, 0, 'delivered:y', _noon - interval '1 day'),
        (_young, 'charge', -55, 0, 'whatsapp:y', _noon);

    -- Seen days: sign-in today (the owner), the app's log 2 days ago (the
    -- employee), an order step 4 days ago (the owner), a message to support
    -- 6 days ago. Staff steps 5 and 3 days ago count for nothing.
    INSERT INTO public.activity_logs (user_id, action, tenant_id, created_at) VALUES
        (_worker, 'order.create', _shop, _noon - interval '2 days'),
        (_boss, 'order.edit', _shop, _noon - interval '5 days');
    INSERT INTO public.order_events (tenant_id, kind, actor_id, created_at) VALUES
        (_shop, 'status', _owner, _noon - interval '4 days'),
        (_shop, 'status', 'bbbbbbbb-0000-4000-8000-000000000009', _noon - interval '3 days');
    INSERT INTO public.support_messages (tenant_id, sender_kind, created_at) VALUES
        (_shop, 'merchant', _noon - interval '6 days'),
        (_shop, 'staff', _noon - interval '1 day');

    -- Receipts: two waiting, one decided. Questions: one solved, one open.
    INSERT INTO public.wallet_topup_requests (id, tenant_id, amount_iqd, created_at, decided_at) VALUES
        ('22222222-0000-4000-8000-000000000001', _shop, 25000, now() - interval '40 minutes', NULL),
        ('22222222-0000-4000-8000-000000000002', _shop, 10000, now() - interval '10 minutes', NULL),
        ('22222222-0000-4000-8000-000000000003', _shop, 5000, now() - interval '3 days', now() - interval '2 days');
    INSERT INTO public.support_cases (id, tenant_id, status, waiting_since, last_message_preview, last_sender_kind) VALUES
        ('33333333-0000-4000-8000-000000000001', _shop, 'solved', NULL, 'thanks', 'merchant'),
        ('33333333-0000-4000-8000-000000000002', _shop, 'open', now() - interval '12 minutes', 'How do I print the label?', 'merchant');

    SET LOCAL ROLE service_role;
    _f := public.admin_shop_window_facts(_shop, _noon + interval '1 hour');
    _days := _f -> 'owner' -> 'active_days';
    RESET ROLE;

    PERFORM pg_temp.check('facts: wallet state ' || coalesce(_f -> 'wallet' ->> 'state', 'null'), _f -> 'wallet' ->> 'state' = 'ok');
    PERFORM pg_temp.check('facts: wanted 500 a day, got ' || coalesce(_f -> 'wallet' ->> 'daily_iqd', 'null'), (_f -> 'wallet' ->> 'daily_iqd')::numeric = 500);
    PERFORM pg_temp.check('facts: wanted 20 days left, got ' || coalesce(_f -> 'wallet' ->> 'days_left', 'null'), (_f -> 'wallet' ->> 'days_left')::int = 20);
    PERFORM pg_temp.check('facts: fees of 5,000 on 5 days', (_f -> 'wallet' ->> 'fees_14d_iqd')::numeric = 5000 AND (_f -> 'wallet' ->> 'fee_days')::int = 5);
    PERFORM pg_temp.check('facts: 14 bars, today 1,000', jsonb_array_length(_f -> 'wallet' -> 'by_day') = 14 AND (_f -> 'wallet' -> 'by_day' ->> 13)::int = 1000);
    PERFORM pg_temp.check('facts: the owner is the first admin who is not staff: ' || coalesce(_f -> 'owner' ->> 'user_id', 'null'),
        (_f -> 'owner' ->> 'user_id')::uuid = _owner AND _f -> 'owner' ->> 'email' = 'owner@shop.iq');
    PERFORM pg_temp.check('facts: last seen is the owner''s sign-in today', (_f -> 'owner' ->> 'last_seen_at')::timestamptz > now() - interval '1 minute');
    PERFORM pg_temp.check('facts: seen days ' || coalesce(_days::text, 'null'),
        _days = '[true, false, true, false, true, false, true]'::jsonb);
    PERFORM pg_temp.check('facts: the owner''s other shop', _f -> 'owner' -> 'other_shops' -> 0 ->> 'code' = '100102'
        AND jsonb_array_length(_f -> 'owner' -> 'other_shops') = 1);
    PERFORM pg_temp.check('facts: two receipts waiting, the oldest shown',
        (_f -> 'receipt' ->> 'waiting')::int = 2 AND _f -> 'receipt' ->> 'id' = '22222222-0000-4000-8000-000000000001');
    PERFORM pg_temp.check('facts: one open question',
        (_f -> 'chat' ->> 'open')::int = 1 AND _f -> 'chat' ->> 'preview' = 'How do I print the label?');
    PERFORM pg_temp.check('facts: no promised call yet', _f -> 'call_back' = 'null'::jsonb OR _f -> 'call_back' IS NULL);

    -- A shop whose first fee was yesterday: too early, no number.
    SET LOCAL ROLE service_role;
    _f := public.admin_shop_window_facts(_young, _noon + interval '1 hour');
    RESET ROLE;
    PERFORM pg_temp.check('facts: young shop too early, got ' || coalesce(_f -> 'wallet' ->> 'state', 'null'),
        _f -> 'wallet' ->> 'state' = 'too_early' AND _f -> 'wallet' -> 'days_left' = 'null'::jsonb);
    PERFORM pg_temp.check('facts: no receipt, no question', _f -> 'receipt' = 'null'::jsonb AND _f -> 'chat' = 'null'::jsonb);

    -- No shop: no answer.
    SET LOCAL ROLE service_role;
    _f := public.admin_shop_window_facts('99999999-0000-4000-8000-000000000000');
    RESET ROLE;
    PERFORM pg_temp.check('facts: an unknown shop answers null', _f IS NULL);

    -- Not the service role.
    PERFORM set_config('test.role', 'authenticated', true);
    PERFORM pg_temp.check('facts: a signed-in merchant is refused',
        pg_temp.refusal(format('SELECT public.admin_shop_window_facts(%L)', _shop)) = 'denied');
    PERFORM set_config('test.role', '', true);
END $$;

-- ── Log a call ───────────────────────────────────────────────────────────────
DO $$
DECLARE
    _shop constant uuid := '11111111-0000-4000-8000-000000000001';
    _boss constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
    _agent constant uuid := 'aaaaaaaa-0000-4000-8000-000000000002';
    _req constant uuid := '44444444-0000-4000-8000-000000000001';
    _res jsonb;
    _again jsonb;
    _call uuid;
    _n integer;
    _later timestamptz := now() + interval '1 day';
BEGIN
    SET LOCAL ROLE service_role;

    PERFORM pg_temp.check('call: later with no time was taken',
        pg_temp.refusal(format('SELECT public.admin_shop_window_log_call(%L, %L, %L, %L, %L, NULL)', _shop, _agent, 'Agent', 'later', '')) = 'call_back_needs_time');
    PERFORM pg_temp.check('call: done with a time was taken',
        pg_temp.refusal(format('SELECT public.admin_shop_window_log_call(%L, %L, %L, %L, %L, %L)', _shop, _agent, 'Agent', 'done', '', _later)) = 'call_back_only_later');
    PERFORM pg_temp.check('call: a time in the past was taken',
        pg_temp.refusal(format('SELECT public.admin_shop_window_log_call(%L, %L, %L, %L, %L, %L)', _shop, _agent, 'Agent', 'later', '', now() - interval '1 hour')) = 'call_back_time_out_of_range');
    PERFORM pg_temp.check('call: someone who is not staff was not refused',
        pg_temp.refusal(format('SELECT public.admin_shop_window_log_call(%L, %L, %L, %L, %L, NULL)', _shop, 'bbbbbbbb-0000-4000-8000-000000000001', 'Owner', 'done', '')) = 'denied');

    -- Later, Thursday: a promise, and the agent becomes the shop's support person.
    _res := public.admin_shop_window_log_call(_shop, _agent, 'Agent', 'later', '  Will pay on Thursday  ', _later, _req);
    _again := public.admin_shop_window_log_call(_shop, _agent, 'Agent', 'later', 'Will pay on Thursday', _later, _req);
    _call := (_res ->> 'call_id')::uuid;
    PERFORM pg_temp.check('call: the repeat did not answer the first call', (_again ->> 'call_id')::uuid = _call AND (_again ->> 'repeat')::boolean);
    SELECT count(*) INTO _n FROM public.support_calls c WHERE c.tenant_id = _shop;
    PERFORM pg_temp.check('call: wanted one call, got ' || _n, _n = 1);
    PERFORM pg_temp.check('call: the note is trimmed', EXISTS (SELECT 1 FROM public.support_calls c WHERE c.id = _call AND c.note = 'Will pay on Thursday'));
    SELECT count(*) INTO _n FROM public.support_tasks s
     WHERE s.tenant_id = _shop AND s.kind = 'staff_call_back' AND s.done_at IS NULL AND s.due_at = _later
       AND s.id = (SELECT c.task_id FROM public.support_calls c WHERE c.id = _call);
    PERFORM pg_temp.check('call: wanted one open promise tied to the call, got ' || _n, _n = 1);
    PERFORM pg_temp.check('call: the agent is the shop''s support person',
        EXISTS (SELECT 1 FROM public.support_shop_owners o WHERE o.tenant_id = _shop AND o.admin_id = _agent));
    PERFORM pg_temp.check('call: the staff log has the note and the time',
        EXISTS (SELECT 1 FROM public.admin_activity_logs l
                 WHERE l.tenant_id = _shop AND l.action = 'support_task_logged' AND l.actor_email = 'agent@example.com'
                   AND l.details ->> 'note' = 'Will pay on Thursday' AND (l.details ->> 'call_back_at')::timestamptz = _later));
    PERFORM pg_temp.check('call: the facts show the promise',
        (public.admin_shop_window_facts(_shop) -> 'call_back' ->> 'due_at')::timestamptz = _later);

    -- Someone else's call, or after 10 minutes: refused.
    PERFORM pg_temp.check('edit: the boss changed the agent''s call',
        pg_temp.refusal(format('SELECT public.admin_shop_window_edit_call(%L, %L, %L, %L, NULL)', _call, _boss, 'done', '')) = 'call_not_yours');

    -- The agent changes it to done: the promise goes.
    _res := public.admin_shop_window_edit_call(_call, _agent, 'done', 'Paid already', NULL);
    PERFORM pg_temp.check('edit: done', _res ->> 'outcome' = 'done');
    SELECT count(*) INTO _n FROM public.support_tasks s WHERE s.tenant_id = _shop AND s.kind = 'staff_call_back';
    PERFORM pg_temp.check('edit: the promise is still there', _n = 0);
    PERFORM pg_temp.check('edit: logged', EXISTS (SELECT 1 FROM public.admin_activity_logs l WHERE l.action = 'support_call_edited' AND l.details ->> 'note' = 'Paid already'));
    -- And back to later: a new promise.
    _res := public.admin_shop_window_edit_call(_call, _agent, 'later', 'Call Thursday', _later);
    SELECT count(*) INTO _n FROM public.support_tasks s WHERE s.tenant_id = _shop AND s.kind = 'staff_call_back' AND s.done_at IS NULL;
    PERFORM pg_temp.check('edit: later again made no promise', _n = 1);

    -- The boss calls: the promise is kept (closed), and no new one waits.
    _res := public.admin_shop_window_log_call(_shop, _boss, 'Boss', 'done', '', NULL);
    SELECT count(*) INTO _n FROM public.support_tasks s WHERE s.tenant_id = _shop AND s.kind = 'staff_call_back' AND s.done_at IS NULL;
    PERFORM pg_temp.check('call: a later call did not keep the promise', _n = 0);
    -- The agent's call is no longer the latest.
    PERFORM pg_temp.check('edit: an older call was changed',
        pg_temp.refusal(format('SELECT public.admin_shop_window_edit_call(%L, %L, %L, %L, NULL)', _call, _agent, 'no_answer', '')) = 'call_not_latest');

    -- A call 11 minutes old.
    RESET ROLE;
    UPDATE public.support_calls c SET created_at = now() - interval '11 minutes' WHERE c.id = (_res ->> 'call_id')::uuid;
    SET LOCAL ROLE service_role;
    PERFORM pg_temp.check('edit: a call 11 minutes old was changed',
        pg_temp.refusal(format('SELECT public.admin_shop_window_edit_call(%L, %L, %L, %L, NULL)', _res ->> 'call_id', _boss, 'no_answer', '')) = 'call_edit_too_late');

    -- A second promise on a shop that already had one closed: allowed.
    _res := public.admin_shop_window_log_call(_shop, _boss, 'Boss', 'later', '', _later + interval '1 day');
    SELECT count(*) INTO _n FROM public.support_tasks s WHERE s.tenant_id = _shop AND s.kind = 'staff_call_back';
    PERFORM pg_temp.check('call: a shop can be promised a call again, got ' || _n, _n = 2);
    RESET ROLE;
END $$;

-- ── The call about a renewal turned off, and calls logged on a task ─────────
DO $$
DECLARE
    _shop constant uuid := '11111111-0000-4000-8000-000000000077';
    _boss constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
    _agent constant uuid := 'aaaaaaaa-0000-4000-8000-000000000002';
    _renewal constant uuid := '55555555-0000-4000-8000-000000000001';
    _welcome constant uuid := '55555555-0000-4000-8000-000000000002';
    _promise constant uuid := '55555555-0000-4000-8000-000000000003';
    _asked constant uuid := '55555555-0000-4000-8000-000000000004';
    _later timestamptz := now() + interval '1 day';
    _res jsonb;
    _call public.support_calls;
    _t public.support_tasks;
    _n integer;
BEGIN
    INSERT INTO public.tenants (id, display_id, business_name) VALUES (_shop, 100177, 'Renewal shop');
    INSERT INTO public.support_tasks (id, tenant_id, kind, topic, due_at, created_at)
    VALUES (_renewal, _shop, 'staff_call_back', 'renewal_price', now() - interval '1 hour', now() - interval '2 hours');
    SET LOCAL ROLE service_role;

    _res := public.admin_shop_window_facts(_shop);
    PERFORM pg_temp.check('renewal: the facts give the call and its reason, not as a promise',
        _res -> 'renewal_call' ->> 'topic' = 'renewal_price' AND (_res -> 'renewal_call' ->> 'due_at')::timestamptz = now() - interval '1 hour'
        AND _res -> 'call_back' = 'null'::jsonb);

    -- No answer: it comes back in 3 hours.
    _res := public.admin_shop_window_log_call(_shop, _agent, 'Agent', 'no_answer', '', NULL);
    SELECT * INTO _t FROM public.support_tasks s WHERE s.id = _renewal;
    PERFORM pg_temp.check('renewal: no answer brings it back in 3 hours',
        _t.done_at IS NULL AND _t.attempts = 1 AND _t.due_at = (_res ->> 'created_at')::timestamptz + interval '3 hours');
    -- Changed to later: moved to that time, and it is the call's promise.
    PERFORM public.admin_shop_window_edit_call((_res ->> 'call_id')::uuid, _agent, 'later', '', _later);
    SELECT * INTO _t FROM public.support_tasks s WHERE s.id = _renewal;
    SELECT * INTO _call FROM public.support_calls c WHERE c.id = (_res ->> 'call_id')::uuid;
    SELECT count(*) INTO _n FROM public.support_tasks s WHERE s.tenant_id = _shop;
    PERFORM pg_temp.check('renewal: later moves it, and makes no second call',
        _t.done_at IS NULL AND _t.due_at = _later AND _t.attempts = 1 AND _call.task_id = _renewal AND _n = 1);
    PERFORM pg_temp.check('renewal: who said later is the shop''s support person',
        EXISTS (SELECT 1 FROM public.support_shop_owners o WHERE o.tenant_id = _shop AND o.admin_id = _agent));
    -- Changed to done: closed, never deleted; and open again on "no answer".
    PERFORM public.admin_shop_window_edit_call(_call.id, _agent, 'done', '', NULL);
    SELECT * INTO _t FROM public.support_tasks s WHERE s.id = _renewal;
    PERFORM pg_temp.check('renewal: answered closes it', _t.done_at = _call.created_at AND _t.done_by = _agent);
    PERFORM pg_temp.check('renewal: closed, the facts drop it', public.admin_shop_window_facts(_shop) -> 'renewal_call' = 'null'::jsonb);
    PERFORM public.admin_shop_window_edit_call(_call.id, _agent, 'no_answer', '', NULL);
    SELECT * INTO _t FROM public.support_tasks s WHERE s.id = _renewal;
    PERFORM pg_temp.check('renewal: a changed answer opens it again', _t.done_at IS NULL AND _t.due_at = _call.created_at + interval '3 hours');

    -- A promise beside it, then answered from the shop: both are closed.
    INSERT INTO public.support_tasks (id, tenant_id, kind, due_at, created_at) VALUES (_promise, _shop, 'staff_call_back', _later, now() - interval '1 hour');
    _res := public.admin_shop_window_log_call(_shop, _boss, 'Boss', 'done', '', NULL);
    SELECT count(*) INTO _n FROM public.support_tasks s WHERE s.tenant_id = _shop AND s.done_at IS NULL;
    PERFORM pg_temp.check('renewal: answered, with a promise beside it, leaves ' || _n || ' open', _n = 0);
    -- The shop turned renewal on and off again meanwhile: a new call waits, the old one stays closed.
    INSERT INTO public.support_tasks (tenant_id, kind, topic, due_at, created_at) VALUES (_shop, 'staff_call_back', 'renewal_closing', _later, clock_timestamp());
    PERFORM public.admin_shop_window_edit_call((_res ->> 'call_id')::uuid, _boss, 'no_answer', '', NULL);
    SELECT * INTO _t FROM public.support_tasks s WHERE s.id = _renewal;
    PERFORM pg_temp.check('renewal: a closed one is not opened beside a new one', _t.done_at IS NOT NULL);
    -- "Later" with a promise and the call about the renewal: one call waits, at that time.
    INSERT INTO public.support_tasks (tenant_id, kind, due_at, created_at) VALUES (_shop, 'staff_call_back', _later, now() - interval '1 hour');
    PERFORM public.admin_shop_window_log_call(_shop, _boss, 'Boss', 'later', '', _later + interval '2 hours');
    SELECT count(*) FILTER (WHERE s.due_at = _later + interval '2 hours' AND s.topic = 'renewal_closing') * 10 + count(*) INTO _n
      FROM public.support_tasks s WHERE s.tenant_id = _shop AND s.done_at IS NULL;
    PERFORM pg_temp.check('renewal: later leaves one call, the one about the renewal', _n = 11);
    DELETE FROM public.support_tasks s WHERE s.tenant_id = _shop;

    -- Logged on the welcome call from a list, then changed in the window: the task follows, and stays.
    INSERT INTO public.support_tasks (id, tenant_id, kind, due_at, created_at) VALUES (_welcome, _shop, 'welcome_call', now(), now() - interval '1 day');
    PERFORM public.support_task_log(_welcome, _agent, 'Agent', 'done', '');
    SELECT * INTO _call FROM public.support_calls c WHERE c.task_id = _welcome;
    PERFORM public.admin_shop_window_edit_call(_call.id, _agent, 'no_answer', '', NULL);
    SELECT * INTO _t FROM public.support_tasks s WHERE s.id = _welcome;
    SELECT * INTO _call FROM public.support_calls c WHERE c.id = _call.id;
    PERFORM pg_temp.check('task: a welcome call nobody answered after all is open again',
        _t.done_at IS NULL AND _t.done_by IS NULL AND _t.due_at = _call.created_at + interval '3 hours' AND _t.attempts = 1 AND _call.task_id = _welcome);
    -- On a promise: changed to done, it is closed and still there.
    INSERT INTO public.support_tasks (id, tenant_id, kind, due_at, created_at) VALUES (_promise, _shop, 'staff_call_back', now(), now() - interval '1 day');
    PERFORM public.support_task_log(_promise, _agent, 'Agent', 'no_answer', '');
    SELECT * INTO _call FROM public.support_calls c WHERE c.task_id = _promise;
    PERFORM public.admin_shop_window_edit_call(_call.id, _agent, 'done', '', NULL);
    PERFORM pg_temp.check('task: a promise kept after all is closed, not deleted',
        EXISTS (SELECT 1 FROM public.support_tasks s WHERE s.id = _promise AND s.done_at = _call.created_at));
    PERFORM public.admin_shop_window_edit_call(_call.id, _agent, 'later', '', _later);
    PERFORM pg_temp.check('task: later moves the promise it was logged on',
        (SELECT s.due_at FROM public.support_tasks s WHERE s.tenant_id = _shop AND s.kind = 'staff_call_back' AND s.done_at IS NULL) = _later);
    -- The shop asked for a call again right after: its new one stands.
    INSERT INTO public.support_tasks (id, tenant_id, kind, phone, due_at, created_at) VALUES (_asked, _shop, 'call_back', '07700000001', now(), now() - interval '1 day');
    PERFORM public.support_task_log(_asked, _agent, 'Agent', 'done', '');
    SELECT * INTO _call FROM public.support_calls c WHERE c.task_id = _asked;
    INSERT INTO public.support_tasks (tenant_id, kind, phone, due_at, created_at) VALUES (_shop, 'call_back', '07700000001', now(), clock_timestamp());
    PERFORM public.admin_shop_window_edit_call(_call.id, _agent, 'no_answer', '', NULL);
    PERFORM pg_temp.check('task: a new call the shop asked for stands, the old one stays closed',
        (SELECT s.done_at IS NOT NULL FROM public.support_tasks s WHERE s.id = _asked)
        AND (SELECT count(*) FROM public.support_tasks s WHERE s.tenant_id = _shop AND s.kind = 'call_back' AND s.done_at IS NULL) = 1);
    RESET ROLE;
END $$;

-- ── Take back money ──────────────────────────────────────────────────────────
DO $$
DECLARE
    _shop constant uuid := '11111111-0000-4000-8000-000000000001';
    _boss constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
    _agent constant uuid := 'aaaaaaaa-0000-4000-8000-000000000002';
    _ok uuid := gen_random_uuid();
    _old uuid := gen_random_uuid();
    _receipt uuid := gen_random_uuid();
    _big uuid := gen_random_uuid();
    _res jsonb;
    _debtor constant uuid := '11111111-0000-4000-8000-000000000002';
    _debt_topup uuid := gen_random_uuid();
    _w public.wallet;
    _n integer;
BEGIN
    -- The facts' plan charge sits at noon today, which may be later than now.
    DELETE FROM public.wallet_transactions x WHERE x.reference_id = 'subscription:x';
    UPDATE public.wallet w SET balance_iqd = 30000, total_topped_up_iqd = 50000 WHERE w.tenant_id = _shop;
    INSERT INTO public.wallet_transactions (id, tenant_id, type, amount_iqd, balance_after_iqd, payment_method, created_by, reference_id, created_at) VALUES
        (_ok, _shop, 'topup', 10000, 30000, 'manual', _boss, 'admin_topup:r1:' || _shop, now() - interval '20 minutes'),
        (_old, _shop, 'topup', 5000, 20000, 'manual', _boss, 'admin_topup:r2:' || _shop, now() - interval '31 minutes'),
        (_receipt, _shop, 'topup', 5000, 15000, 'manual', _boss, 'topup_request:x', now() - interval '5 minutes'),
        (_big, _shop, 'topup', 40000, 45000, 'manual', _boss, 'admin_topup:r3:' || _shop, now() - interval '2 minutes');

    SET LOCAL ROLE service_role;
    PERFORM pg_temp.check('take back: support staff were not refused',
        pg_temp.refusal(format('SELECT public.admin_take_back_topup(%L, %L, %L, %L)', _shop, _ok, _agent, 'typo')) = 'denied');
    PERFORM pg_temp.check('take back: no reason was taken',
        pg_temp.refusal(format('SELECT public.admin_take_back_topup(%L, %L, %L, %L)', _shop, _ok, _boss, ' ')) = 'take_back_needs_reason');
    PERFORM pg_temp.check('take back: 31 minutes was not too late',
        pg_temp.refusal(format('SELECT public.admin_take_back_topup(%L, %L, %L, %L)', _shop, _old, _boss, 'typo')) = 'take_back_too_late');
    PERFORM pg_temp.check('take back: a receipt was taken back',
        pg_temp.refusal(format('SELECT public.admin_take_back_topup(%L, %L, %L, %L)', _shop, _receipt, _boss, 'typo')) = 'take_back_not_by_hand');
    PERFORM pg_temp.check('take back: another shop''s line was taken back',
        pg_temp.refusal(format('SELECT public.admin_take_back_topup(%L, %L, %L, %L)', '11111111-0000-4000-8000-000000000002', _ok, _boss, 'typo')) = 'take_back_not_by_hand');
    PERFORM pg_temp.check('take back: more than the wallet holds was taken back',
        pg_temp.refusal(format('SELECT public.admin_take_back_topup(%L, %L, %L, %L)', _shop, _big, _boss, 'typo')) = 'take_back_spent');

    _res := public.admin_take_back_topup(_shop, _ok, _boss, '  Added 10,000 instead of 1,000  ');
    PERFORM pg_temp.check('take back: refused ' || _res::text, (_res ->> 'success')::boolean AND (_res ->> 'new_balance')::numeric = 20000);
    PERFORM pg_temp.check('take back: done twice',
        pg_temp.refusal(format('SELECT public.admin_take_back_topup(%L, %L, %L, %L)', _shop, _ok, _boss, 'typo')) = 'take_back_done_twice');
    RESET ROLE;

    SELECT * INTO _w FROM public.wallet w WHERE w.tenant_id = _shop;
    PERFORM pg_temp.check('take back: wallet ' || _w.balance_iqd || ' / topped up ' || _w.total_topped_up_iqd,
        _w.balance_iqd = 20000 AND _w.total_topped_up_iqd = 40000);
    PERFORM pg_temp.check('take back: the first line was changed',
        EXISTS (SELECT 1 FROM public.wallet_transactions x WHERE x.id = _ok AND x.amount_iqd = 10000 AND x.type = 'topup'));
    SELECT count(*) INTO _n FROM public.wallet_transactions x
     WHERE x.reference_id = 'take_back:' || _ok AND x.type = 'adjustment' AND x.amount_iqd = -10000
       AND x.balance_after_iqd = 20000 AND x.created_by = _boss AND x.description = 'Taken back: Added 10,000 instead of 1,000';
    PERFORM pg_temp.check('take back: wanted one minus line, got ' || _n, _n = 1);
    PERFORM pg_temp.check('take back: logged',
        EXISTS (SELECT 1 FROM public.admin_activity_logs l WHERE l.action = 'take_back_topup' AND l.actor_email = 'boss@example.com'
                   AND (l.details ->> 'amount_iqd')::numeric = 10000));

    -- A plan charge after the money: it paid a month, so it stays.
    INSERT INTO public.wallet_transactions (id, tenant_id, type, amount_iqd, balance_after_iqd, payment_method, created_by, reference_id, created_at) VALUES
        (_old, _shop, 'topup', 1000, 21000, 'manual', _boss, 'admin_topup:r4:' || _shop, now() - interval '3 minutes')
    ON CONFLICT (id) DO UPDATE SET amount_iqd = 1000, reference_id = excluded.reference_id, created_at = excluded.created_at;
    INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_at) VALUES
        (_shop, 'charge', -9000, 12000, 'subscription:m', now() - interval '1 minute');
    SET LOCAL ROLE service_role;
    PERFORM pg_temp.check('take back: money that paid a month was taken back',
        pg_temp.refusal(format('SELECT public.admin_take_back_topup(%L, %L, %L, %L)', _shop, _old, _boss, 'typo')) = 'take_back_spent');
    RESET ROLE;

    -- A shop 8,000 in debt got 50,000 by mistake and spent none of it: the
    -- money comes back and the debt stands. Once 1,000 of it is spent, no.
    UPDATE public.wallet w SET balance_iqd = 42000, total_topped_up_iqd = 50000 WHERE w.tenant_id = _debtor;
    INSERT INTO public.wallet_transactions (id, tenant_id, type, amount_iqd, balance_after_iqd, payment_method, created_by, reference_id, created_at) VALUES
        (_debt_topup, _debtor, 'topup', 50000, 42000, 'manual', _boss, 'admin_topup:r5:' || _debtor, now() - interval '5 minutes');
    UPDATE public.wallet w SET balance_iqd = 41000 WHERE w.tenant_id = _debtor;
    SET LOCAL ROLE service_role;
    PERFORM pg_temp.check('take back: money a shop in debt has spent was taken back',
        pg_temp.refusal(format('SELECT public.admin_take_back_topup(%L, %L, %L, %L)', _debtor, _debt_topup, _boss, 'typo')) IS NOT DISTINCT FROM 'take_back_spent');
    RESET ROLE;
    UPDATE public.wallet w SET balance_iqd = 42000 WHERE w.tenant_id = _debtor;
    SET LOCAL ROLE service_role;
    _res := public.admin_take_back_topup(_debtor, _debt_topup, _boss, 'Wrong shop');
    RESET ROLE;
    PERFORM pg_temp.check('take back: the debt of 8,000 stands again, got ' || _res::text, (_res ->> 'new_balance')::numeric = -8000);
END $$;

-- ── Owner phone and email ────────────────────────────────────────────────────
DO $$
DECLARE
    _shop constant uuid := '11111111-0000-4000-8000-000000000001';
    _owner constant uuid := 'bbbbbbbb-0000-4000-8000-000000000001';
    _boss constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
    _agent constant uuid := 'aaaaaaaa-0000-4000-8000-000000000002';
    _res jsonb;
    _t public.tenants;
BEGIN
    SET LOCAL ROLE service_role;
    PERFORM pg_temp.check('owner: support staff were not refused',
        pg_temp.refusal(format('SELECT public.admin_change_owner_contact(%L, %L, %L, %L, %L)', _shop, _agent, 'phone', '07701112222', 'asked')) = 'denied');
    PERFORM pg_temp.check('owner: a bad number was taken',
        pg_temp.refusal(format('SELECT public.admin_change_owner_contact(%L, %L, %L, %L, %L)', _shop, _boss, 'phone', '0770111', 'asked')) = 'owner_contact_bad_phone');
    PERFORM pg_temp.check('owner: the same number was taken',
        pg_temp.refusal(format('SELECT public.admin_change_owner_contact(%L, %L, %L, %L, %L)', _shop, _boss, 'phone', '07701234567', 'asked')) = 'owner_contact_same');

    -- The new number is Tigris Watches' (written +964 770 111 2222).
    _res := public.admin_change_owner_contact(_shop, _boss, 'phone', '07701112222', '', false, true);
    PERFORM pg_temp.check('owner: the dry run did not find the other shop: ' || _res::text,
        (_res ->> 'dry_run')::boolean AND _res -> 'shared_with' -> 0 ->> 'name' = 'Tigris Watches');
    _res := public.admin_change_owner_contact(_shop, _boss, 'phone', '07701112222', 'Owner asked', false);
    PERFORM pg_temp.check('owner: a shared number was saved without a yes: ' || _res::text,
        NOT (_res ->> 'success')::boolean AND _res ->> 'error' = 'phone_on_other_shops');
    PERFORM pg_temp.check('owner: the phone changed without a yes',
        EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _shop AND t.contact_phone = '07701234567'));
    _res := public.admin_change_owner_contact(_shop, _boss, 'phone', '07701112222', 'Owner asked, same person', true);
    PERFORM pg_temp.check('owner: the phone was not saved: ' || _res::text, (_res ->> 'success')::boolean);
    RESET ROLE;
    SELECT * INTO _t FROM public.tenants t WHERE t.id = _shop;
    PERFORM pg_temp.check('owner: phone ' || coalesce(_t.contact_phone, 'null'),
        _t.contact_phone = '07701112222' AND _t.contact_phone_verified_at IS NULL);
    PERFORM pg_temp.check('owner: the phone change is not logged with old and new',
        EXISTS (SELECT 1 FROM public.admin_activity_logs l WHERE l.action = 'owner_phone_changed'
                   AND l.details ->> 'from' = '07701234567' AND l.details ->> 'to' = '07701112222'
                   AND l.details ->> 'reason' = 'Owner asked, same person'));

    -- Email: only once the login itself moved.
    SET LOCAL ROLE service_role;
    PERFORM pg_temp.check('owner: email copies moved before the login',
        pg_temp.refusal(format('SELECT public.admin_change_owner_contact(%L, %L, %L, %L, %L, false, false, %L)', _shop, _boss, 'email', 'New@Shop.iq', 'typo', _owner)) = 'owner_contact_login_not_moved');
    PERFORM pg_temp.check('owner: a login that is not an admin of the shop was taken',
        pg_temp.refusal(format('SELECT public.admin_change_owner_contact(%L, %L, %L, %L, %L, false, false, %L)', _shop, _boss, 'email', 'new@shop.iq', 'typo', 'bbbbbbbb-0000-4000-8000-000000000003')) = 'owner_contact_not_owner');
    RESET ROLE;
    -- The shop's contact email is not the login: the log and the check name the login.
    UPDATE public.tenants t SET contact_email = 'info@shop.iq' WHERE t.id = _shop;
    INSERT INTO auth.identities (user_id, provider) VALUES (_owner, 'email'), (_owner, 'google'), (_boss, 'google');
    INSERT INTO auth.sessions (user_id) VALUES (_owner), (_owner), (_boss);
    INSERT INTO auth.one_time_tokens (user_id, token_hash) VALUES (_owner, 'reset-link');
    INSERT INTO public.user_passkeys (user_id, credential_id) VALUES (_owner, 'old-phone');
    SET LOCAL ROLE service_role;
    _res := public.admin_change_owner_contact(_shop, _boss, 'email', 'new@shop.iq', '', false, true, _owner);
    RESET ROLE;
    PERFORM pg_temp.check('owner: the check names ' || (_res ->> 'from'), _res ->> 'from' = 'owner@shop.iq');
    PERFORM pg_temp.check('owner: a check signed the owner out', (SELECT count(*) FROM auth.sessions s WHERE s.user_id = _owner) = 2);
    UPDATE auth.users u SET email = 'new@shop.iq' WHERE u.id = _owner;
    SET LOCAL ROLE service_role;
    _res := public.admin_change_owner_contact(_shop, _boss, 'email', ' New@Shop.iq ', 'Typo at sign-up', false, false, _owner);
    RESET ROLE;
    PERFORM pg_temp.check('owner: email not saved: ' || _res::text, (_res ->> 'success')::boolean);
    PERFORM pg_temp.check('owner: the copies did not follow',
        EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _shop AND t.contact_email = 'new@shop.iq')
        AND EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = _owner AND p.email = 'new@shop.iq'));
    PERFORM pg_temp.check('owner: the old mailbox kept a way in',
        NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.user_id = _owner)
        AND NOT EXISTS (SELECT 1 FROM auth.one_time_tokens o WHERE o.user_id = _owner)
        AND NOT EXISTS (SELECT 1 FROM public.user_passkeys k WHERE k.user_id = _owner)
        AND (SELECT array_agg(i.provider) FROM auth.identities i WHERE i.user_id = _owner) = ARRAY['email']);
    PERFORM pg_temp.check('owner: someone else was signed out',
        EXISTS (SELECT 1 FROM auth.sessions s WHERE s.user_id = _boss) AND EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id = _boss));
    PERFORM pg_temp.check('owner: the email change is not logged',
        EXISTS (SELECT 1 FROM public.admin_activity_logs l WHERE l.action = 'owner_email_changed'
                   AND l.details ->> 'from' = 'owner@shop.iq' AND l.details ->> 'to' = 'new@shop.iq'));
END $$;

-- ── The onboarding job after the call kinds changed (20261216032000) ────────
-- 20261216030500 widened support_tasks_one_kind to skip both call kinds; the
-- job's ON CONFLICT must name the same predicate or every run fails. A call
-- staff promised a brand new shop must not stop its first week either.
DO $$
DECLARE
    _new constant uuid := '11111111-0000-4000-8000-000000000099';
    _res jsonb;
    _again jsonb;
BEGIN
    INSERT INTO public.tenants (id, display_id, business_name, created_at)
    VALUES (_new, 100199, 'New shop', now() - interval '1 hour');
    INSERT INTO public.support_tasks (tenant_id, kind, due_at)
    VALUES (_new, 'staff_call_back', now() + interval '1 day');

    SET LOCAL ROLE service_role;
    _res := public.support_onboard_shops(now());
    _again := public.support_onboard_shops(now());
    RESET ROLE;

    PERFORM pg_temp.check('onboard: the new shop got its four first-week tasks, got '
            || (SELECT count(*) FROM public.support_tasks t WHERE t.tenant_id = _new AND t.kind <> 'staff_call_back')::text,
        (SELECT count(*) FROM public.support_tasks t WHERE t.tenant_id = _new
            AND t.kind = ANY (ARRAY['welcome_call', 'store_check', 'first_order', 'trial_end'])) = 4);
    PERFORM pg_temp.check('onboard: the promised call stays', EXISTS (
        SELECT 1 FROM public.support_tasks t WHERE t.tenant_id = _new AND t.kind = 'staff_call_back'));
    PERFORM pg_temp.check('onboard: a second run adds nothing, got ' || coalesce(_again ->> 'tasks', 'null'),
        (_again ->> 'tasks')::int = 0);
END $$;

DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS status;

ROLLBACK;
