-- =============================================================================
-- System status, page opens and the morning brief: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (migration admin_status_and_page_opens)
--   Access:
--     * anon and authenticated can run none of the functions; the service
--       role (the admin app) can, and every call below runs as it.
--   Page opens:
--     * two opens of a page by one person on one Baghdad day are one row
--       with 2; the counts give the page's first day.
--   Signals:
--     * orders leave out the demo store, stores built for a lead, test and
--       deleted orders, and keep our own shop's; last hour, today, the
--       same hour of the same weekday in the last 4 weeks, by hour;
--     * Prime: a link whose last error is a refused login is counted;
--       a change waiting over an hour is stuck;
--     * phone alert results of the last hour, receipts waiting, the demo
--       store's slug and the parts switched off on purpose.
--   Record and alerts:
--     * a red part sends one push to the super admins with a device, and no
--       other; again within the hour sends nothing; after an hour, once more;
--     * a part back from red sends "working again" once;
--     * a stop in orders is over when an order comes, not when the part
--       stops being red: no "working again" before that, one after it;
--     * a part off on purpose is recorded as off whatever the check said,
--       and never sends.
--   Board:
--     * 96 slots, the newest slot red for the part that is red; the red
--       stretch is an incident, still open; this month's share up.
--   Switching a part off:
--     * support staff are refused; a super admin's switch is kept and logged.
--   Morning brief:
--     * one line with yesterday's numbers, once a Baghdad day; scheduled
--       at 06:00 UTC (9:00 AM Baghdad);
--     * a whole day with no order is named, never "All parts running";
--     * checks that stopped are named, with since when.
--   Order rehearsal:
--     * places an order at the demo store and leaves none; says what refused
--       it; has no answer with nothing to sell.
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

DO $$
DECLARE
    _fn text;
BEGIN
    FOREACH _fn IN ARRAY ARRAY[
        'public.admin_note_page_open(text, uuid, timestamptz)',
        'public.admin_page_open_counts(integer, timestamptz)',
        'public.system_status_signals(timestamptz)',
        'public.system_status_push(text, text, text)',
        'public.system_record_checks(jsonb, timestamptz)',
        'public.system_status_board(timestamptz)',
        'public.system_set_part_off(text, boolean, uuid, text)',
        'public.system_morning_brief(timestamptz)',
        'public.system_rehearse_order()'
    ] LOOP
        PERFORM pg_temp.check('access: anon can run ' || _fn, NOT has_function_privilege('anon', _fn, 'EXECUTE'));
        PERFORM pg_temp.check('access: authenticated can run ' || _fn, NOT has_function_privilege('authenticated', _fn, 'EXECUTE'));
        PERFORM pg_temp.check('access: service role cannot run ' || _fn, has_function_privilege('service_role', _fn, 'EXECUTE'));
    END LOOP;
    FOREACH _fn IN ARRAY ARRAY['public.system_checks', 'public.system_parts_off', 'public.system_alerts', 'public.admin_page_opens'] LOOP
        PERFORM pg_temp.check('access: anon can read ' || _fn, NOT has_table_privilege('anon', _fn, 'SELECT'));
        PERFORM pg_temp.check('access: authenticated can read ' || _fn, NOT has_table_privilege('authenticated', _fn, 'SELECT'));
    END LOOP;
END $$;

-- Wednesday 16 Dec 2026, noon in Baghdad.
SELECT set_config('tt.now', '2026-12-16 12:00:00+03', true);

INSERT INTO public.tenants (id, business_name, slug, plan, is_demo, is_prospect, trial_ends_at, created_at) VALUES
    ('00000000-0000-4000-8000-000000000001', 'Real shop', 'real', 'starter', false, false, '2026-12-16 23:00:00+03', '2026-12-15 10:00:00+03'),
    ('00000000-0000-4000-8000-000000000002', 'Our shop', 'ours', 'internal', false, false, NULL, '2026-11-01 10:00:00+03'),
    ('00000000-0000-4000-8000-000000000003', 'Demo', 'demo-shop', 'starter', true, false, NULL, '2026-11-01 10:00:00+03'),
    ('00000000-0000-4000-8000-000000000004', 'Lead store', 'lead', 'starter', false, true, NULL, '2026-12-15 11:00:00+03'),
    ('00000000-0000-4000-8000-000000000005', 'Paid early', 'paid-early', 'starter', false, false, '2026-12-16 20:00:00+03', '2026-12-09 10:00:00+03');
-- Its trial date is today, but it already pays: no trial ends.
UPDATE public.tenants SET status = 'trial' WHERE slug IN ('real', 'demo-shop', 'lead');

INSERT INTO public.orders (tenant_id, created_at, price, is_test, deleted_at, status) VALUES
    -- Counted: last hour (2), earlier today (1), same hour 7 and 14 days ago (3), yesterday (2).
    ('00000000-0000-4000-8000-000000000001', '2026-12-16 11:40:00+03', 25000, NULL, NULL, 'new'),
    ('00000000-0000-4000-8000-000000000002', '2026-12-16 11:10:00+03', 30000, NULL, NULL, 'new'),
    ('00000000-0000-4000-8000-000000000001', '2026-12-16 09:15:00+03', 10000, NULL, NULL, 'new'),
    ('00000000-0000-4000-8000-000000000001', '2026-12-09 12:05:00+03', 10000, NULL, NULL, 'delivered'),
    ('00000000-0000-4000-8000-000000000001', '2026-12-09 12:35:00+03', 10000, NULL, NULL, 'delivered'),
    ('00000000-0000-4000-8000-000000000002', '2026-12-02 12:20:00+03', 10000, NULL, NULL, 'delivered'),
    ('00000000-0000-4000-8000-000000000001', '2026-12-15 15:00:00+03', 20000, NULL, NULL, 'new'),
    ('00000000-0000-4000-8000-000000000002', '2026-12-15 16:00:00+03', 5000, NULL, NULL, 'new'),
    -- Not counted: demo, lead store, test, deleted, unfinished checkout.
    ('00000000-0000-4000-8000-000000000003', '2026-12-16 11:50:00+03', 99000, NULL, NULL, 'new'),
    ('00000000-0000-4000-8000-000000000004', '2026-12-16 11:50:00+03', 99000, NULL, NULL, 'new'),
    ('00000000-0000-4000-8000-000000000001', '2026-12-16 11:55:00+03', 99000, true, NULL, 'new'),
    ('00000000-0000-4000-8000-000000000001', '2026-12-16 11:56:00+03', 99000, NULL, '2026-12-16 11:57:00+03', 'new'),
    ('00000000-0000-4000-8000-000000000001', '2026-12-16 11:58:00+03', 99000, NULL, NULL, 'pending_checkout');

INSERT INTO public.prime_connections (tenant_id, is_active, last_synced_at, last_error) VALUES
    ('00000000-0000-4000-8000-000000000001', true, '2026-12-16 11:55:00+03', 'sync: 401 from Prime'),
    ('00000000-0000-4000-8000-000000000002', true, '2026-12-16 11:56:00+03', NULL),
    ('00000000-0000-4000-8000-000000000003', false, '2026-12-01 10:00:00+03', 'old');
INSERT INTO public.prime_shipments (push_needed_at, cancel_needed_at, cancelled_at) VALUES
    ('2026-12-16 10:30:00+03', NULL, NULL),
    ('2026-12-16 11:45:00+03', NULL, NULL),
    (NULL, '2026-12-16 09:00:00+03', '2026-12-16 09:30:00+03');

INSERT INTO public.notification_deliveries (channel, status, created_at) VALUES
    ('push', 'sent', '2026-12-16 11:30:00+03'),
    ('app', 'failed', '2026-12-16 11:31:00+03'),
    ('in_app', 'sent', '2026-12-16 11:59:00+03'),
    ('push', 'sent', '2026-12-16 08:00:00+03');

-- Sales are what was delivered yesterday, whenever it was ordered: 40,000 from
-- the 2nd, not the return, not the cancelled order, not the practice one.
INSERT INTO public.orders (tenant_id, created_at, price, status, is_return, guide_practice, delivered_at) VALUES
    ('00000000-0000-4000-8000-000000000001', '2026-11-20 12:00:00+03', 40000, 'delivered', NULL, NULL, '2026-12-15 18:00:00+03'),
    ('00000000-0000-4000-8000-000000000001', '2026-11-20 12:00:00+03', -34750, 'completed', true, NULL, '2026-12-15 18:00:00+03'),
    ('00000000-0000-4000-8000-000000000001', '2026-11-20 12:00:00+03', 70000, 'cancelled', NULL, NULL, NULL),
    ('00000000-0000-4000-8000-000000000001', '2026-11-20 12:00:00+03', 60000, 'delivered', NULL, true, '2026-12-15 18:00:00+03'),
    ('00000000-0000-4000-8000-000000000001', '2026-11-20 12:00:00+03', 80000, 'delivered', NULL, NULL, '2026-12-16 00:10:00+03');

INSERT INTO public.wallet_topup_requests (id, tenant_id, amount_iqd, outcome, decided_at, created_at) VALUES
    (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 25000, NULL, NULL, '2026-12-16 09:30:00+03'),
    (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 10000, NULL, NULL, '2026-12-16 11:00:00+03'),
    ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 50000, 'approved', '2026-12-15 13:00:00+03', '2026-12-15 12:00:00+03');
-- Money in yesterday, as the Today tab counts it: the approved receipt, cash a
-- super admin added and a card payment (62,000). Not the 40,000 added by
-- mistake and taken back, the demo store's, or this morning's.
INSERT INTO public.wallet_transactions (id, tenant_id, type, amount_iqd, payment_method, reference_id, created_at) VALUES
    (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 'topup', 50000, 'zain_cash', 'topup_request:20000000-0000-4000-8000-000000000001', '2026-12-15 13:00:00+03'),
    (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 'topup', 5000, 'manual', 'admin_topup:cash', '2026-12-15 14:00:00+03'),
    (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 'topup', 7000, 'qi_card', 'qi_payment:card', '2026-12-15 23:59:00+03'),
    ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', 'topup', 40000, 'manual', 'admin_topup:mistake', '2026-12-15 15:00:00+03'),
    (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 'adjustment', -40000, 'manual', 'take_back:20000000-0000-4000-8000-000000000002', '2026-12-15 15:05:00+03'),
    (gen_random_uuid(), '00000000-0000-4000-8000-000000000003', 'topup', 9000, 'manual', 'admin_topup:demo', '2026-12-15 15:00:00+03'),
    (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 'topup', 3000, 'manual', 'admin_topup:today', '2026-12-16 08:00:00+03');

INSERT INTO public.admin_users (user_id, email, admin_role, is_active) VALUES
    ('10000000-0000-4000-8000-000000000001', 'boss@example.com', 'super_admin', true),
    ('10000000-0000-4000-8000-000000000002', 'agent@example.com', 'support_staff', true),
    ('10000000-0000-4000-8000-000000000003', 'old@example.com', 'super_admin', false),
    ('10000000-0000-4000-8000-000000000004', 'nophone@example.com', 'super_admin', true);
INSERT INTO public.admin_push_subscriptions (admin_user_id, endpoint) VALUES
    ('10000000-0000-4000-8000-000000000001', 'https://push.example/boss'),
    ('10000000-0000-4000-8000-000000000002', 'https://push.example/agent'),
    ('10000000-0000-4000-8000-000000000003', 'https://push.example/old');
INSERT INTO public.chat_push_config (id, staff_function_url, edge_secret)
VALUES (1, 'https://example.supabase.co/functions/v1/send-staff-push', 'secret');

-- Everything from here runs with the admin app's rights.
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SET LOCAL ROLE service_role;

-- Page opens -------------------------------------------------------------------
SELECT public.admin_note_page_open('/status', '10000000-0000-4000-8000-000000000001', '2026-12-16 10:00:00+03');
SELECT public.admin_note_page_open('/status', '10000000-0000-4000-8000-000000000001', '2026-12-16 11:00:00+03');
SELECT public.admin_note_page_open('/status', '10000000-0000-4000-8000-000000000002', '2026-12-15 11:00:00+03');

SELECT pg_temp.check('page opens: two opens one day are one row with 2',
    (SELECT opens FROM public.admin_page_opens WHERE page = '/status' AND admin_user_id = '10000000-0000-4000-8000-000000000001') = 2);
SELECT pg_temp.check('page opens: counts per person and the first day',
    (SELECT count(*) = 2 AND bool_and(first_day = '2026-12-15') AND sum(opens) = 3
     FROM public.admin_page_open_counts(14, '2026-12-16 12:00:00+03') WHERE page = '/status'));
SELECT pg_temp.check('page opens: a short window leaves older days out',
    (SELECT sum(opens) FROM public.admin_page_open_counts(1, '2026-12-16 12:00:00+03') WHERE page = '/status') = 2);

-- Signals ----------------------------------------------------------------------
SELECT set_config('tt.signals', public.system_status_signals(current_setting('tt.now')::timestamptz)::text, true);

SELECT pg_temp.check('signals: last order is the newest real one',
    (current_setting('tt.signals')::jsonb #>> '{orders,last_order_at}')::timestamptz = '2026-12-16 11:40:00+03');
SELECT pg_temp.check('signals: two real orders in the last hour, our own shop counted',
    (current_setting('tt.signals')::jsonb #>> '{orders,last_hour}')::int = 2);
SELECT pg_temp.check('signals: three real orders today',
    (current_setting('tt.signals')::jsonb #>> '{orders,today}')::int = 3);
SELECT pg_temp.check('signals: usual hour is 3 orders over 4 weeks',
    (current_setting('tt.signals')::jsonb #>> '{orders,usual_hour}')::numeric = 0.8);
SELECT pg_temp.check('signals: 24 hours, 1 at 9 and 2 at 11',
    jsonb_array_length(current_setting('tt.signals')::jsonb #> '{orders,by_hour}') = 24
    AND (current_setting('tt.signals')::jsonb #>> '{orders,by_hour,9}')::int = 1
    AND (current_setting('tt.signals')::jsonb #>> '{orders,by_hour,11}')::int = 2);
SELECT pg_temp.check('signals: two shops took an order today',
    (current_setting('tt.signals')::jsonb #>> '{orders,shops_today}')::int = 2);
SELECT pg_temp.check('signals: two active Prime links, one refused login',
    (current_setting('tt.signals')::jsonb #>> '{prime,links}')::int = 2
    AND (current_setting('tt.signals')::jsonb #>> '{prime,login_refused}')::int = 1);
SELECT pg_temp.check('signals: one Prime change stuck over an hour',
    (current_setting('tt.signals')::jsonb #>> '{prime,stuck_changes}')::int = 1);
SELECT pg_temp.check('signals: phone alerts of the last hour',
    (current_setting('tt.signals')::jsonb #>> '{phone_alerts,sent_hour}')::int = 1
    AND (current_setting('tt.signals')::jsonb #>> '{phone_alerts,failed_hour}')::int = 1);
SELECT pg_temp.check('signals: two receipts waiting since 9:30',
    (current_setting('tt.signals')::jsonb #>> '{receipts,waiting}')::int = 2
    AND (current_setting('tt.signals')::jsonb #>> '{receipts,oldest_at}')::timestamptz = '2026-12-16 09:30:00+03');
SELECT pg_temp.check('signals: the demo store slug',
    current_setting('tt.signals')::jsonb ->> 'demo_store_slug' = 'demo-shop');
SELECT pg_temp.check('signals: WhatsApp is off on purpose',
    current_setting('tt.signals')::jsonb -> 'parts_off' = '["whatsapp"]'::jsonb);

-- Record and alerts ------------------------------------------------------------
SELECT public.system_record_checks(
    '[{"part":"orders","state":"ok","fact":"last order 20 min ago"},
      {"part":"prime","state":"down","fact":"Prime refuses our login"},
      {"part":"whatsapp","state":"down","fact":"Interakt refuses"}]'::jsonb,
    '2026-12-16 11:00:00+03');

SELECT pg_temp.check('alerts: one push for the red part, none for the part off on purpose',
    (SELECT count(*) FROM public.test_net_sent()) = 1
    AND (SELECT body ->> 'kind' FROM public.test_net_sent()) = 'status'
    AND (SELECT body ->> 'title' FROM public.test_net_sent()) = 'Prime courier link is not working'
    AND (SELECT body ->> 'tag' FROM public.test_net_sent()) = 'status-prime');
SELECT pg_temp.check('alerts: only active super admins with a device',
    (SELECT body -> 'recipients' FROM public.test_net_sent()) = '["10000000-0000-4000-8000-000000000001"]'::jsonb);
SELECT pg_temp.check('record: a part off on purpose is kept as off',
    (SELECT state FROM public.system_checks WHERE part = 'whatsapp') = 'off');

SELECT public.system_record_checks('[{"part":"prime","state":"down","fact":"Prime refuses our login"}]'::jsonb, '2026-12-16 11:05:00+03');
SELECT public.system_record_checks('[{"part":"prime","state":"down","fact":"Prime refuses our login"}]'::jsonb, '2026-12-16 11:30:00+03');
SELECT pg_temp.check('alerts: still red within the hour sends nothing more', (SELECT count(*) FROM public.test_net_sent()) = 1);

SELECT public.system_record_checks('[{"part":"prime","state":"down","fact":"Prime refuses our login"}]'::jsonb, '2026-12-16 12:01:00+03');
SELECT pg_temp.check('alerts: still red after an hour sends once more', (SELECT count(*) FROM public.test_net_sent()) = 2);

SELECT public.system_record_checks('[{"part":"prime","state":"ok","fact":"last read 12:04"}]'::jsonb, '2026-12-16 12:05:00+03');
SELECT pg_temp.check('alerts: back from red sends one "working again"',
    (SELECT count(*) FROM public.test_net_sent()) = 3
    AND EXISTS (SELECT 1 FROM public.test_net_sent() WHERE body ->> 'title' = 'Prime courier link is working again'));
SELECT public.system_record_checks('[{"part":"prime","state":"ok","fact":"last read 12:09"}]'::jsonb, '2026-12-16 12:10:00+03');
SELECT pg_temp.check('alerts: fine again sends nothing', (SELECT count(*) FROM public.test_net_sent()) = 3);

SELECT public.system_record_checks('[{"part":"orders","state":"down","fact":"no order for 50 min","detail":{"code":"orders_stopped","minutes":50,"lastHour":0,"usualHour":4}}]'::jsonb, '2026-12-16 12:10:00+03');
SELECT pg_temp.check('alerts: a second part has its own hour', (SELECT count(*) FROM public.test_net_sent()) = 4);
SELECT pg_temp.check('alerts: a test alert from the status page reaches the super admins',
    public.system_status_push('Test alert', 'Status alerts reach this phone.', 'status-test')
    AND EXISTS (SELECT 1 FROM public.test_net_sent() WHERE body ->> 'tag' = 'status-test'
                AND body -> 'recipients' = '["10000000-0000-4000-8000-000000000001"]'::jsonb));

-- Board ------------------------------------------------------------------------
SELECT set_config('tt.board', public.system_status_board('2026-12-16 12:12:00+03')::text, true);

SELECT pg_temp.check('board: 96 slots per part',
    (SELECT bool_and(jsonb_array_length(p -> 'slots') = 96) FROM jsonb_array_elements(current_setting('tt.board')::jsonb -> 'parts') p));
SELECT pg_temp.check('board: the newest slot of orders is red',
    (SELECT p -> 'slots' ->> 95 FROM jsonb_array_elements(current_setting('tt.board')::jsonb -> 'parts') p WHERE p ->> 'part' = 'orders') = 'down');
SELECT pg_temp.check('board: an old slot is not checked',
    (SELECT p -> 'slots' -> 0 FROM jsonb_array_elements(current_setting('tt.board')::jsonb -> 'parts') p WHERE p ->> 'part' = 'orders') = 'null'::jsonb);
SELECT pg_temp.check('board: the Prime stop is one closed incident, orders one open',
    (SELECT count(*) FROM jsonb_array_elements(current_setting('tt.board')::jsonb -> 'incidents') i
     WHERE i ->> 'part' = 'prime' AND (i ->> 'started_at')::timestamptz = '2026-12-16 11:00:00+03'
       AND (i ->> 'ended_at')::timestamptz = '2026-12-16 12:05:00+03') = 1
    AND (SELECT count(*) FROM jsonb_array_elements(current_setting('tt.board')::jsonb -> 'incidents') i
         WHERE i ->> 'part' = 'orders' AND i -> 'ended_at' = 'null'::jsonb) = 1);
SELECT pg_temp.check('board: a red stretch carries what its first check found, for the Arabic page',
    (SELECT i -> 'detail' ->> 'minutes' FROM jsonb_array_elements(current_setting('tt.board')::jsonb -> 'incidents') i WHERE i ->> 'part' = 'orders') = '50');
SELECT pg_temp.check('board: Prime up 2 of 6 checks this month',
    (SELECT (p ->> 'month_up_pct')::numeric FROM jsonb_array_elements(current_setting('tt.board')::jsonb -> 'parts') p WHERE p ->> 'part' = 'prime') = 33.3);
SELECT pg_temp.check('board: WhatsApp listed as off',
    (current_setting('tt.board')::jsonb -> 'off' -> 0 ->> 'part') = 'whatsapp');

-- Switching a part off ----------------------------------------------------------
DO $$
BEGIN
    BEGIN
        PERFORM public.system_set_part_off('store', true, '10000000-0000-4000-8000-000000000002', 'try');
        PERFORM pg_temp.check('switch: support staff were let through', false);
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END $$;
SELECT public.system_set_part_off('store', true, '10000000-0000-4000-8000-000000000001', 'moving host');
SELECT pg_temp.check('switch: a super admin turns a part off, logged',
    EXISTS (SELECT 1 FROM public.system_parts_off WHERE part = 'store' AND note = 'moving host')
    AND EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'status_part_off' AND details ->> 'part' = 'store'));
SELECT public.system_set_part_off('store', false, '10000000-0000-4000-8000-000000000001', '');
SELECT pg_temp.check('switch: and back on, logged',
    NOT EXISTS (SELECT 1 FROM public.system_parts_off WHERE part = 'store')
    AND EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'status_part_on'));

-- Morning brief -----------------------------------------------------------------
-- The demo store's own receipt waits on nobody.
INSERT INTO public.wallet_topup_requests (tenant_id, amount_iqd, created_at)
VALUES ('00000000-0000-4000-8000-000000000003', 10000, '2026-12-16 11:00:00+03');
SELECT set_config('tt.brief', COALESCE(public.system_morning_brief('2026-12-16 09:00:00+03'), ''), true);
SELECT pg_temp.check('brief: yesterday''s numbers',
    current_setting('tt.brief') LIKE 'Yesterday: 1 new shop, 2 orders, 40,000 IQD sales, 62,000 IQD added to wallets.%');
SELECT pg_temp.check('brief: today''s trials and receipts',
    current_setting('tt.brief') LIKE '%Today: 1 trial ends, 2 receipts waiting.%');
SELECT pg_temp.check('brief: names the part that is down',
    current_setting('tt.brief') LIKE '%Not working: Orders coming in.');
SELECT pg_temp.check('brief: sent as a push',
    EXISTS (SELECT 1 FROM public.test_net_sent() WHERE body ->> 'tag' = 'morning-brief' AND body ->> 'title' = 'Good morning'));
SELECT pg_temp.check('brief: once a day', public.system_morning_brief('2026-12-16 09:30:00+03') IS NULL);

-- A stop in orders: the busy hour passes, a day passes, then an order comes.
SELECT public.system_record_checks('[{"part":"orders","state":"down","fact":"no order","detail":{"code":"orders_stopped","minutes":95}}]'::jsonb, '2026-12-18 14:00:00+03');
SELECT public.system_record_checks('[{"part":"orders","state":"ok","fact":"last order 3 h ago","detail":{"code":"orders_ok","minutes":155}}]'::jsonb, '2026-12-18 15:00:00+03');
SELECT public.system_record_checks('[{"part":"orders","state":"warn","fact":"no order since Fri 18 Dec","detail":{"code":"orders_quiet","minutes":1535}}]'::jsonb, '2026-12-19 14:00:00+03');
SELECT pg_temp.check('orders stop: no "working again" while no order came',
    NOT EXISTS (SELECT 1 FROM public.system_alerts WHERE part = 'orders' AND kind = 'back'));
SELECT pg_temp.check('orders stop: the brief names it instead of "All parts running"',
    public.system_morning_brief('2026-12-19 14:05:00+03') LIKE '%No order since Fri 18 Dec.');
SELECT pg_temp.check('orders stop: an order after a quiet hour sends one "working again"',
    public.system_record_checks('[{"part":"orders","state":"ok","fact":"last order 2 min ago","detail":{"code":"orders_ok","minutes":2}}]'::jsonb, '2026-12-19 16:00:00+03')
        = '[{"part":"orders","kind":"back"}]'::jsonb);
SELECT pg_temp.check('orders stop: and only one',
    public.system_record_checks('[{"part":"orders","state":"ok","fact":"last order 7 min ago","detail":{"code":"orders_ok","minutes":7}}]'::jsonb, '2026-12-19 16:05:00+03')
        = '[]'::jsonb);

SELECT pg_temp.check('brief: the checks stopped, so nothing is called running',
    public.system_morning_brief('2026-12-21 09:00:00+03') LIKE '%The checks have stopped since 19 Dec 16:05.');

-- Order rehearsal ---------------------------------------------------------------
SELECT set_config('tt.orders', (SELECT count(*) FROM public.orders)::text, true);
SELECT pg_temp.check('rehearsal: nothing to sell, no answer', public.system_rehearse_order() IS NULL);
INSERT INTO public.products (tenant_id, name, price, is_visible) VALUES
    ('00000000-0000-4000-8000-000000000003', 'Hidden', 666, false),
    ('00000000-0000-4000-8000-000000000001', 'Another shop''s', 666, true);
SELECT pg_temp.check('rehearsal: not with a hidden product, nor another shop''s', public.system_rehearse_order() IS NULL);
INSERT INTO public.products (tenant_id, name, price) VALUES ('00000000-0000-4000-8000-000000000003', 'Perfume', 25000);
SELECT pg_temp.check('rehearsal: an order goes through', public.system_rehearse_order() = '{"ok": true}'::jsonb);
UPDATE public.products SET price = 666 WHERE name = 'Perfume';
SELECT pg_temp.check('rehearsal: says what refused it', public.system_rehearse_order() = '{"ok": false, "error": "P0001 boom"}'::jsonb);
UPDATE public.products SET price = 777 WHERE name = 'Perfume';
SELECT pg_temp.check('rehearsal: an answer with no order is a refusal', (public.system_rehearse_order() ->> 'ok')::boolean IS FALSE);
SELECT pg_temp.check('rehearsal: no order is left', (SELECT count(*) FROM public.orders)::text = current_setting('tt.orders'));

RESET ROLE;

SELECT pg_temp.check('brief: scheduled at 06:00 UTC',
    (SELECT schedule FROM cron.job WHERE jobname = 'system-morning-brief') = '0 6 * * *');

DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS result;

ROLLBACK;
