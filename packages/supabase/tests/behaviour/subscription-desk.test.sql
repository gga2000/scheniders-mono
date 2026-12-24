-- =============================================================================
-- admin_subscription_states and admin_subscription_desk: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (migration admin_subscription_desk)
--   Access:
--     * anon and authenticated can run neither; the service role can.
--     * the service role reads the desk although it may not read auth.users.
--   One state per shop, the first rule that fits:
--     * cancelled = left, on hold = on_hold, our own shop = internal (even
--       with a trial date long gone);
--     * a trial that ended unpaid = trial_unpaid; a paying shop whose month is
--       unpaid = unpaid_locked (the real tenant_billing_lock decides);
--     * a trial ending within 3 Baghdad days = trial_ending, later = trial;
--       a paused trial is still a trial;
--     * renewal switched off = renewal_off, even with a paid month;
--     * renews within 7 days with a wallet under the plan price = renew_short;
--       with exactly the plan price it is not; in 8 days it is not; the price
--       is the waiting plan's when a plan change waits;
--     * a month paid in the ledger (paid_plan_months) = paying;
--     * active with no paid month = free;
--     * the demo store and a prospect store are in no row and no count.
--   The desk read:
--     * counts add up to all; the bar counts paying shops and their plan
--       prices from paid months only, the shops renewing in 7 days and how
--       many of them are short, the locked shops and the trials;
--     * the page is most urgent first (locked, then trial unpaid, then short
--       renewals ...), a state filter keeps only that state, and search finds
--       a shop by name, phone and shop number while the bar stays whole;
--     * a shop carries its named staff member and its latest call.
--   What the waiting ideas wait for (admin_build_gates): paying shops, shops,
--   couriers and the first payment, without ours and the demo.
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
        'public.admin_subscription_states(timestamptz)',
        'public.admin_subscription_desk(text, text, text, integer, integer, timestamptz)',
        'public.admin_shop_last_seen(uuid)'
    ] LOOP
        PERFORM pg_temp.check('access: anon can run ' || _fn, NOT has_function_privilege('anon', _fn, 'EXECUTE'));
        PERFORM pg_temp.check('access: authenticated can run ' || _fn, NOT has_function_privilege('authenticated', _fn, 'EXECUTE'));
        PERFORM pg_temp.check('access: service role cannot run ' || _fn, has_function_privilege('service_role', _fn, 'EXECUTE'));
    END LOOP;
END $$;

-- The shops. sub: NULL = no subscription row. ends: days from now the month ends.
-- paid: days ago the month was charged (NULL = never paid).
CREATE TEMP TABLE tt_shops (
    name text PRIMARY KEY,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    status public.tenant_status NOT NULL,
    plan public.plan_tier NOT NULL DEFAULT 'growth',
    trial_ends_at timestamptz,
    restrictions jsonb NOT NULL DEFAULT '{}',
    is_demo boolean NOT NULL DEFAULT false,
    is_prospect boolean NOT NULL DEFAULT false,
    sub public.subscription_status,
    ends integer,
    renew boolean NOT NULL DEFAULT true,
    pending public.plan_tier,
    paid integer,
    balance numeric NOT NULL DEFAULT 0,
    want text                -- NULL: the shop is in no row
) ON COMMIT DROP;

INSERT INTO tt_shops (name, status, plan, trial_ends_at, restrictions, is_demo, is_prospect, sub, ends, renew, pending, paid, balance, want) VALUES
    ('left',                     'cancelled', 'growth',   NULL, '{}', false, false, 'cancelled', -5, true, NULL, 40, 90000, 'left'),
    ('on hold',                  'suspended', 'growth',   NULL, '{}', false, false, 'active', 20, true, NULL, 10, 90000, 'on_hold'),
    ('ours, old trial date',     'trial',     'internal', now() - interval '30 days', '{}', false, false, NULL, NULL, true, NULL, NULL, 0, 'internal'),
    ('month unpaid',             'active',    'growth',   NULL, '{}', false, false, 'past_due', -3, true, NULL, 33, 90000, 'unpaid_locked'),
    ('trial over',               'trial',     'growth',   now() - interval '2 days', '{}', false, false, NULL, NULL, true, NULL, NULL, 90000, 'trial_unpaid'),
    ('trial ends tomorrow',      'trial',     'growth',   now() + interval '1 day', '{}', false, false, NULL, NULL, true, NULL, NULL, 0, 'trial_ending'),
    ('trial ends in 6 days',     'trial',     'growth',   now() + interval '6 days', '{}', false, false, NULL, NULL, true, NULL, NULL, 0, 'trial'),
    ('paused trial, 6 days',     'limited',   'growth',   now() + interval '6 days', '{"status_before":"trial"}', false, false, NULL, NULL, true, NULL, NULL, 0, 'trial'),
    ('renewal off, paid',        'active',    'growth',   NULL, '{}', false, false, 'active', 3, false, NULL, 27, 0, 'renewal_off'),
    ('renews in 3, short',       'active',    'growth',   NULL, '{}', false, false, 'active', 3, true, NULL, 27, 24999, 'renew_short'),
    ('renews in 3, exact',       'active',    'growth',   NULL, '{}', false, false, 'active', 3, true, NULL, 27, 25000, 'paying'),
    ('renews in 8, empty',       'active',    'growth',   NULL, '{}', false, false, 'active', 8, true, NULL, 22, 0, 'paying'),
    ('renews in 3, moving up',   'active',    'growth',   NULL, '{}', false, false, 'active', 3, true, 'professional', 27, 30000, 'renew_short'),
    ('paying, full',             'active',    'starter',  NULL, '{}', false, false, 'active', 20, true, NULL, 10, 90000, 'paying'),
    ('active, never paid',       'active',    'growth',   NULL, '{}', false, false, 'active', 20, true, NULL, NULL, 90000, 'free'),
    ('demo store',               'active',    'growth',   NULL, '{}', true,  false, 'active', 20, true, NULL, 10, 90000, NULL),
    ('prospect store',           'trial',     'growth',   now() + interval '1 day', '{}', false, true, NULL, NULL, true, NULL, NULL, 0, NULL);

INSERT INTO public.tenants (id, business_name, slug, status, plan, trial_ends_at, restrictions, is_demo, is_prospect, contact_phone)
SELECT id, name, replace(name, ' ', '-'), status, plan, trial_ends_at, restrictions, is_demo, is_prospect,
       CASE WHEN name = 'paying, full' THEN '0770 123 4567' END
  FROM tt_shops;

INSERT INTO public.wallet (tenant_id, balance_iqd) SELECT id, balance FROM tt_shops;

INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, auto_renew, pending_plan)
SELECT id, plan, sub, now() + make_interval(days => ends - 30), now() + make_interval(days => ends), renew, pending
  FROM tt_shops WHERE sub IS NOT NULL;

-- A paid month: the charge the renewal writes, named by the period it bought.
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_at)
SELECT id, 'charge', -25000, balance, 'subscription:' || gen_random_uuid() || ':' || to_char(now() - make_interval(days => paid + 40), 'YYYYMMDD"T"HH24MISS'),
       now() - make_interval(days => paid)
  FROM tt_shops WHERE paid IS NOT NULL;

INSERT INTO public.support_shop_owners (tenant_id, admin_id)
SELECT id, '00000000-0000-0000-0000-00000000000a' FROM tt_shops WHERE name = 'month unpaid';
INSERT INTO public.support_calls (tenant_id, admin_id, admin_name, outcome, created_at)
SELECT id, '00000000-0000-0000-0000-00000000000a', v.who, v.outcome, v.at
  FROM tt_shops, (VALUES ('Noor', 'no_answer', now() - interval '3 days'), ('Karrar', 'reached', now() - interval '1 hour')) v (who, outcome, at)
 WHERE name = 'month unpaid';

-- The shop facts the cards show: 'month unpaid' sells 1 product (1 more archived),
-- has Prime linked, a logo, and two people who signed in, the later one 2 hours ago.
INSERT INTO public.products (tenant_id, is_archived)
SELECT id, v.archived FROM tt_shops, (VALUES (false), (true)) v (archived) WHERE name = 'month unpaid';
INSERT INTO public.prime_connections (tenant_id, is_active)
SELECT id, true FROM tt_shops WHERE name = 'month unpaid';
UPDATE public.tenants SET branding = '{"logo_url": "https://example.test/logo.png"}', contact_email = 'owner@example.test'
 WHERE business_name = 'month unpaid';
INSERT INTO auth.users (id, last_sign_in_at) VALUES
    ('00000000-0000-0000-0000-0000000000b1', now() - interval '5 days'),
    ('00000000-0000-0000-0000-0000000000b2', now() - interval '2 hours');
INSERT INTO public.tenant_members (tenant_id, user_id)
SELECT id, v.who::uuid FROM tt_shops, (VALUES ('00000000-0000-0000-0000-0000000000b1'), ('00000000-0000-0000-0000-0000000000b2')) v (who)
 WHERE name = 'month unpaid';
UPDATE public.tenants SET lock_orders_left = 38 WHERE business_name = 'trial over';

-- States -----------------------------------------------------------------------
DO $$
DECLARE
    _r record;
    _desk jsonb;
    _exact uuid;
    _first jsonb;
BEGIN
    FOR _r IN
        SELECT s.name, s.want, st.state
          FROM tt_shops s
          LEFT JOIN public.admin_subscription_states() st ON st.tenant_id = s.id
    LOOP
        PERFORM pg_temp.check(format('state of "%s": want %s, got %s', _r.name, coalesce(_r.want, 'no row'), coalesce(_r.state, 'no row')),
                              _r.state IS NOT DISTINCT FROM _r.want);
    END LOOP;

    PERFORM pg_temp.check('short: 24,999 against 25,000 is short 1',
        (SELECT st.short_iqd = 1 FROM public.admin_subscription_states() st JOIN tt_shops s ON s.id = st.tenant_id WHERE s.name = 'renews in 3, short'));
    PERFORM pg_temp.check('short: a waiting plan sets the price (89,000 - 30,000)',
        (SELECT st.short_iqd = 59000 AND st.plan_price_iqd = 89000 FROM public.admin_subscription_states() st JOIN tt_shops s ON s.id = st.tenant_id WHERE s.name = 'renews in 3, moving up'));

    -- The desk -------------------------------------------------------------------
    _desk := public.admin_subscription_desk();
    PERFORM pg_temp.check('desk: all = 15 customer shops', (_desk ->> 'all')::int = 15 AND (_desk ->> 'total')::int = 15);
    PERFORM pg_temp.check('desk: counts add up to all',
        (SELECT sum(value::int) FROM jsonb_each_text(_desk -> 'counts')) = 15);
    PERFORM pg_temp.check('desk: paying chip = 3', (_desk -> 'counts' ->> 'paying')::int = 3);
    PERFORM pg_temp.check('desk: renew_short chip = 2', (_desk -> 'counts' ->> 'renew_short')::int = 2);
    -- Paid months that cover now: the 3 paying, the 2 short, renewal off, and the
    -- shop on hold inside a month it paid = 7, the same shops the Paying page, the goal and staff pay count.
    -- The demo store never counts.
    PERFORM pg_temp.check('bar: paying = 7, got ' || (_desk -> 'bar' ->> 'paying'), (_desk -> 'bar' ->> 'paying')::int = 7);
    -- starter 9,000 + growth 25,000 x 4 + the waiting professional 89,000; a shop on hold is not charged again.
    PERFORM pg_temp.check('bar: plan prices = 198,000, got ' || (_desk -> 'bar' ->> 'plan_prices_iqd'), (_desk -> 'bar' ->> 'plan_prices_iqd')::int = 198000);
    PERFORM pg_temp.check('bar: renews in 7 days = 3, short 2',
        (_desk -> 'bar' ->> 'renews_7d')::int = 3 AND (_desk -> 'bar' ->> 'renews_7d_short')::int = 2);
    PERFORM pg_temp.check('bar: locked = 2', (_desk -> 'bar' ->> 'locked')::int = 2);
    PERFORM pg_temp.check('bar: trials = 3, ending 1',
        (_desk -> 'bar' ->> 'trials')::int = 3 AND (_desk -> 'bar' ->> 'trials_ending')::int = 1);

    _first := _desk -> 'shops' -> 0;
    PERFORM pg_temp.check('page: the unpaid locked shop is first', _first ->> 'name' = 'month unpaid');
    PERFORM pg_temp.check('page: second is the trial that ended unpaid', _desk -> 'shops' -> 1 ->> 'name' = 'trial over');
    PERFORM pg_temp.check('page: then the short renewals', _desk -> 'shops' -> 2 ->> 'state' = 'renew_short' AND _desk -> 'shops' -> 3 ->> 'state' = 'renew_short');
    PERFORM pg_temp.check('page: the shop that left is last', _desk -> 'shops' -> 14 ->> 'name' = 'left');
    PERFORM pg_temp.check('shop: named staff member', _first ->> 'owner_admin_id' = '00000000-0000-0000-0000-00000000000a');
    PERFORM pg_temp.check('shop: the latest call', _first -> 'last_call' ->> 'by' = 'Karrar' AND _first -> 'last_call' ->> 'outcome' = 'reached');
    PERFORM pg_temp.check('shop: no call is null', jsonb_typeof(_desk -> 'shops' -> 1 -> 'last_call') = 'null');
    PERFORM pg_temp.check('shop: products on sale, archived left out', (_first ->> 'products')::int = 1);
    PERFORM pg_temp.check('shop: Prime linked', (_first ->> 'prime_linked')::boolean AND NOT (_desk -> 'shops' -> 1 ->> 'prime_linked')::boolean);
    PERFORM pg_temp.check('shop: logo and email', _first ->> 'logo_url' = 'https://example.test/logo.png' AND _first ->> 'email' = 'owner@example.test');
    PERFORM pg_temp.check('shop: last sign-in is the latest of its people',
        (_first ->> 'last_seen_at')::timestamptz BETWEEN now() - interval '3 hours' AND now() - interval '1 hour');
    PERFORM pg_temp.check('shop: nobody signed in is null', jsonb_typeof(_desk -> 'shops' -> 1 -> 'last_seen_at') = 'null');
    PERFORM pg_temp.check('shop: a locked shop with no store order yet has the plan''s allowance', (_first ->> 'lock_orders_left')::int = 50);
    PERFORM pg_temp.check('shop: a locked shop that took orders has what is left', (_desk -> 'shops' -> 1 ->> 'lock_orders_left')::int = 38);
    PERFORM pg_temp.check('shop: not locked has no allowance', jsonb_typeof(_desk -> 'shops' -> 14 -> 'lock_orders_left') = 'null');
    PERFORM pg_temp.check('shop: orders ever and team size are numbers',
        jsonb_typeof(_first -> 'orders_total') = 'number' AND jsonb_typeof(_first -> 'team_members') = 'number');

    _desk := public.admin_subscription_desk(_state => 'paying');
    PERFORM pg_temp.check('filter: paying lists 3 and counts stay whole',
        (_desk ->> 'total')::int = 3 AND jsonb_array_length(_desk -> 'shops') = 3 AND (_desk ->> 'all')::int = 15);

    _desk := public.admin_subscription_desk(_limit => 2, _offset => 2);
    PERFORM pg_temp.check('paging: 2 from the third', jsonb_array_length(_desk -> 'shops') = 2 AND _desk -> 'shops' -> 0 ->> 'state' = 'renew_short');

    _desk := public.admin_subscription_desk(_search => '  PAYING, full ');
    PERFORM pg_temp.check('search: by name, any case', (_desk ->> 'all')::int = 1 AND _desk -> 'shops' -> 0 ->> 'name' = 'paying, full');
    PERFORM pg_temp.check('search: the bar stays whole', (_desk -> 'bar' ->> 'shops')::int = 15);
    _desk := public.admin_subscription_desk(_search => '07701234567');
    PERFORM pg_temp.check('search: by phone without spaces', (_desk ->> 'all')::int = 1);
    _desk := public.admin_subscription_desk(_search => (SELECT public.merchant_code(t) FROM public.tenants t WHERE t.business_name = 'trial over'));
    PERFORM pg_temp.check('search: by shop number', (_desk ->> 'all')::int = 1 AND _desk -> 'shops' -> 0 ->> 'name' = 'trial over');
    _desk := public.admin_subscription_desk(_search => 'demo store');
    PERFORM pg_temp.check('search: the demo store is never found', (_desk ->> 'all')::int = 0);
    _desk := public.admin_subscription_desk(_plan => 'starter');
    PERFORM pg_temp.check('plan filter: one Start shop', (_desk ->> 'all')::int = 1);

    -- What the waiting ideas wait for (admin_build_gates) -------------------------
    SET LOCAL ROLE service_role;
    BEGIN
        _desk := public.admin_build_gates();
    EXCEPTION WHEN insufficient_privilege THEN
        _desk := NULL;
    END;
    RESET ROLE;
    PERFORM pg_temp.check('gates: paying shops hold a paid month, whatever their state; ours never counts', (_desk ->> 'paying')::int = 7);
    PERFORM pg_temp.check('gates: every shop but ours and the one that left', (_desk ->> 'shops')::int = 13);
    PERFORM pg_temp.check('gates: Prime is the one courier linked', (_desk ->> 'couriers')::int = 1);
    PERFORM pg_temp.check('gates: the first payment ever',
        (_desk ->> 'first_paid_at')::timestamptz = (SELECT min(p.paid_at) FROM public.paid_plan_months() p));
    PERFORM pg_temp.check('gates: only the service role reads them',
        NOT has_function_privilege('anon', 'public.admin_build_gates(timestamptz)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public.admin_build_gates(timestamptz)', 'EXECUTE')
        AND has_function_privilege('service_role', 'public.admin_build_gates(timestamptz)', 'EXECUTE'));

    -- The service role, as the console calls it ----------------------------------
    -- It may not read auth.users itself (16 Dec: the list could not load).
    SET LOCAL ROLE service_role;
    BEGIN
        _desk := public.admin_subscription_desk();
    EXCEPTION WHEN insufficient_privilege THEN
        _desk := NULL;
    END;
    RESET ROLE;
    PERFORM pg_temp.check('service role: reads the desk, sign-in times included',
        (_desk ->> 'all')::int = 15
        AND (_desk -> 'shops' -> 0 ->> 'last_seen_at')::timestamptz BETWEEN now() - interval '3 hours' AND now() - interval '1 hour');

    -- Add-ons are part of what the renewal takes (money audit B6): the shop
    -- with exactly 25,000 bought 2 extra members, so its month is 35,000.
    INSERT INTO public.tenant_addons (tenant_id, kind, quantity)
    SELECT id, 'extra_member', 2 FROM tt_shops WHERE name = 'renews in 3, exact' RETURNING tenant_id INTO _exact;
    SET LOCAL ROLE service_role;
    SELECT to_jsonb(s) INTO _desk FROM public.admin_subscription_states() s
     WHERE s.tenant_id = _exact;
    RESET ROLE;
    PERFORM pg_temp.check('add-ons: 35,000 to renew, 10,000 short, got ' || _desk::text,
        _desk ->> 'state' = 'renew_short' AND (_desk ->> 'plan_price_iqd')::int = 35000 AND (_desk ->> 'short_iqd')::numeric = 10000);
END $$;

DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS status;

ROLLBACK;
