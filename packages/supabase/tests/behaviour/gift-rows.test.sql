-- Behaviour test for free days as gift rows (money desk g3, g4, r2, r4:
-- 20261129225951_free_days_gift_rows), run against the newest definitions in
-- packages/supabase/migrations (see run.sh). Every check raises on a wrong
-- result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   the ledger takes a gift row of one shape only: amount 0, a known kind,
--   1 to 365 days, a worth, an end date and the staff step's reference;
--   nothing is left out, and one staff step has one gift row;
--   earlier staff steps got their gift row at the step's own time, and the
--   ones whose days or end date cannot be read got none;
--   each of the four staff steps (more trial days, free days on a paid month,
--   a free unlock, a trial turned into a paid month) writes exactly one gift
--   row: its kind, days, worth (the month's price with add-ons / 30 x days),
--   end date, the step's log row as reference, amount 0, the balance as it
--   was, and the billing lock's settle trigger never fires;
--   a refused step writes none, and a repeated request writes none;
--   the money check finds gifts with no step, gifts whose days are not the
--   step's, and steps with no gift, never on good rows, never on the demo
--   store, never before the rules;
--   given away is summed by Baghdad month beside revenue, customer shops only,
--   with credit above receipts and fees shops owe now;
--   the Give tab finds a shop by its number with its gifts and the staff
--   reason, and lists the latest gifts across customer shops;
--   the Give tab's price for each kind of gift is the one that step values
--   its days at (trial days at the plan the trial becomes);
--   one day reads as a day;
--   a free-days step never waits on the wallet: beside a fee charge or a
--   top-up that holds it, the step and the fee both go through (no deadlock);
--   only the service role runs any of it.
--
-- Shops: T1 growth trial with two extra members (35,000 a month), T2 paid
-- starter, T3 starter locked for an unpaid month, T4 starter trial; O1-O4 the
-- same for repeated requests; D the demo store, P a lead's store, Z paused;
-- C1-C4 the same four for one day each, beside a held wallet (C1's trial
-- becomes growth). B (fixture) had free days before the migration.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- The issues of one kind the money check finds now, as refs.
CREATE FUNCTION pg_temp.found(p_kind text) RETURNS text[] LANGUAGE sql AS $$
  SELECT coalesce(array_agg(i->>'ref' ORDER BY i->>'ref'), '{}')
    FROM jsonb_array_elements(public.admin_money_check()->'issues') i
   WHERE i->>'kind' = p_kind;
$$;
CREATE FUNCTION pg_temp.gifts(p_tenant uuid) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.wallet_transactions WHERE tenant_id = p_tenant AND type = 'gift';
$$;
CREATE FUNCTION pg_temp.all_gifts() RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.wallet_transactions WHERE type = 'gift';
$$;
-- The newest staff log row of one step for one shop.
CREATE FUNCTION pg_temp.step(p_tenant uuid, p_action text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.admin_activity_logs WHERE tenant_id = p_tenant AND action = p_action
   ORDER BY created_at DESC LIMIT 1;
$$;

-- The live settle trigger's condition (20261116014641), with a spy behind it.
CREATE TABLE public.settle_spy (tenant_id uuid, amount_iqd numeric);
CREATE FUNCTION public.settle_spy_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public.settle_spy VALUES (NEW.tenant_id, NEW.amount_iqd);
  RETURN NULL;
END $$;
CREATE TRIGGER trg_wallet_tx_settle_billing_lock
    AFTER INSERT ON public.wallet_transactions
    FOR EACH ROW WHEN (NEW.amount_iqd > 0)
    EXECUTE FUNCTION public.settle_spy_record();

INSERT INTO public.tenants (id, display_id, business_name, plan, status, trial_ends_at, is_demo, is_prospect, restrictions) VALUES
  ('f2000000-0000-4000-8000-000000000001', 301, 'T1', 'growth', 'trial', now() + interval '2 days', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000002', 302, 'T2', 'starter', 'active', now() - interval '40 days', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000003', 303, 'T3', 'starter', 'active', now() - interval '60 days', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000004', 304, 'T4', 'starter', 'trial', now() + interval '1 day', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000011', 311, 'O1', 'growth', 'trial', now() + interval '3 days', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000012', 312, 'O2', 'starter', 'active', now() - interval '40 days', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000013', 313, 'O3', 'starter', 'active', now() - interval '60 days', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000014', 314, 'O4', 'starter', 'trial', now() + interval '1 day', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000020', 320, 'D', 'growth', 'trial', now() + interval '5 days', true, false, '{}'),
  ('f2000000-0000-4000-8000-000000000021', 321, 'P', 'starter', 'trial', now() + interval '5 days', false, true, '{}'),
  ('f2000000-0000-4000-8000-000000000022', 322, 'Z', 'starter', 'limited', now() - interval '60 days', false, false,
   '{"status_before": "active"}');
INSERT INTO public.tenant_addons (tenant_id, kind, quantity) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'extra_member', 2);
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'growth', 'trialing', now() - interval '12 days', now() + interval '2 days'),
  ('f2000000-0000-4000-8000-000000000002', 'starter', 'active', now() - interval '20 days', now() + interval '10 days'),
  ('f2000000-0000-4000-8000-000000000003', 'starter', 'past_due', now() - interval '35 days', now() - interval '5 days'),
  ('f2000000-0000-4000-8000-000000000004', 'starter', 'trialing', now() - interval '13 days', now() + interval '1 day'),
  ('f2000000-0000-4000-8000-000000000011', 'growth', 'trialing', now() - interval '11 days', now() + interval '3 days'),
  ('f2000000-0000-4000-8000-000000000012', 'starter', 'active', now() - interval '20 days', now() + interval '10 days'),
  ('f2000000-0000-4000-8000-000000000013', 'starter', 'past_due', now() - interval '35 days', now() - interval '5 days'),
  ('f2000000-0000-4000-8000-000000000014', 'starter', 'trialing', now() - interval '13 days', now() + interval '1 day'),
  ('f2000000-0000-4000-8000-000000000022', 'starter', 'active', now() - interval '20 days', now() + interval '10 days');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('f2000000-0000-4000-8000-000000000001', 1500),
  ('f2000000-0000-4000-8000-000000000002', 3000),
  ('f2000000-0000-4000-8000-000000000003', -2000),
  ('f2000000-0000-4000-8000-000000000004', 0),
  ('f2000000-0000-4000-8000-000000000011', 0),
  ('f2000000-0000-4000-8000-000000000012', 0),
  ('f2000000-0000-4000-8000-000000000013', 0),
  ('f2000000-0000-4000-8000-000000000014', 0),
  ('f2000000-0000-4000-8000-000000000020', -700),
  ('f2000000-0000-4000-8000-000000000021', -500),
  ('f2000000-0000-4000-8000-000000000022', 0);

-- ---------------------------------------------------------------------------
-- 0. Only the service role. (The four steps keep the grants of the
--    migrations that made them; their own guard is checked here.)
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
      'public.record_free_days_gift(uuid, uuid, text, integer, public.plan_tier, timestamptz, uuid)',
      'public.admin_given_away_months(timestamptz)',
      'public.admin_gift_desk(bigint, integer)',
      'public.admin_money_check(timestamptz)'] LOOP
    PERFORM pg_temp.check(NOT has_function_privilege('anon', fn, 'EXECUTE'), 'anon runs ' || fn);
    PERFORM pg_temp.check(NOT has_function_privilege('authenticated', fn, 'EXECUTE'), 'authenticated runs ' || fn);
    PERFORM pg_temp.check(has_function_privilege('service_role', fn, 'EXECUTE'), 'service role cannot run ' || fn);
  END LOOP;

  PERFORM set_config('test.role', 'authenticated', true);
  BEGIN
    PERFORM public.admin_given_away_months();
    RAISE EXCEPTION 'FAIL a merchant read what was given away';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_gift_desk(301);
    RAISE EXCEPTION 'FAIL a merchant read the Give tab';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_extend_trial('f2000000-0000-4000-8000-000000000001', 3, 'Merchant tries it');
    RAISE EXCEPTION 'FAIL a merchant gave itself free days';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('test.role', '', true);
  PERFORM pg_temp.check(pg_temp.gifts('f2000000-0000-4000-8000-000000000001') = 0, 'a refused caller wrote a gift row');
END $$;

-- ---------------------------------------------------------------------------
-- 1. The ledger takes a gift row of one shape only.
DO $$
DECLARE
  t uuid := 'f2000000-0000-4000-8000-000000000002';
  bad text;
BEGIN
  FOREACH bad IN ARRAY ARRAY[
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 100, 0, 'gift:x1', 'month_days', 3, 900, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, NULL, 'month_days', 3, 900, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'topup:x2', 'month_days', 3, 900, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:x3', NULL, 3, 900, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:x4', 'bonus', 3, 900, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:x5', 'month_days', NULL, 900, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:x6', 'month_days', 0, 900, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:x7', 'month_days', 366, 900, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:x8', 'month_days', 3, NULL, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:x9', 'month_days', 3, -1, now())$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:x10', 'month_days', 3, 900, NULL)$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_days)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'charge', -100, 0, 'x11', 3)$q$,
      $q$INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id)
         VALUES ('f2000000-0000-4000-8000-000000000002', 'bonus', 100, 0, 'x12')$q$] LOOP
    BEGIN
      EXECUTE bad;
      RAISE EXCEPTION 'FAIL the ledger took %', bad;
    EXCEPTION WHEN check_violation THEN NULL;
    END;
  END LOOP;

  -- One gift row per staff step.
  INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until, created_at)
  VALUES (t, 'gift', 0, 0, 'gift:twice', 'month_days', 3, 900, now(), '2026-11-01');
  BEGIN
    INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until, created_at)
    VALUES (t, 'gift', 0, 0, 'gift:twice', 'month_days', 3, 900, now(), '2026-11-01');
    RAISE EXCEPTION 'FAIL two gift rows for one step';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  DELETE FROM public.wallet_transactions WHERE reference_id = 'gift:twice';
END $$;

-- ---------------------------------------------------------------------------
-- 2. The backfill: earlier steps got their gift row at the step's own time.
DO $$
DECLARE
  g public.wallet_transactions%ROWTYPE;
BEGIN
  PERFORM pg_temp.check(pg_temp.gifts('f1000000-0000-4000-8000-000000000001') = 3,
    'backfill: one gift row for each readable earlier step, none for the rest');

  SELECT * INTO g FROM public.wallet_transactions WHERE reference_id = 'gift:a1000000-0000-4000-8000-000000000001';
  PERFORM pg_temp.check(g.type = 'gift' AND g.gift_kind = 'trial_days' AND g.gift_days = 7 AND g.gift_worth_iqd = 2100
                        AND g.amount_iqd = 0 AND g.balance_after_iqd = 5000
                        AND g.created_by = 'e1000000-0000-4000-8000-000000000001'
                        AND g.created_at = (SELECT created_at FROM public.admin_activity_logs WHERE id = 'a1000000-0000-4000-8000-000000000001')
                        AND g.gift_until = (SELECT (details->>'new_trial_ends_at')::timestamptz FROM public.admin_activity_logs WHERE id = 'a1000000-0000-4000-8000-000000000001')
                        AND g.description = 'Gift: 7 free trial days',
    'backfill: a trial extension, at the step''s time, with the balance then and the staff member');

  SELECT * INTO g FROM public.wallet_transactions WHERE reference_id = 'gift:a1000000-0000-4000-8000-000000000002';
  PERFORM pg_temp.check(g.gift_kind = 'paid_month' AND g.gift_days = 30 AND g.gift_worth_iqd = 25000 AND g.created_by IS NULL
                        AND g.gift_until = (SELECT (details->>'current_period_end')::timestamptz FROM public.admin_activity_logs WHERE id = 'a1000000-0000-4000-8000-000000000002'),
    'backfill: a conversion is priced at the plan it moved to, and a login that is gone is not on the row');

  SELECT * INTO g FROM public.wallet_transactions WHERE reference_id = 'gift:a1000000-0000-4000-8000-000000000007';
  PERFORM pg_temp.check(g.gift_kind = 'trial_days' AND g.gift_days = 1 AND g.gift_worth_iqd = 300
                        AND g.description = 'Gift: 1 free trial day',
    'backfill: one day reads as a day: ' || to_jsonb(g)::text);

  PERFORM pg_temp.check(NOT EXISTS (SELECT 1 FROM public.wallet_transactions
                                     WHERE reference_id IN ('gift:a1000000-0000-4000-8000-000000000003', 'gift:a1000000-0000-4000-8000-000000000004',
                                                            'gift:a1000000-0000-4000-8000-000000000005', 'gift:a1000000-0000-4000-8000-000000000006')),
    'backfill: unreadable days, too many days, no end date and other steps got no gift row');
  PERFORM pg_temp.check((SELECT balance_iqd FROM public.wallet WHERE tenant_id = 'f1000000-0000-4000-8000-000000000001') = 4000,
    'backfill: the balance is untouched');
END $$;

-- ---------------------------------------------------------------------------
-- 3. A refused step writes no gift row.
DO $$
DECLARE
  before bigint := pg_temp.all_gifts();
  res jsonb;
BEGIN
  res := public.admin_extend_trial('f2000000-0000-4000-8000-000000000002', 3, 'Paid shop, no trial', 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(res->>'error' = 'not_trial', 'more trial days for a paid shop: ' || res::text);
  res := public.admin_extend_subscription('f2000000-0000-4000-8000-000000000001', 3, 'Still on trial', 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(res->>'error' = 'still_trial', 'free month days on a trial: ' || res::text);
  res := public.admin_force_unlock('f2000000-0000-4000-8000-000000000002', 3, 'Not even locked', 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(res->>'error' = 'not_locked', 'a free unlock of an open shop: ' || res::text);
  res := public.admin_convert_trial('f2000000-0000-4000-8000-000000000020', 30, 'Demo store month', 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(res->>'error' = 'demo_store', 'a paid month for the demo store: ' || res::text);
  res := public.admin_convert_trial('f2000000-0000-4000-8000-000000000021', 30, 'Lead store month', 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(res->>'error' = 'prospect_store', 'a paid month for a lead''s store: ' || res::text);
  res := public.admin_extend_subscription('f2000000-0000-4000-8000-000000000022', 3, 'Paused shop days', 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(res->>'error' = 'paused', 'free month days for a paused shop: ' || res::text);
  res := public.admin_force_unlock('f2000000-0000-4000-8000-000000000003', 3, 'Paused or not', 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(res->>'success' = 'true', 'setup: T3 unlocks');
  -- (T3's unlock is checked in step 4; it is the one row this block adds.)
  BEGIN
    PERFORM public.admin_extend_trial('f2000000-0000-4000-8000-000000000004', 3, 'ok', 'e1000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'FAIL free days with a two-letter reason';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  -- Paid time with no charge stays super admins' only (B-02): support staff,
  -- a super admin who left and no staff id at all are refused before any
  -- write, so none of them leaves a gift row.
  BEGIN
    PERFORM public.admin_convert_trial('f2000000-0000-4000-8000-000000000004', 30, 'Paid in cash at the office',
                                       'e1000000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'FAIL support staff turned a trial into a free paid month';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_extend_subscription('f2000000-0000-4000-8000-000000000002', 5, 'Delivery company was down',
                                             'e1000000-0000-4000-8000-000000000003');
    RAISE EXCEPTION 'FAIL a super admin who left gave free days on the paid month';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_extend_subscription('f2000000-0000-4000-8000-000000000002', 5, 'Delivery company was down');
    RAISE EXCEPTION 'FAIL free days on the paid month with no staff member';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  -- Free trial days are for super admins and support staff, free paid days
  -- from a lock for super admins only (round 4, MD-01): no staff member and
  -- a super admin who left are refused, and support staff may not unlock.
  BEGIN
    PERFORM public.admin_extend_trial('f2000000-0000-4000-8000-000000000001', 2, 'Owner asked for more time');
    RAISE EXCEPTION 'FAIL more trial days with no staff member';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_extend_trial('f2000000-0000-4000-8000-000000000001', 2, 'Owner asked for more time',
                                      'e1000000-0000-4000-8000-000000000003');
    RAISE EXCEPTION 'FAIL a super admin who left gave more trial days';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_force_unlock('f2000000-0000-4000-8000-000000000003', 2, 'Paused or not');
    RAISE EXCEPTION 'FAIL a free unlock with no staff member';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_force_unlock('f2000000-0000-4000-8000-000000000003', 2, 'Paused or not',
                                      'e1000000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'FAIL support staff gave a free unlock';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM pg_temp.check(pg_temp.all_gifts() = before + 1, 'refused steps wrote gift rows');
  PERFORM pg_temp.check(pg_temp.gifts('f2000000-0000-4000-8000-000000000004') = 0, 'a step with no reason wrote a gift row');
END $$;

-- ---------------------------------------------------------------------------
-- 4. Each step writes exactly one gift row.
--    T1 more trial days: 35,000 / 30 x 6 = 7,000 (the add-ons count).
DO $$
DECLARE
  t uuid := 'f2000000-0000-4000-8000-000000000001';
  res jsonb := public.admin_extend_trial('f2000000-0000-4000-8000-000000000001', 6, 'Owner asked for more time',
                                         'e1000000-0000-4000-8000-000000000001', 's@fermi.test');
  g public.wallet_transactions%ROWTYPE;
BEGIN
  PERFORM pg_temp.check(res->>'success' = 'true', 'T1 extends: ' || res::text);
  PERFORM pg_temp.check(pg_temp.gifts(t) = 1, 'T1: one gift row');
  SELECT * INTO g FROM public.wallet_transactions WHERE tenant_id = t AND type = 'gift';
  PERFORM pg_temp.check(g.gift_kind = 'trial_days' AND g.gift_days = 6 AND g.gift_worth_iqd = 7000
                        AND g.gift_until = (res->>'trial_ends_at')::timestamptz
                        AND g.gift_until = (SELECT trial_ends_at FROM public.tenants WHERE id = t)
                        AND g.reference_id = 'gift:' || pg_temp.step(t, 'extend_trial')
                        AND g.amount_iqd = 0 AND g.balance_after_iqd = 1500
                        AND g.created_by = 'e1000000-0000-4000-8000-000000000001'
                        AND g.description = 'Gift: 6 free trial days',
    'T1: trial days, 6, worth 7,000, until the new trial end, the step''s reference, amount 0: ' || to_jsonb(g)::text);
  PERFORM pg_temp.check(position('Owner asked' IN coalesce(g.description, '')) = 0, 'T1: the staff reason is not on the shop''s row');
  PERFORM pg_temp.check((SELECT balance_iqd FROM public.wallet WHERE tenant_id = t) = 1500, 'T1: the balance is untouched');
END $$;

--    T2 free days on the paid month: 9,000 / 30 x 5 = 1,500.
DO $$
DECLARE
  t uuid := 'f2000000-0000-4000-8000-000000000002';
  res jsonb := public.admin_extend_subscription('f2000000-0000-4000-8000-000000000002', 5, 'Delivery company was down',
                                                'e1000000-0000-4000-8000-000000000001', 's@fermi.test');
  g public.wallet_transactions%ROWTYPE;
BEGIN
  PERFORM pg_temp.check(res->>'success' = 'true', 'T2 extends: ' || res::text);
  PERFORM pg_temp.check(pg_temp.gifts(t) = 1, 'T2: one gift row');
  SELECT * INTO g FROM public.wallet_transactions WHERE tenant_id = t AND type = 'gift';
  PERFORM pg_temp.check(g.gift_kind = 'month_days' AND g.gift_days = 5 AND g.gift_worth_iqd = 1500
                        AND g.gift_until = (res->>'current_period_end')::timestamptz
                        AND g.reference_id = 'gift:' || pg_temp.step(t, 'extend_subscription')
                        AND g.amount_iqd = 0 AND g.balance_after_iqd = 3000,
    'T2: month days, 5, worth 1,500, until the new period end: ' || to_jsonb(g)::text);
  PERFORM pg_temp.check((SELECT balance_iqd FROM public.wallet WHERE tenant_id = t) = 3000, 'T2: the balance is untouched');
END $$;

--    T3 a free unlock (done in step 3): 9,000 / 30 x 3 = 900, a wallet in debt stays in debt.
DO $$
DECLARE
  t uuid := 'f2000000-0000-4000-8000-000000000003';
  g public.wallet_transactions%ROWTYPE;
BEGIN
  PERFORM pg_temp.check(pg_temp.gifts(t) = 1, 'T3: one gift row');
  SELECT * INTO g FROM public.wallet_transactions WHERE tenant_id = t AND type = 'gift';
  PERFORM pg_temp.check(g.gift_kind = 'free_unlock' AND g.gift_days = 3 AND g.gift_worth_iqd = 900
                        AND g.gift_until = (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = t)
                        AND g.gift_until = (SELECT (details->>'period_end')::timestamptz FROM public.admin_activity_logs WHERE id = pg_temp.step(t, 'force_unlock'))
                        AND g.reference_id = 'gift:' || pg_temp.step(t, 'force_unlock')
                        AND g.amount_iqd = 0 AND g.balance_after_iqd = -2000 AND g.created_by = 'e1000000-0000-4000-8000-000000000001',
    'T3: free unlock, 3, worth 900, until the period end, the debt as it was: ' || to_jsonb(g)::text);
  PERFORM pg_temp.check((SELECT balance_iqd FROM public.wallet WHERE tenant_id = t) = -2000, 'T3: the debt is untouched');
END $$;

--    T4 a trial turned into a paid month: 9,000 / 30 x 30 = 9,000.
DO $$
DECLARE
  t uuid := 'f2000000-0000-4000-8000-000000000004';
  res jsonb := public.admin_convert_trial('f2000000-0000-4000-8000-000000000004', 30, 'Paid in cash at the office',
                                          'e1000000-0000-4000-8000-000000000001', 's@fermi.test');
  g public.wallet_transactions%ROWTYPE;
BEGIN
  PERFORM pg_temp.check(res->>'success' = 'true', 'T4 converts: ' || res::text);
  PERFORM pg_temp.check(pg_temp.gifts(t) = 1, 'T4: one gift row');
  SELECT * INTO g FROM public.wallet_transactions WHERE tenant_id = t AND type = 'gift';
  PERFORM pg_temp.check(g.gift_kind = 'paid_month' AND g.gift_days = 30 AND g.gift_worth_iqd = 9000
                        AND g.gift_until = (res->>'current_period_end')::timestamptz
                        AND g.reference_id = 'gift:' || pg_temp.step(t, 'convert_trial')
                        AND g.amount_iqd = 0 AND g.balance_after_iqd = 0,
    'T4: paid month, 30, worth 9,000, until the period end: ' || to_jsonb(g)::text);
END $$;

SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.settle_spy), 'a gift row fired the billing lock''s settle trigger');

-- ---------------------------------------------------------------------------
-- 5. A repeated request writes no second gift row. Worth rounds to whole
--    dinars: 25,000 / 30 x 4 = 3,333; 9,000 / 30 x 31 = 9,300.
DO $$
DECLARE
  r1 jsonb; r2 jsonb;
BEGIN
  r1 := public.admin_extend_trial_once(_request_id => 'aa000000-0000-4000-8000-000000000001', _tenant_id => 'f2000000-0000-4000-8000-000000000011',
                                       _days => 4, _reason => 'Owner asked for more time', _admin_user_id => 'e1000000-0000-4000-8000-000000000001');
  r2 := public.admin_extend_trial_once(_request_id => 'aa000000-0000-4000-8000-000000000001', _tenant_id => 'f2000000-0000-4000-8000-000000000011',
                                       _days => 4, _reason => 'Owner asked for more time', _admin_user_id => 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(r1->>'success' = 'true' AND r2->>'repeat' = 'true', 'O1 once: ' || r1::text || ' then ' || r2::text);
  PERFORM pg_temp.check(pg_temp.gifts('f2000000-0000-4000-8000-000000000011') = 1, 'O1: a repeat wrote a second gift row');
  PERFORM pg_temp.check((SELECT gift_worth_iqd FROM public.wallet_transactions WHERE tenant_id = 'f2000000-0000-4000-8000-000000000011' AND type = 'gift') = 3333,
    'O1: worth rounds to whole dinars');

  r1 := public.admin_extend_subscription_once(_request_id => 'aa000000-0000-4000-8000-000000000002', _tenant_id => 'f2000000-0000-4000-8000-000000000012',
                                              _days => 7, _reason => 'Delivery company was down', _admin_user_id => 'e1000000-0000-4000-8000-000000000001');
  r2 := public.admin_extend_subscription_once(_request_id => 'aa000000-0000-4000-8000-000000000002', _tenant_id => 'f2000000-0000-4000-8000-000000000012',
                                              _days => 7, _reason => 'Delivery company was down', _admin_user_id => 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(r1->>'success' = 'true' AND r2->>'repeat' = 'true', 'O2 once: ' || r1::text || ' then ' || r2::text);
  PERFORM pg_temp.check(pg_temp.gifts('f2000000-0000-4000-8000-000000000012') = 1, 'O2: a repeat wrote a second gift row');

  r1 := public.admin_force_unlock_once(_request_id => 'aa000000-0000-4000-8000-000000000003', _tenant_id => 'f2000000-0000-4000-8000-000000000013',
                                       _days => 2, _reason => 'Paying tomorrow, said so', _admin_user_id => 'e1000000-0000-4000-8000-000000000001');
  r2 := public.admin_force_unlock_once(_request_id => 'aa000000-0000-4000-8000-000000000003', _tenant_id => 'f2000000-0000-4000-8000-000000000013',
                                       _days => 2, _reason => 'Paying tomorrow, said so', _admin_user_id => 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(r1->>'success' = 'true' AND r2->>'repeat' = 'true', 'O3 once: ' || r1::text || ' then ' || r2::text);
  PERFORM pg_temp.check(pg_temp.gifts('f2000000-0000-4000-8000-000000000013') = 1, 'O3: a repeat wrote a second gift row');

  r1 := public.admin_convert_trial_once(_request_id => 'aa000000-0000-4000-8000-000000000004', _tenant_id => 'f2000000-0000-4000-8000-000000000014',
                                        _days => 31, _reason => 'Paid in cash at the office', _admin_user_id => 'e1000000-0000-4000-8000-000000000001');
  r2 := public.admin_convert_trial_once(_request_id => 'aa000000-0000-4000-8000-000000000004', _tenant_id => 'f2000000-0000-4000-8000-000000000014',
                                        _days => 31, _reason => 'Paid in cash at the office', _admin_user_id => 'e1000000-0000-4000-8000-000000000001');
  PERFORM pg_temp.check(r1->>'success' = 'true' AND r2->>'repeat' = 'true', 'O4 once: ' || r1::text || ' then ' || r2::text);
  PERFORM pg_temp.check(pg_temp.gifts('f2000000-0000-4000-8000-000000000014') = 1, 'O4: a repeat wrote a second gift row');
  PERFORM pg_temp.check((SELECT gift_worth_iqd FROM public.wallet_transactions WHERE tenant_id = 'f2000000-0000-4000-8000-000000000014' AND type = 'gift') = 9300,
    'O4: 31 days are worth more than the month');
END $$;

-- ---------------------------------------------------------------------------
-- 6. The money check: nothing on good rows.
SELECT pg_temp.check(pg_temp.found('gift_without_step') = '{}', 'good rows: a gift with no step');
SELECT pg_temp.check(pg_temp.found('gift_wrong_days') = '{}', 'good rows: a gift with the wrong days');
SELECT pg_temp.check(pg_temp.found('step_without_gift') = '{}', 'good rows: a step with no gift');

--    Made-up bad rows.
INSERT INTO public.admin_activity_logs (id, tenant_id, action, details, created_at) VALUES
  -- A step of T4's that a gift row on T2 points at.
  ('a2000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000004', 'extend_trial', '{"days": 2}', now() - interval '1 hour'),
  -- Five days given, six written.
  ('a2000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000011', 'extend_trial', '{"days": 5}', now() - interval '1 hour'),
  -- Days nobody can read.
  ('a2000000-0000-4000-8000-000000000003', 'f2000000-0000-4000-8000-000000000013', 'force_unlock', '{"days": "two"}', now() - interval '1 hour'),
  -- Free days with no gift row.
  ('a2000000-0000-4000-8000-000000000004', 'f2000000-0000-4000-8000-000000000012', 'extend_subscription', '{"days": 2}', now() - interval '1 hour'),
  -- The same on the demo store, and on a lead's store.
  ('a2000000-0000-4000-8000-000000000005', 'f2000000-0000-4000-8000-000000000020', 'extend_trial', '{"days": 2}', now() - interval '1 hour'),
  ('a2000000-0000-4000-8000-000000000006', 'f2000000-0000-4000-8000-000000000021', 'extend_trial', '{"days": 2}', now() - interval '1 hour'),
  -- Before the rules began.
  ('a2000000-0000-4000-8000-000000000007', 'f2000000-0000-4000-8000-000000000012', 'extend_subscription', '{"days": 2}', '2026-11-10 10:00+00');
INSERT INTO public.wallet_transactions (id, tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until, created_at) VALUES
  -- No such step.
  ('b2000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000002', 'gift', 0, 3000, 'gift:c2000000-0000-4000-8000-000000000999', 'month_days', 3, 900, now(), now() - interval '1 hour'),
  -- Not a step's id at all.
  ('b2000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000002', 'gift', 0, 3000, 'gift:not-a-step', 'month_days', 3, 900, now(), now() - interval '1 hour'),
  -- Another shop's step.
  ('b2000000-0000-4000-8000-000000000003', 'f2000000-0000-4000-8000-000000000002', 'gift', 0, 3000, 'gift:a2000000-0000-4000-8000-000000000001', 'trial_days', 2, 600, now(), now() - interval '1 hour'),
  -- A step that gives no free days.
  ('b2000000-0000-4000-8000-000000000004', 'f1000000-0000-4000-8000-000000000001', 'gift', 0, 4000, 'gift:a1000000-0000-4000-8000-000000000006', 'trial_days', 5, 1500, now(), now() - interval '1 hour'),
  -- Days that differ from the step's, and days the step does not say.
  ('b2000000-0000-4000-8000-000000000005', 'f2000000-0000-4000-8000-000000000011', 'gift', 0, 0, 'gift:a2000000-0000-4000-8000-000000000002', 'trial_days', 6, 5000, now(), now() - interval '1 hour'),
  ('b2000000-0000-4000-8000-000000000006', 'f2000000-0000-4000-8000-000000000013', 'gift', 0, 0, 'gift:a2000000-0000-4000-8000-000000000003', 'free_unlock', 2, 600, now(), now() - interval '1 hour'),
  -- Bad rows on the demo store and a lead's store, and one before the rules.
  ('b2000000-0000-4000-8000-000000000007', 'f2000000-0000-4000-8000-000000000020', 'gift', 0, -700, 'gift:c2000000-0000-4000-8000-000000000998', 'trial_days', 2, 1600, now(), now() - interval '1 hour'),
  ('b2000000-0000-4000-8000-000000000008', 'f2000000-0000-4000-8000-000000000021', 'gift', 0, -500, 'gift:c2000000-0000-4000-8000-000000000997', 'trial_days', 2, 600, now(), now() - interval '1 hour'),
  ('b2000000-0000-4000-8000-000000000009', 'f2000000-0000-4000-8000-000000000002', 'gift', 0, 3000, 'gift:c2000000-0000-4000-8000-000000000996', 'month_days', 2, 600, now(), '2026-11-10 10:00+00');

SELECT pg_temp.check(pg_temp.found('gift_without_step') = ARRAY['b2000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000002',
                                                                'b2000000-0000-4000-8000-000000000003', 'b2000000-0000-4000-8000-000000000004'],
  'gifts with no step, a step that is not one, another shop''s step and a step that gives no days: ' || pg_temp.found('gift_without_step')::text);
SELECT pg_temp.check(pg_temp.found('gift_wrong_days') = ARRAY['b2000000-0000-4000-8000-000000000005', 'b2000000-0000-4000-8000-000000000006'],
  'gifts whose days differ from the step''s: ' || pg_temp.found('gift_wrong_days')::text);
SELECT pg_temp.check(pg_temp.found('step_without_gift') = ARRAY['a2000000-0000-4000-8000-000000000004'],
  'a step with no gift row: ' || pg_temp.found('step_without_gift')::text);
SELECT pg_temp.check((SELECT (i->>'expected_iqd')::int = 900 AND (i->>'display_id')::int = 302 AND i->>'business_name' = 'T2'
                        FROM jsonb_array_elements(public.admin_money_check()->'issues') i
                       WHERE i->>'ref' = 'b2000000-0000-4000-8000-000000000001'),
  'the issue says what the gift was worth and which shop');

DELETE FROM public.wallet_transactions WHERE id::text LIKE 'b2000000-%';
DELETE FROM public.admin_activity_logs WHERE id::text LIKE 'a2000000-%';

-- ---------------------------------------------------------------------------
-- 7. Given away, by Baghdad month: a year ending June 2025 (before the rules,
--    so the gifts of steps 2-5 and the money check stay out of it).
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, gift_kind, gift_days, gift_worth_iqd, gift_until, created_at) VALUES
  -- 23:30 on 30 April in Baghdad, then 00:30 on 1 May.
  ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:m1', 'month_days', 3, 900, now(), '2025-04-30 20:30+00'),
  ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:m2', 'trial_days', 10, 3000, now(), '2025-04-30 21:30+00'),
  ('f2000000-0000-4000-8000-000000000001', 'gift', 0, 0, 'gift:m3', 'paid_month', 30, 35000, now(), '2025-05-20 10:00+00'),
  -- The demo store and a lead's store are not customers.
  ('f2000000-0000-4000-8000-000000000020', 'gift', 0, 0, 'gift:m4', 'trial_days', 5, 4000, now(), '2025-05-10 10:00+00'),
  ('f2000000-0000-4000-8000-000000000021', 'gift', 0, 0, 'gift:m5', 'trial_days', 5, 1500, now(), '2025-05-10 10:00+00'),
  -- 01:00 on 1 July 2024 in Baghdad opens the year; mid-June 2024 is before it.
  ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:m6', 'month_days', 1, 300, now(), '2024-06-30 22:00+00'),
  ('f2000000-0000-4000-8000-000000000002', 'gift', 0, 0, 'gift:m7', 'month_days', 1, 300, now(), '2024-06-15 10:00+00');
INSERT INTO public.wallet_topup_requests (tenant_id, amount_iqd, outcome, credited_iqd, decided_at) VALUES
  ('f2000000-0000-4000-8000-000000000002', 10000, 'approved', 12000, '2025-05-02 10:00+00'),
  ('f2000000-0000-4000-8000-000000000002', 5000, 'approved', 5500, '2025-04-30 21:30+00'),
  ('f2000000-0000-4000-8000-000000000002', 10000, 'approved', 8000, '2025-05-03 10:00+00'),
  ('f2000000-0000-4000-8000-000000000002', 10000, 'approved', 10000, '2025-05-04 10:00+00'),
  ('f2000000-0000-4000-8000-000000000002', 10000, 'rejected', NULL, '2025-05-05 10:00+00'),
  ('f2000000-0000-4000-8000-000000000020', 10000, 'approved', 15000, '2025-05-06 10:00+00');

DO $$
DECLARE
  r jsonb := public.admin_given_away_months('2025-06-15 12:00+03');
  m jsonb := r->'months';
  apr jsonb; may jsonb; jul jsonb; jun jsonb;
BEGIN
  PERFORM pg_temp.check(jsonb_array_length(m) = 12 AND m->0->>'month' = '2024-07' AND m->11->>'month' = '2025-06',
    'twelve months, oldest first, ending with the month asked for: ' || m::text);
  SELECT x INTO apr FROM jsonb_array_elements(m) x WHERE x->>'month' = '2025-04';
  SELECT x INTO may FROM jsonb_array_elements(m) x WHERE x->>'month' = '2025-05';
  SELECT x INTO jul FROM jsonb_array_elements(m) x WHERE x->>'month' = '2024-07';
  SELECT x INTO jun FROM jsonb_array_elements(m) x WHERE x->>'month' = '2025-06';
  PERFORM pg_temp.check((apr->>'gifts')::int = 1 AND (apr->>'free_days')::int = 3 AND (apr->>'free_days_worth_iqd')::int = 900
                        AND (apr->>'above_receipt_count')::int = 0 AND (apr->>'above_receipt_iqd')::int = 0,
    'April in Baghdad: one gift, the receipt decided at 00:30 on 1 May is May''s: ' || apr::text);
  PERFORM pg_temp.check((may->>'gifts')::int = 2 AND (may->>'free_days')::int = 40 AND (may->>'free_days_worth_iqd')::int = 38000
                        AND (may->>'above_receipt_count')::int = 2 AND (may->>'above_receipt_iqd')::int = 2500,
    'May in Baghdad: customer gifts only, credit above receipts only: ' || may::text);
  PERFORM pg_temp.check((jul->>'gifts')::int = 1 AND (jul->>'free_days_worth_iqd')::int = 300, 'the year opens on 1 July in Baghdad: ' || jul::text);
  PERFORM pg_temp.check((jun->>'gifts')::int = 0 AND (jun->>'free_days')::int = 0 AND (jun->>'above_receipt_iqd')::int = 0, 'an empty month is zeros: ' || jun::text);
  -- Fees owed now: T3's debt; the demo store's and the lead store's are not counted.
  PERFORM pg_temp.check((r->>'owed_now_iqd')::int = 2000 AND (r->>'owed_shops')::int = 1, 'fees shops owe now: ' || r::text);
END $$;

-- ---------------------------------------------------------------------------
-- 8. The Give tab.
DO $$
DECLARE
  d jsonb := public.admin_gift_desk(301);
  s jsonb := d->'shop';
  newest jsonb;
BEGIN
  PERFORM pg_temp.check(d->>'searched' = '301' AND s->>'tenant_id' = 'f2000000-0000-4000-8000-000000000001'
                        AND s->>'business_name' = 'T1' AND s->>'status' = 'trial' AND s->>'paused' = 'false'
                        AND (s->>'price_iqd')::int = 35000 AND (s->>'balance_iqd')::int = 1500
                        AND (s->>'trial_ends_at')::timestamptz = (SELECT trial_ends_at FROM public.tenants WHERE id = 'f2000000-0000-4000-8000-000000000001')
                        AND s->>'sub_status' = 'trialing' AND s->>'lock_reason' IS NULL,
    'the shop by its number, with its price and what it holds: ' || s::text);
  PERFORM pg_temp.check(jsonb_array_length(s->'gifts') = 2, 'the shop''s gifts: ' || (s->'gifts')::text);
  newest := s->'gifts'->0;
  PERFORM pg_temp.check(newest->>'kind' = 'trial_days' AND (newest->>'days')::int = 6 AND (newest->>'worth_iqd')::int = 7000
                        AND newest->>'reason' = 'Owner asked for more time' AND newest->>'actor_email' = 's@fermi.test'
                        AND newest->>'created_by' = 'e1000000-0000-4000-8000-000000000001',
    'newest first, with the staff reason from the staff log: ' || newest::text);
  PERFORM pg_temp.check(s->'gifts'->1->>'reason' IS NULL, 'a gift with no readable step has no reason');

  d := public.admin_gift_desk(322);
  PERFORM pg_temp.check(d->'shop'->>'status' = 'active' AND d->'shop'->>'paused' = 'true',
    'a paused shop says so, though its status sees through the pause: ' || (d->'shop')::text);
  d := public.admin_gift_desk(303);
  PERFORM pg_temp.check(d->'shop'->>'lock_reason' IS NULL AND d->'shop'->>'sub_status' = 'active',
    'T3 after its free unlock: ' || (d->'shop')::text);

  d := public.admin_gift_desk(999999);
  PERFORM pg_temp.check(d->'shop' = 'null'::jsonb AND d->>'searched' = '999999', 'an unknown number finds no shop: ' || d::text);
  d := public.admin_gift_desk();
  PERFORM pg_temp.check(d->'shop' = 'null'::jsonb AND d->'searched' = 'null'::jsonb, 'no number, no shop');
  PERFORM pg_temp.check(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(d->'recent') x
                                     WHERE x->>'tenant_id' IN ('f2000000-0000-4000-8000-000000000020', 'f2000000-0000-4000-8000-000000000021')),
    'the latest gifts leave out the demo store and leads'' stores');
  PERFORM pg_temp.check(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(d->'recent') WITH ORDINALITY a(x, n)
                                      JOIN jsonb_array_elements(d->'recent') WITH ORDINALITY b(y, k) ON k = n + 1
                                     WHERE (a.x->>'created_at')::timestamptz < (b.y->>'created_at')::timestamptz),
    'the latest gifts come newest first');
  PERFORM pg_temp.check(EXISTS (SELECT 1 FROM jsonb_array_elements(d->'recent') x
                                 WHERE x->>'display_id' = '301' AND x->>'reason' = 'Owner asked for more time'),
    'the latest gifts carry the staff reason');
  PERFORM pg_temp.check(jsonb_array_length(public.admin_gift_desk(NULL, 1)->'recent') = 1
                        AND jsonb_array_length(public.admin_gift_desk(NULL, 0)->'recent') = 1
                        AND jsonb_array_length(public.admin_gift_desk(NULL, 3)->'recent') = 3,
    'the list takes 1 to 100 rows');
END $$;

-- The spy itself works: a credit fires it.
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id)
VALUES ('f2000000-0000-4000-8000-000000000002', 'topup', 1000, 4000, 'spy-check');
SELECT pg_temp.check((SELECT count(*) FROM public.settle_spy) = 1, 'the settle spy did not see a credit');

-- ---------------------------------------------------------------------------
-- 9. The Give tab's prices are the ones each step values its days at. C1's
--    trial becomes growth (pending), though the shop and its subscription
--    say starter.
INSERT INTO public.tenants (id, display_id, business_name, plan, status, trial_ends_at, is_demo, is_prospect, restrictions) VALUES
  ('f2000000-0000-4000-8000-000000000031', 331, 'C1', 'starter', 'trial', now() + interval '2 days', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000032', 332, 'C2', 'starter', 'active', now() - interval '40 days', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000033', 333, 'C3', 'starter', 'active', now() - interval '60 days', false, false, '{}'),
  ('f2000000-0000-4000-8000-000000000034', 334, 'C4', 'starter', 'trial', now() + interval '1 day', false, false, '{}');
INSERT INTO public.subscriptions (tenant_id, plan, pending_plan, status, current_period_start, current_period_end) VALUES
  ('f2000000-0000-4000-8000-000000000031', 'starter', 'growth', 'trialing', now() - interval '12 days', now() + interval '2 days'),
  ('f2000000-0000-4000-8000-000000000032', 'starter', NULL, 'active', now() - interval '20 days', now() + interval '10 days'),
  ('f2000000-0000-4000-8000-000000000033', 'starter', NULL, 'past_due', now() - interval '35 days', now() - interval '5 days'),
  ('f2000000-0000-4000-8000-000000000034', 'starter', NULL, 'trialing', now() - interval '13 days', now() + interval '1 day');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('f2000000-0000-4000-8000-000000000031', 0), ('f2000000-0000-4000-8000-000000000032', 2000),
  ('f2000000-0000-4000-8000-000000000033', 0), ('f2000000-0000-4000-8000-000000000034', 0);

DO $$
DECLARE
  s jsonb := public.admin_gift_desk(331)->'shop';
BEGIN
  PERFORM pg_temp.check(s->'price_by_kind' = '{"trial_days": 25000, "month_days": 9000, "free_unlock": 9000, "paid_month": 9000}'::jsonb
                        AND (s->>'price_iqd')::int = 25000,
    'C1: trial days at the plan the trial becomes, a paid month at the shop''s plan: ' || s::text);
  s := public.admin_gift_desk(332)->'shop';
  PERFORM pg_temp.check(s->'price_by_kind' = '{"trial_days": 9000, "month_days": 9000, "free_unlock": 9000, "paid_month": 9000}'::jsonb
                        AND (s->>'price_iqd')::int = 9000, 'C2: a paid shop''s prices: ' || s::text);
  s := public.admin_gift_desk(301)->'shop';
  PERFORM pg_temp.check((s->'price_by_kind'->>'trial_days')::int = 35000 AND (s->>'price_iqd')::int = 35000,
    'T1: add-ons count in every price: ' || s::text);
END $$;

-- ---------------------------------------------------------------------------
-- 10. Free days while a fee charge or a top-up holds the shop's wallet. Both
--     lock the wallet first, then write a ledger row, whose shop key waits on
--     the tenant row a staff step holds. A step that waited on the wallet
--     would close the circle: a deadlock, with the fee as its victim.
CREATE FUNCTION pg_temp.wait_for(p_pid integer, p_label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE _tries integer := 0;
BEGIN
  WHILE NOT EXISTS (SELECT 1 FROM pg_locks WHERE pid = p_pid AND NOT granted) LOOP
    _tries := _tries + 1;
    IF _tries > 200 THEN RAISE EXCEPTION 'FAIL %: the session never waited', p_label; END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
END $$;

CREATE EXTENSION IF NOT EXISTS dblink;

DO $$
DECLARE
  _conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
      current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
  _steps constant text[] := ARRAY[
      'SELECT public.admin_extend_trial(''f2000000-0000-4000-8000-000000000031'', 1, ''Owner asked for one more day'', ''e1000000-0000-4000-8000-000000000001'')::text',
      'SELECT public.admin_extend_subscription(''f2000000-0000-4000-8000-000000000032'', 1, ''Courier strike on Friday'', ''e1000000-0000-4000-8000-000000000001'')::text',
      'SELECT public.admin_force_unlock(''f2000000-0000-4000-8000-000000000033'', 1, ''Paying tomorrow morning'', ''e1000000-0000-4000-8000-000000000001'')::text',
      'SELECT public.admin_convert_trial(''f2000000-0000-4000-8000-000000000034'', 1, ''Paid one day in cash'', ''e1000000-0000-4000-8000-000000000001'')::text'];
  _step text;
  _fee_pid integer;
  _r jsonb;
  g public.wallet_transactions%ROWTYPE;
BEGIN
  PERFORM dblink_connect('fee', _conn);
  PERFORM dblink_connect('staff', _conn);
  SELECT pid INTO _fee_pid FROM dblink('fee', 'SELECT pg_backend_pid()') AS t(pid integer);
  PERFORM dblink_exec('staff', 'SET lock_timeout = ''3s''');

  -- The fee charge's first step on all four wallets (charge_usage_fee and
  -- admin_topup_wallet: SELECT ... FOR UPDATE on the wallet row).
  PERFORM dblink_exec('fee', 'BEGIN');
  PERFORM * FROM dblink('fee', 'SELECT 1 FROM public.wallet WHERE tenant_id::text LIKE ''f2000000-0000-4000-8000-00000000003_'' FOR UPDATE')
      AS t(x integer);
  FOREACH _step IN ARRAY _steps LOOP
    BEGIN
      SELECT r::jsonb INTO _r FROM dblink('staff', _step) AS t(r text);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'FAIL a free-days step waited on the wallet a fee charge holds (%): %', SQLERRM, _step;
    END;
    PERFORM pg_temp.check(_r->>'success' = 'true', 'a free-days step beside a held wallet: ' || _r::text || ' ' || _step);
  END LOOP;
  PERFORM dblink_exec('fee', 'ROLLBACK');

  -- One day is a day, not days (the shop's fallback text and the console read it).
  SELECT * INTO g FROM public.wallet_transactions WHERE tenant_id = 'f2000000-0000-4000-8000-000000000031' AND type = 'gift';
  PERFORM pg_temp.check(g.description = 'Gift: 1 free trial day' AND g.gift_worth_iqd = 833,
    'C1: one trial day, worth growth''s 25,000 / 30, the plan its trial becomes: ' || to_jsonb(g)::text);
  SELECT * INTO g FROM public.wallet_transactions WHERE tenant_id = 'f2000000-0000-4000-8000-000000000032' AND type = 'gift';
  PERFORM pg_temp.check(g.description = 'Gift: 1 free day on the paid plan' AND g.gift_worth_iqd = 300 AND g.balance_after_iqd = 2000,
    'C2: one free day on the paid plan: ' || to_jsonb(g)::text);
  SELECT * INTO g FROM public.wallet_transactions WHERE tenant_id = 'f2000000-0000-4000-8000-000000000033' AND type = 'gift';
  PERFORM pg_temp.check(g.description = 'Gift: unlocked free for 1 day' AND g.gift_worth_iqd = 300,
    'C3: unlocked free for one day: ' || to_jsonb(g)::text);
  SELECT * INTO g FROM public.wallet_transactions WHERE tenant_id = 'f2000000-0000-4000-8000-000000000034' AND type = 'gift';
  PERFORM pg_temp.check(g.description = 'Gift: trial turned into 1 free paid day' AND g.gift_worth_iqd = 300,
    'C4: a trial turned into one free paid day: ' || to_jsonb(g)::text);

  -- The whole crossing on C2, in live order: the fee holds and spends the
  -- wallet; staff give two days, holding the subscription and shop rows; the
  -- fee's ledger row then waits for the step's shop row, and both commit.
  PERFORM dblink_exec('fee', 'BEGIN');
  PERFORM * FROM dblink('fee', 'SELECT 1 FROM public.wallet WHERE tenant_id = ''f2000000-0000-4000-8000-000000000032'' FOR UPDATE')
      AS t(x integer);
  PERFORM dblink_exec('fee', 'UPDATE public.wallet SET balance_iqd = balance_iqd - 55 WHERE tenant_id = ''f2000000-0000-4000-8000-000000000032''');
  PERFORM dblink_exec('staff', 'BEGIN');
  BEGIN
    SELECT r::jsonb INTO _r FROM dblink('staff',
        'SELECT public.admin_extend_subscription(''f2000000-0000-4000-8000-000000000032'', 2, ''Courier strike, second day'', ''e1000000-0000-4000-8000-000000000001'')::text') AS t(r text);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FAIL the staff step waited on the fee''s wallet: %', SQLERRM;
  END;
  PERFORM pg_temp.check(_r->>'success' = 'true', 'C2: two more days while the fee is open: ' || _r::text);
  PERFORM dblink_send_query('fee', 'INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id) '
      'VALUES (''f2000000-0000-4000-8000-000000000032'', ''charge'', -55, 1945, ''delivered:c2'')');
  PERFORM pg_temp.wait_for(_fee_pid, 'the fee''s ledger row waits for the staff step''s shop row');
  PERFORM dblink_exec('staff', 'COMMIT');
  PERFORM * FROM dblink_get_result('fee') AS t(status text);
  PERFORM * FROM dblink_get_result('fee') AS t(status text);
  PERFORM dblink_exec('fee', 'COMMIT');
  PERFORM dblink_disconnect('fee');
  PERFORM dblink_disconnect('staff');

  PERFORM pg_temp.check(pg_temp.gifts('f2000000-0000-4000-8000-000000000032') = 2
                        AND EXISTS (SELECT 1 FROM public.wallet_transactions WHERE reference_id = 'delivered:c2')
                        AND (SELECT balance_iqd FROM public.wallet WHERE tenant_id = 'f2000000-0000-4000-8000-000000000032') = 1945,
    'C2: the gift and the fee both went through');
  PERFORM pg_temp.check((SELECT balance_after_iqd FROM public.wallet_transactions
                          WHERE tenant_id = 'f2000000-0000-4000-8000-000000000032' AND type = 'gift' AND gift_days = 2) = 2000,
    'C2: the gift row shows the balance as it stood, without the fee still on its way');
END $$;

-- The ledger is read by type and time across shops (Give, Today, Revenue).
SELECT pg_temp.check((SELECT indexdef FROM pg_indexes WHERE indexname = 'idx_wallet_tx_type_created')
                     LIKE '%(type, created_at DESC)', 'the ledger has an index on type and time');
