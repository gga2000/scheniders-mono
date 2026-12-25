-- Behaviour test for the three days a ready shop with no order yet gets by
-- itself (20261225073618_first_order_days.sql), run against the newest
-- definitions (run.sh). Every check raises on a wrong result.
--
-- Rules under test:
--   a shop on trial whose store is open with a product on sale and no real
--   order gets the days when its trial ends today or tomorrow (Baghdad): not
--   two days before, never after it ended, never twice;
--   a test, practice or unfinished order is no order; a real one is;
--   no store, no product on sale, a paid, demo, prospect, house or suspended
--   shop: nothing;
--   the trial and its subscription move together, the staff log and the
--   ledger carry it as a gift of trial days, and the owner's bell says it;
--   only between 10 AM and 9 PM in Baghdad;
--   nobody but the database's own job can run it, and no browser reaches its table.

BEGIN;

INSERT INTO auth.users (id) SELECT ('50000000-0000-4000-9000-00000000000' || n)::uuid FROM generate_series(1, 2) n;

-- Read at noon in Baghdad on 30 December.
CREATE TEMP TABLE clock AS SELECT '2026-12-30 12:00+03'::timestamptz AS noon;

INSERT INTO public.tenants (id, business_name, plan, status, trial_ends_at, store_config_v2, is_demo, is_prospect, restrictions)
SELECT ('50000000-0000-4000-8000-0000000000' || k)::uuid, name, plan::public.plan_tier, status::public.tenant_status,
       ends::timestamptz, store::jsonb, demo, prospect, restrictions::jsonb
  FROM (VALUES
    ('01', 'ready, ends tomorrow night',  'growth',   'trial',  '2026-12-31 23:30+03', '{"schema_version": 2}', false, false, '{}'),
    ('02', 'ready, ends tonight',         'starter',  'trial',  '2026-12-30 20:00+03', '{"schema_version": 2}', false, false, '{}'),
    ('03', 'ends in two days',            'growth',   'trial',  '2027-01-01 00:30+03', '{"schema_version": 2}', false, false, '{}'),
    ('04', 'ended this morning',          'growth',   'trial',  '2026-12-30 09:00+03', '{"schema_version": 2}', false, false, '{}'),
    ('05', 'has an order',                'growth',   'trial',  '2026-12-31 12:00+03', '{"schema_version": 2}', false, false, '{}'),
    ('06', 'only a practice order',       'growth',   'trial',  '2026-12-31 12:00+03', '{"schema_version": 2}', false, false, '{}'),
    ('07', 'store not open',              'growth',   'trial',  '2026-12-31 12:00+03', NULL,                    false, false, '{}'),
    ('08', 'nothing on sale',             'growth',   'trial',  '2026-12-31 12:00+03', '{"schema_version": 2}', false, false, '{}'),
    ('09', 'pays already',                'growth',   'active', '2026-12-31 12:00+03', '{"schema_version": 2}', false, false, '{}'),
    ('10', 'the demo store',              'growth',   'trial',  '2026-12-31 12:00+03', '{"schema_version": 2}', true,  false, '{}'),
    ('11', 'a prospect''s store',         'growth',   'trial',  '2026-12-31 12:00+03', '{"schema_version": 2}', false, true,  '{}'),
    ('12', 'the house',                   'internal', 'trial',  '2026-12-31 12:00+03', '{"schema_version": 2}', false, false, '{}')
  ) v(k, name, plan, status, ends, store, demo, prospect, restrictions);

INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end)
SELECT id, plan, CASE WHEN status = 'active' THEN 'active' ELSE 'trialing' END::public.subscription_status, trial_ends_at - interval '7 days', trial_ends_at
  FROM public.tenants;
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES ('50000000-0000-4000-8000-000000000001', 1500);

INSERT INTO public.products (tenant_id) SELECT id FROM public.tenants WHERE business_name <> 'nothing on sale';
INSERT INTO public.products (tenant_id, status, is_visible, is_archived, is_supply) VALUES
    ('50000000-0000-4000-8000-000000000008', 'draft',  true,  false, false),
    ('50000000-0000-4000-8000-000000000008', 'active', false, false, false),
    ('50000000-0000-4000-8000-000000000008', 'active', true,  true,  false),
    ('50000000-0000-4000-8000-000000000008', 'active', true,  false, true);

INSERT INTO public.orders (tenant_id, status, is_test, guide_practice) VALUES
    ('50000000-0000-4000-8000-000000000005', 'new', false, false),
    ('50000000-0000-4000-8000-000000000006', 'new', false, true),
    ('50000000-0000-4000-8000-000000000006', 'new', true, false),
    ('50000000-0000-4000-8000-000000000006', 'pending_checkout', false, false);

INSERT INTO public.tenant_members (tenant_id, user_id, role, joined_at) VALUES
    ('50000000-0000-4000-8000-000000000001', '50000000-0000-4000-9000-000000000001', 'admin', now() - interval '6 days'),
    ('50000000-0000-4000-8000-000000000001', '50000000-0000-4000-9000-000000000002', 'staff', now() - interval '7 days');

CREATE TEMP TABLE before AS SELECT id, trial_ends_at FROM public.tenants;

DO $t$
DECLARE
    noon timestamptz := (SELECT c.noon FROM clock c);
    moved text[];
    log record;
    gift record;
    bell record;
BEGIN
    -- Quiet hours: nothing at 9:59 AM and at 9 PM.
    IF public.give_first_order_days(noon - interval '2 hours 1 minute') <> '{"given": 0, "skipped": "quiet_hours"}'
       OR public.give_first_order_days(noon + interval '9 hours') <> '{"given": 0, "skipped": "quiet_hours"}' THEN
        RAISE EXCEPTION 'quiet hours';
    END IF;

    IF public.give_first_order_days(noon) <> '{"given": 3}' THEN
        RAISE EXCEPTION 'who got the days: %', (SELECT array_agg(tenant_id) FROM public.trial_first_order_days);
    END IF;
    SELECT array_agg(t.business_name ORDER BY t.id) INTO moved
      FROM public.tenants t JOIN before b USING (id) WHERE t.trial_ends_at IS DISTINCT FROM b.trial_ends_at;
    IF moved <> ARRAY['ready, ends tomorrow night', 'ready, ends tonight', 'only a practice order'] THEN
        RAISE EXCEPTION 'whose trial moved: %', moved;
    END IF;

    -- Three days from the old end, the subscription with it.
    IF EXISTS (SELECT 1 FROM public.trial_first_order_days g
                 JOIN before b ON b.id = g.tenant_id
                 JOIN public.tenants t ON t.id = g.tenant_id
                 JOIN public.subscriptions s ON s.tenant_id = g.tenant_id
                WHERE t.trial_ends_at <> b.trial_ends_at + interval '3 days'
                   OR s.current_period_end <> t.trial_ends_at OR s.status <> 'trialing'
                   OR g.days <> 3 OR g.previous_end <> b.trial_ends_at OR g.new_end <> t.trial_ends_at) THEN
        RAISE EXCEPTION 'the new end';
    END IF;

    -- A gift like any other: a line in the staff log and a row in the ledger that names it.
    SELECT * INTO log FROM public.admin_activity_logs WHERE tenant_id = '50000000-0000-4000-8000-000000000001';
    IF log.action <> 'extend_trial' OR log.admin_label <> 'system' OR log.admin_user_id IS NOT NULL
       OR NOT log.details @> '{"days": 3, "source": "first_order_days", "subscriptions_moved": 1}' THEN
        RAISE EXCEPTION 'staff log: %', log;
    END IF;
    SELECT * INTO gift FROM public.wallet_transactions WHERE tenant_id = '50000000-0000-4000-8000-000000000001';
    IF gift.type <> 'gift' OR gift.gift_kind <> 'trial_days' OR gift.gift_days <> 3 OR gift.amount_iqd <> 0
       OR gift.balance_after_iqd <> 1500 OR gift.gift_worth_iqd <> 2500 OR gift.reference_id <> 'gift:' || log.id THEN
        RAISE EXCEPTION 'ledger: %', gift;
    END IF;

    -- The owner hears of it, not the staff; a shop with nobody to tell still gets the days.
    SELECT count(*) AS n, min(recipient_id::text) AS who, min(type) AS type, min(payload::text) AS payload INTO bell FROM public.notifications;
    IF bell.n <> 1 OR bell.who <> '50000000-0000-4000-9000-000000000001' OR bell.type <> 'billing.trial_reminder'
       OR NOT bell.payload::jsonb @> '{"reminder": "first_order_days", "days": 3}' THEN
        RAISE EXCEPTION 'the bell: %', bell;
    END IF;

    -- Once: neither an hour later nor when the longer trial ends.
    IF public.give_first_order_days(noon + interval '1 hour') <> '{"given": 0}'
       OR (SELECT count(*) FROM public.trial_first_order_days) <> 3 THEN
        RAISE EXCEPTION 'given twice';
    END IF;
    IF public.give_first_order_days(noon + interval '3 days') <> '{"given": 0}' THEN
        RAISE EXCEPTION 'given again at the new end';
    END IF;
END;
$t$;

DO $g$
DECLARE
    r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        IF has_function_privilege(r, 'public.give_first_order_days(timestamptz, integer)', 'EXECUTE') THEN
            RAISE EXCEPTION '% can give the days', r;
        END IF;
    END LOOP;
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF has_table_privilege(r, 'public.trial_first_order_days', 'SELECT, INSERT, UPDATE, DELETE') THEN
            RAISE EXCEPTION '% can reach the table', r;
        END IF;
    END LOOP;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.trial_first_order_days'::regclass) THEN
        RAISE EXCEPTION 'row security is off';
    END IF;
    IF (SELECT schedule FROM cron.job WHERE jobname = 'first-order-days') <> '46 * * * *' THEN
        RAISE EXCEPTION 'the hourly job';
    END IF;
END;
$g$;

COMMIT;
