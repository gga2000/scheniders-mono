-- What the day a shop stops is worked out from (admin_shop_stop_facts,
-- 20261224201054), checked as the service role that calls it:
--   * the pace is the shop window's own number, shop by shop;
--   * the charge is the renewal's: waiting plan, add-ons, the price of the day;
--   * who is billed, locked, paused or not renewed;
--   * nobody but the service role may run it.
-- Runs in CI through run.sh. DO NOT RUN AGAINST PRODUCTION.
BEGIN;
SELECT set_config('tt.failures', '', true);
CREATE FUNCTION pg_temp.check(_name text, _ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF _ok IS NOT TRUE THEN PERFORM set_config('tt.failures', current_setting('tt.failures') || _name || '; ', true); END IF;
END $$;
CREATE FUNCTION pg_temp.shop(_n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('a0000000-0000-4000-8000-' || lpad(_n::text, 12, '0'))::uuid $$;

INSERT INTO public.plan_limits VALUES ('starter', 9000, NULL, NULL, NULL), ('growth', 25000, 5000, 15000, NULL), ('professional', 89000, 5000, 15000, NULL), ('internal', 0, NULL, NULL, NULL);
-- Growth goes up to 30,000 in ten days.
INSERT INTO public.plan_price_history (plan, base_price_iqd, valid_from) VALUES
    ('growth', 25000, now() - interval '1 year'), ('growth', 30000, now() + interval '10 days');

INSERT INTO public.tenants (id, business_name, status, plan, trial_ends_at, is_demo, restrictions)
SELECT pg_temp.shop(n), 'shop ' || n, st::public.tenant_status, pl::public.plan_tier, te, dm, rs::jsonb
  FROM (VALUES
    (1, 'active', 'growth', NULL::timestamptz, false, '{}'),                            -- fees on 5 days, add-ons
    (2, 'active', 'growth', NULL, false, '{}'),                                         -- first fee yesterday
    (3, 'trial', 'starter', now() + interval '12 days', false, '{}'),                   -- trial, ends after the price change
    (4, 'trial', 'growth', now() - interval '1 hour', false, '{}'),                     -- trial over
    (5, 'active', 'growth', NULL, false, '{}'),                                         -- month not paid
    (6, 'limited', 'growth', NULL, false, '{"status_before": "active"}'),               -- paused
    (7, 'active', 'internal', NULL, false, '{}'),
    (8, 'active', 'growth', NULL, true, '{}'),                                          -- demo
    (9, 'active', 'growth', NULL, false, '{}'),
    (10, 'limited', 'growth', now() + interval '12 days', false, '{"status_before": "trial"}'),   -- paused on trial
    (11, 'limited', 'growth', now() - interval '1 hour', false, '{"status_before": "trial"}'),
    (12, 'limited', 'growth', NULL, false, jsonb_build_object('status_before', 'active', 'paused_until', now() + interval '11 days')::text)) v(n, st, pl, te, dm, rs);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, pending_plan, auto_renew)
SELECT pg_temp.shop(n), pl::public.plan_tier, st::public.subscription_status, now() - interval '20 days', now() + ends, pend::public.plan_tier, ar
  FROM (VALUES
    (1, 'growth', 'active', interval '5 days', NULL, true),
    (2, 'growth', 'active', interval '12 days', NULL, true),
    (3, 'starter', 'trialing', interval '12 days', 'growth', true),
    (5, 'growth', 'past_due', interval '-1 day', NULL, true),
    (6, 'growth', 'active', interval '5 days', NULL, true),
    (9, 'growth', 'active', interval '5 days', NULL, false),
    (12, 'growth', 'active', interval '5 days', NULL, true)) v(n, pl, st, ends, pend, ar);
INSERT INTO public.tenant_addons VALUES (pg_temp.shop(1), 'extra_member', 2), (pg_temp.shop(1), 'pos_branch', 1);
INSERT INTO public.wallet (tenant_id, balance_iqd) SELECT pg_temp.shop(n), b FROM (VALUES (1, 40000), (2, -500), (3, 1000), (9, 90000)) v(n, b);

-- Shop 1: fees since long ago, 7,000 in the last 14 days (one given back); a plan charge and a one-time message do not count.
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_at) VALUES
    (pg_temp.shop(1), 'charge', -9000, 0, 'delivered:old', now() - interval '40 days'),
    (pg_temp.shop(1), 'charge', -5000, 0, 'delivered:a', now() - interval '6 days'),
    (pg_temp.shop(1), 'charge', -2500, 0, 'whatsapp:b', now() - interval '2 days'),
    (pg_temp.shop(1), 'refund', 500, 0, 'delivered:a:back', now() - interval '1 day'),
    (pg_temp.shop(1), 'charge', -25000, 0, 'subscription:x:y', now() - interval '3 days'),
    (pg_temp.shop(2), 'charge', -400, 0, 'delivered:c', now() - interval '1 day'),
    -- Shop 9: fees a month ago, none since.
    (pg_temp.shop(9), 'charge', -400, 0, 'delivered:d', now() - interval '30 days');

SET LOCAL ROLE service_role;
CREATE TEMP TABLE got AS SELECT * FROM public.admin_shop_stop_facts(ARRAY(SELECT pg_temp.shop(n) FROM generate_series(1, 12) n));
CREATE FUNCTION pg_temp.g(_n integer) RETURNS got LANGUAGE sql AS $$ SELECT g FROM got g WHERE g.tenant_id = pg_temp.shop(_n) $$;

SELECT pg_temp.check('twelve shops asked, twelve rows', (SELECT count(*) = 12 FROM got));
SELECT pg_temp.check('only the shops asked', (SELECT count(*) = 1 FROM public.admin_shop_stop_facts(ARRAY[pg_temp.shop(1)])));
SELECT pg_temp.check('shop 1: 500 a day, not ' || coalesce((pg_temp.g(1)).daily_fees_iqd::text, 'null'), (pg_temp.g(1)).daily_fees_iqd = 500);
SELECT pg_temp.check('shop 2: too early to know a pace', (pg_temp.g(2)).daily_fees_iqd IS NULL);
SELECT pg_temp.check('shop 9: had fees, none in 14 days, is 0', (pg_temp.g(9)).daily_fees_iqd = 0);
-- The window's number and this one are one number.
SELECT pg_temp.check('pace is the window''s, shop ' || n,
        CASE WHEN f ->> 'state' = 'too_early' OR f ->> 'state' = 'no_wallet' THEN (pg_temp.g(n)).daily_fees_iqd IS NULL
             ELSE (pg_temp.g(n)).daily_fees_iqd = coalesce((f ->> 'daily_iqd')::numeric, 0) END)
  FROM (SELECT n, public.admin_shop_window_facts(pg_temp.shop(n)) -> 'wallet' AS f FROM generate_series(1, 12) n) x;
SELECT pg_temp.check('shop 1: plan and add-ons', (pg_temp.g(1)).charge_iqd = 25000 + 2 * 5000 + 15000);
SELECT pg_temp.check('shop 2: the price of its renewal day', (pg_temp.g(2)).charge_iqd = 30000);
SELECT pg_temp.check('shop 3: the waiting plan, at the price of the trial''s end', (pg_temp.g(3)).charge_iqd = 30000);
SELECT pg_temp.check('shop 2: a wallet below zero stays below zero', (pg_temp.g(2)).wallet_iqd = -500);
SELECT pg_temp.check('shop 5: no wallet is 0', (pg_temp.g(5)).wallet_iqd = 0);
SELECT pg_temp.check('locked: the trial that ended, paused or not, and the month not paid', (SELECT array_agg(right(tenant_id::text, 2) ORDER BY tenant_id) FROM got WHERE locked) = ARRAY['04', '05', '11']);
SELECT pg_temp.check('not billed: our own shop and the demo', (SELECT array_agg(right(tenant_id::text, 1) ORDER BY tenant_id) FROM got WHERE NOT billed) = ARRAY['7', '8']);
SELECT pg_temp.check('paused shops, and no other', (SELECT array_agg(right(tenant_id::text, 2) ORDER BY tenant_id) FROM got WHERE paused) = ARRAY['06', '10', '11', '12']);
SELECT pg_temp.check('shop 6: paying under its pause, with no end to it', (pg_temp.g(6)).status = 'active' AND (pg_temp.g(6)).paused_until IS NULL);
SELECT pg_temp.check('shop 12: paused past its month''s end, charged the price of the day the pause lifts', (pg_temp.g(12)).paused_until = now() + interval '11 days' AND (pg_temp.g(12)).charge_iqd = 30000);
SELECT pg_temp.check('shop 10: a trial under its pause, not locked yet, at the price of its end', (pg_temp.g(10)).status = 'trial' AND NOT (pg_temp.g(10)).locked AND (pg_temp.g(10)).charge_iqd = 30000);
SELECT pg_temp.check('shop 9: renewal off', (pg_temp.g(9)).auto_renew IS FALSE);
RESET ROLE;

SELECT pg_temp.check('signed-in people may not run it', NOT has_function_privilege('authenticated', 'public.admin_shop_stop_facts(uuid[], timestamptz)', 'EXECUTE'));
SELECT pg_temp.check('visitors may not run it', NOT has_function_privilege('anon', 'public.admin_shop_stop_facts(uuid[], timestamptz)', 'EXECUTE'));

DO $$ BEGIN
    IF current_setting('tt.failures') <> '' THEN RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures'); END IF;
END $$;
SELECT 'ALL ASSERTIONS PASSED' AS result;
ROLLBACK;
