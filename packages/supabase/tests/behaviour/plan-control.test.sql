-- =============================================================================
-- Plans and prices page (admin app package 6): behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (20261216060100_plan_control)
--   Access: a merchant login can run none of the page's functions; the admin
--     app (service role) can, and every write also needs an active super
--     admin behind it. A merchant reads only its own shop's switches.
--   Saving: a dry run changes nothing and says what each change touches; a
--     save needs a reason, writes every change or none, is refused when the
--     page was showing an older version, and lands in the change log.
--   Prices from the next renewal: a new delivered-order fee is not charged to
--     a shop until its running month ends; a shop whose month starts after
--     the change pays the new fee. The money check reports neither.
--   Tools: moving a tool to a higher plan takes it from the shops below at
--     once (the dry run counts them); a shop trying the tool keeps it until
--     its end date, then the plan decides again.
--   Undo: only the newest batch, only once, back to the old values.
--   Ranges: prices in steps of 250, fees in steps of 5, no cell twice.
--
-- Runs in CI through run.sh: plan-control.fixture.sql, then the whole
-- migration in plan-control.migrations, then the newest definition of each
-- function in plan-control.functions.
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or the first failed check.
-- =============================================================================

\set ON_ERROR_STOP 1

BEGIN;

CREATE TRIGGER trg_orders_charge_delivered
    AFTER INSERT OR UPDATE OF status ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.charge_delivered_order();

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.check(boolean, text) TO PUBLIC;

-- Ali (super admin), a support login, a merchant.
INSERT INTO public.admin_users (user_id, admin_role, is_active, display_name) VALUES
  ('e0000000-0000-4000-8000-000000000001', 'super_admin', true, 'Ali'),
  ('e0000000-0000-4000-8000-000000000002', 'support_staff', true, 'Karrar'),
  ('e0000000-0000-4000-8000-000000000003', 'super_admin', false, 'Old');

INSERT INTO public.plan_limits (plan, base_price_iqd, order_price_iqd, extra_member_price_iqd, max_team_members, max_products,
                                monthly_screenshot_reads, monthly_prime_statements, whatsapp_message_price_iqd,
                                whatsapp_marketing_price_iqd, trial_whatsapp_cap, sort_order) VALUES
  ('starter', 9000, 55, NULL, 1, 50, 10, 4, 30, 80, 200, 1),
  ('growth', 25000, 55, NULL, 3, -1, NULL, NULL, 30, 80, 200, 2),
  ('professional', 89000, 40, 5000, 8, -1, NULL, NULL, 30, 80, 200, 3),
  ('internal', 0, 0, NULL, -1, -1, NULL, NULL, 30, 80, 200, 4);
-- As live: the migration seeded the history from plan_limits before these
-- rows existed here, so seed it the same way now.
INSERT INTO public.plan_price_history (plan, base_price_iqd, order_price_iqd, valid_from)
SELECT plan, base_price_iqd, order_price_iqd, '-infinity' FROM public.plan_limits;

INSERT INTO public.plan_features (feature_key, min_plan) VALUES
  ('offers', 'growth'), ('price.tests', 'professional'), ('orders.pro', 'growth');

-- Shops: S1 Team paying (month began 10 days ago), S2 Team paying (its month
-- begins after the change), S3 Start trial (tools follow Team), S4 Start
-- paying with 3 people and 60 products, S5 Business, D the demo store,
-- X a closed shop.
INSERT INTO public.tenants (id, display_id, business_name, plan, status, is_demo, trial_ends_at) VALUES
  ('a1000000-0000-4000-8000-000000000001', 101, 'S1', 'growth', 'active', false, NULL),
  ('a1000000-0000-4000-8000-000000000002', 102, 'S2', 'growth', 'active', false, NULL),
  ('a1000000-0000-4000-8000-000000000003', 103, 'S3', 'starter', 'trial', false, now() + interval '3 days'),
  ('a1000000-0000-4000-8000-000000000004', 104, 'S4', 'starter', 'active', false, NULL),
  ('a1000000-0000-4000-8000-000000000005', 105, 'S5', 'professional', 'active', false, NULL),
  ('a1000000-0000-4000-8000-0000000000dd', 199, 'D', 'growth', 'active', true, NULL),
  ('a1000000-0000-4000-8000-0000000000ee', 198, 'X', 'growth', 'cancelled', false, NULL);
INSERT INTO public.wallet (tenant_id, balance_iqd) SELECT id, 0 FROM public.tenants;
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'growth', 'active', now() - interval '10 days', now() + interval '20 days'),
  ('a1000000-0000-4000-8000-000000000003', 'starter', 'trialing', now() - interval '4 days', now() + interval '3 days'),
  ('a1000000-0000-4000-8000-000000000004', 'starter', 'active', now() - interval '2 days', now() + interval '28 days'),
  ('a1000000-0000-4000-8000-000000000005', 'professional', 'active', now() - interval '5 days', now() + interval '25 days'),
  ('a1000000-0000-4000-8000-0000000000dd', 'growth', 'active', now() - interval '5 days', now() + interval '25 days');
-- S1 paid its month; S4 and S5 are open on free days staff gave.
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, description, reference_id, created_at)
SELECT s.tenant_id, 'charge', -25000, 0, 'Monthly subscription - growth plan',
       'subscription:' || s.id || ':' || to_char(s.current_period_start AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS'), s.current_period_start
  FROM public.subscriptions s WHERE s.tenant_id = 'a1000000-0000-4000-8000-000000000001';
INSERT INTO public.tenant_members (tenant_id, user_id) VALUES
  ('a1000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000001'),
  ('a1000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000002'),
  ('a1000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000003'),
  ('a1000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000011');
INSERT INTO public.products (tenant_id) SELECT 'a1000000-0000-4000-8000-000000000004' FROM generate_series(1, 60);

-- 0. A merchant login runs none of it -------------------------------------------
SET LOCAL ROLE authenticated;
SELECT set_config('test.role', 'authenticated', true);
SELECT set_config('test.uid', 'f0000000-0000-4000-8000-000000000011', true);
DO $$
DECLARE _fn text;
BEGIN
  FOREACH _fn IN ARRAY ARRAY[
      'SELECT public.admin_plan_board()',
      'SELECT public.admin_plan_apply(''e0000000-0000-4000-8000-000000000001'', ''[]'', ''x'', 0, false)',
      'SELECT public.admin_plan_undo(''e0000000-0000-4000-8000-000000000001'', 1, ''x'', false)',
      'SELECT public.admin_feature_override_set(''e0000000-0000-4000-8000-000000000001'', ''a1000000-0000-4000-8000-000000000001'', ''offers'', true, 5, NULL)',
      'SELECT public.admin_feature_override_end(''e0000000-0000-4000-8000-000000000001'', gen_random_uuid())',
      'SELECT public.tenant_has_feature(''a1000000-0000-4000-8000-000000000001'', ''offers'')',
      'SELECT public.plan_order_fee(''a1000000-0000-4000-8000-000000000001'', ''growth'')',
      'SELECT count(*) FROM public.plan_change_log',
      'SELECT count(*) FROM public.shop_feature_overrides',
      'SELECT count(*) FROM public.plan_price_history']
  LOOP
    BEGIN
      EXECUTE _fn;
      RAISE EXCEPTION 'FAIL a merchant login ran: %', _fn;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
END $$;
-- Its own shop's switches: yes. Another shop's: no.
SELECT pg_temp.check((public.my_plan_switches('a1000000-0000-4000-8000-000000000001') -> 'switches' ->> 'offers')::boolean,
  'a merchant reads its own shop''s switches');
DO $$
BEGIN
  PERFORM public.my_plan_switches('a1000000-0000-4000-8000-000000000004');
  RAISE EXCEPTION 'FAIL a merchant read another shop''s switches';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- Everything below runs as the admin app does.
SELECT set_config('test.role', 'service_role', true);
SELECT set_config('test.uid', '', true);
SET LOCAL ROLE service_role;

-- 1. The board ---------------------------------------------------------------------
SELECT pg_temp.check((public.admin_plan_board() ->> 'version')::int = 0, 'a fresh board is version 0');
SELECT pg_temp.check(jsonb_array_length(public.admin_plan_board() -> 'plans') = 3, 'three plans are sold');
SELECT pg_temp.check((SELECT (p ->> 'shops')::int = 2 AND (p ->> 'paying')::int = 1
                        FROM jsonb_array_elements(public.admin_plan_board() -> 'plans') p WHERE p ->> 'plan' = 'growth'),
  'Team: two shops (no demo store, no closed shop), one paying');
SELECT pg_temp.check((SELECT (p ->> 'shops')::int = 1 AND (p ->> 'paying')::int = 0
                        FROM jsonb_array_elements(public.admin_plan_board() -> 'plans') p WHERE p ->> 'plan' = 'professional'),
  'Business: a shop open on free days staff gave is not paying');
SELECT pg_temp.check((SELECT (p ->> 'tools_for')::int = 3
                        FROM jsonb_array_elements(public.admin_plan_board() -> 'plans') p WHERE p ->> 'plan' = 'growth'),
  'a Start trial follows Team''s tools');
SELECT pg_temp.check(jsonb_array_length(public.admin_plan_board() -> 'features') = 3, 'every tool is on the board');
SELECT pg_temp.check(jsonb_array_length(public.admin_plan_board() -> 'shops') = 5, 'shops listed: not demo, not closed');
SELECT pg_temp.check(public.plan_control_actor_ok('e0000000-0000-4000-8000-000000000001')
                     AND NOT public.plan_control_actor_ok('e0000000-0000-4000-8000-000000000002')
                     AND NOT public.plan_control_actor_ok('e0000000-0000-4000-8000-000000000003'),
  'only an active super admin may change plans');
SELECT pg_temp.check((SELECT count(*) FROM public.plan_control_shops()) = 5, 'plan_control_shops leaves the demo and closed shops out');

-- 2. Who may save ----------------------------------------------------------------------
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000002',
    '[{"kind":"limit","plan":"growth","field":"base_price_iqd","value":29000}]', 'New year price', 0, true) ->> 'error' = 'not_super_admin',
  'a support login cannot save');
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000003',
    '[{"kind":"limit","plan":"growth","field":"base_price_iqd","value":29000}]', 'New year price', 0, true) ->> 'error' = 'not_super_admin',
  'a switched-off super admin cannot save');

-- 3. Ranges ----------------------------------------------------------------------------
SELECT pg_temp.check(public.plan_control_field_ok('base_price_iqd', '29000') AND NOT public.plan_control_field_ok('base_price_iqd', '29100')
                     AND public.plan_control_field_ok('order_price_iqd', '70') AND NOT public.plan_control_field_ok('order_price_iqd', '72')
                     AND public.plan_control_field_ok('max_team_members', '-1') AND NOT public.plan_control_field_ok('max_team_members', '0')
                     AND public.plan_control_field_ok('monthly_screenshot_reads', 'null') AND NOT public.plan_control_field_ok('base_price_iqd', 'null')
                     AND NOT public.plan_control_field_ok('trial_days', '7'),
  'each field keeps its range');
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"limit","plan":"growth","field":"base_price_iqd","value":29100}]', NULL, 0, false) ->> 'error' = 'value_out_of_range',
  'a price that is not in steps of 250 is refused');
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"limit","plan":"internal","field":"base_price_iqd","value":1000}]', NULL, 0, false) ->> 'error' = 'plan_not_editable',
  'Internal is not on the page');
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"limit","plan":"growth","field":"trial_days","value":9}]', NULL, 0, false) ->> 'error' = 'value_out_of_range',
  'a field the page does not own is refused');
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"feature","key":"nope","min_plan":"growth"}]', NULL, 0, false) ->> 'error' = 'unknown_feature',
  'an unknown tool is refused');
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"limit","plan":"growth","field":"base_price_iqd","value":29000},{"kind":"limit","plan":"growth","field":"base_price_iqd","value":30000}]',
    NULL, 0, false) ->> 'error' = 'same_cell_twice',
  'one cell cannot change twice in a batch');
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"limit","plan":"growth","field":"base_price_iqd","value":25000}]', 'x y z', 0, false) ->> 'error' = 'no_changes',
  'a cell set to what it holds is no change');

-- 4. Dry run: counts, nothing written ------------------------------------------------
SELECT pg_temp.check((SELECT (c ->> 'shops')::int = 2 AND (c ->> 'paying')::int = 1 AND c ->> 'from' = 'next_renewal'
                             AND (c ->> 'first_renewal')::timestamptz = now() + interval '20 days'
                        FROM jsonb_array_elements(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
                               '[{"kind":"limit","plan":"growth","field":"base_price_iqd","value":29000}]', NULL, 0, false) -> 'changes') c),
  'a Team price change touches 2 shops from the next renewal, first in 20 days');
SELECT pg_temp.check((SELECT (c ->> 'over')::int = 1 AND (c ->> 'shops')::int = 1
                        FROM jsonb_array_elements(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
                               '[{"kind":"limit","plan":"starter","field":"max_team_members","value":2}]', NULL, 0, false) -> 'changes') c),
  'Start down to 2 people: one shop already has 3');
SELECT pg_temp.check((SELECT (c ->> 'over')::int = 1
                        FROM jsonb_array_elements(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
                               '[{"kind":"limit","plan":"starter","field":"max_products","value":40}]', NULL, 0, false) -> 'changes') c),
  'Start down to 40 products: one shop already has 60');
SELECT pg_temp.check((SELECT (c ->> 'lose')::int = 3 AND (c ->> 'gain')::int = 0
                        FROM jsonb_array_elements(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
                               '[{"kind":"feature","key":"offers","min_plan":"professional"}]', NULL, 0, false) -> 'changes') c),
  'offers to Business only: the two Team shops and the trial lose it');
SELECT pg_temp.check((SELECT (c ->> 'gain')::int = 4
                        FROM jsonb_array_elements(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
                               '[{"kind":"feature","key":"price.tests","min_plan":"starter"}]', NULL, 0, false) -> 'changes') c),
  'price tests for everyone: four shops gain it');
SELECT pg_temp.check((SELECT base_price_iqd FROM public.plan_limits WHERE plan = 'growth') = 25000
                     AND (SELECT count(*) FROM public.plan_change_log) = 0,
  'a dry run writes nothing');
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"limit","plan":"growth","field":"base_price_iqd","value":29000}]', ' ', 0, true) ->> 'error' = 'reason_required',
  'a save needs a reason');

-- 5. Save: a new Team price and fee ---------------------------------------------------
SELECT pg_temp.check((public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"limit","plan":"growth","field":"base_price_iqd","value":29000},{"kind":"limit","plan":"growth","field":"order_price_iqd","value":70}]',
    'New year price', 0, true) ->> 'applied')::boolean,
  'Ali saves a new Team price and fee');
SELECT pg_temp.check((SELECT base_price_iqd = 29000 AND order_price_iqd = 70 FROM public.plan_limits WHERE plan = 'growth'),
  'the plan holds the new price and fee');
SELECT pg_temp.check((SELECT count(*) FROM public.plan_price_history WHERE plan = 'growth' AND change_id IS NOT NULL) = 2,
  'each price change is in the price history');
SELECT pg_temp.check((SELECT reason = 'New year price' AND jsonb_array_length(changes) = 2
                             AND changes -> 0 ->> 'old' = '25000' AND changes -> 0 ->> 'new' = '29000'
                        FROM public.plan_change_log WHERE id = 1),
  'the change log keeps the reason, the old and the new value');
SELECT pg_temp.check(public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"limit","plan":"growth","field":"base_price_iqd","value":30000}]', 'From an old tab', 0, true) ->> 'error' = 'stale',
  'a save from a page that shows an older version is refused');

-- 6. The fee waits for the next renewal ---------------------------------------------
SELECT pg_temp.check(public.plan_order_fee('a1000000-0000-4000-8000-000000000001', 'growth') = 55,
  'S1''s month began before the change: it still pays 55');
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end)
VALUES ('a1000000-0000-4000-8000-000000000002', 'growth', 'active', clock_timestamp() + interval '1 second', now() + interval '30 days');
SELECT pg_temp.check(public.plan_order_fee('a1000000-0000-4000-8000-000000000002', 'growth') = 70,
  'S2''s month began after the change: it pays 70');
INSERT INTO public.orders (tenant_id, order_id, status) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'S1-1', 'delivered'),
  ('a1000000-0000-4000-8000-000000000002', 'S2-1', 'delivered');
SELECT pg_temp.check((SELECT balance_iqd FROM public.wallet WHERE tenant_id = 'a1000000-0000-4000-8000-000000000001') = -55
                     AND (SELECT balance_iqd FROM public.wallet WHERE tenant_id = 'a1000000-0000-4000-8000-000000000002') = -70,
  'the delivered-order fee follows each shop''s month');
SELECT pg_temp.check(public.plan_order_fee_was('growth', 55, now()) AND public.plan_order_fee_was('growth', 70, clock_timestamp())
                     AND NOT public.plan_order_fee_was('growth', 100, now()),
  'both fees were Team''s fee this month, 100 never was');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.admin_money_check() -> 'issues') i
                                  WHERE i ->> 'ref' IN ('S1-1', 'S2-1')),
  'the money check finds nothing wrong with either fee');

-- 7. Tools: a move takes effect at once; a shop trying a tool keeps it ---------------
SELECT pg_temp.check(public.tenant_has_feature('a1000000-0000-4000-8000-000000000001', 'offers'), 'S1 has offers on Team');
SELECT pg_temp.check((public.admin_feature_override_set('e0000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000001', 'offers', true, 9, 'keeps it while we decide') ->> 'success')::boolean,
  'Ali lets S1 keep offers for 9 days');
SELECT pg_temp.check((public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"feature","key":"offers","min_plan":"professional"}]', 'Offers is a Business tool', 1, false) -> 'changes' -> 0 ->> 'lose')::int = 2,
  'the dry run does not count a shop that is trying the tool');
SELECT pg_temp.check((public.admin_plan_apply('e0000000-0000-4000-8000-000000000001',
    '[{"kind":"feature","key":"offers","min_plan":"professional"}]', 'Offers is a Business tool', 1, true) ->> 'applied')::boolean,
  'Ali moves offers to Business');
SELECT pg_temp.check(NOT public.tenant_has_feature('a1000000-0000-4000-8000-000000000003', 'offers')
                     AND public.tenant_has_feature('a1000000-0000-4000-8000-000000000005', 'offers'),
  'the Team trial loses offers at once, Business keeps it');
SELECT pg_temp.check(public.tenant_has_feature('a1000000-0000-4000-8000-000000000001', 'offers')
                     AND public.shop_feature_override('a1000000-0000-4000-8000-000000000001', 'offers'),
  'S1 keeps offers while it tries it');
SELECT pg_temp.check((SELECT jsonb_array_length(f -> 'overrides') = 1
                        FROM jsonb_array_elements(public.admin_plan_board() -> 'features') f WHERE f ->> 'key' = 'offers'),
  'the board lists the shop trying the tool');
SELECT pg_temp.check((SELECT (s -> 'switches' ->> 'offers')::boolean AND s -> 'trying' -> 0 ->> 'key' = 'offers'
                        FROM (SELECT public.my_plan_switches('a1000000-0000-4000-8000-000000000001') AS s) x),
  'the merchant app sees offers on, and that the shop is trying it');
SELECT pg_temp.check(public.admin_feature_override_set('e0000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000001', 'offers', true, 31, NULL) ->> 'error' = 'days_1_to_30',
  'a try lasts 30 days at most');
SELECT pg_temp.check(public.admin_feature_override_set('e0000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-0000000000dd', 'offers', true, 5, NULL) ->> 'error' = 'demo_store',
  'the demo store never gets a try');
SELECT pg_temp.check(public.admin_feature_override_set('e0000000-0000-4000-8000-000000000002',
    'a1000000-0000-4000-8000-000000000001', 'offers', true, 5, NULL) ->> 'error' = 'not_super_admin',
  'a support login cannot start a try');
-- A second try on the same shop and tool replaces the first.
SELECT public.admin_feature_override_set('e0000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000001', 'offers', true, 3, NULL);
SELECT pg_temp.check((SELECT count(*) FROM public.shop_feature_overrides
                       WHERE tenant_id = 'a1000000-0000-4000-8000-000000000001' AND closed_at IS NULL) = 1,
  'a shop has one open try per tool');
-- The end date passes: the plan decides again.
RESET ROLE;
UPDATE public.shop_feature_overrides SET starts_at = now() - interval '10 days', ends_at = now() - interval '1 minute'
 WHERE tenant_id = 'a1000000-0000-4000-8000-000000000001' AND closed_at IS NULL;
SET LOCAL ROLE service_role;
SELECT pg_temp.check(NOT public.tenant_has_feature('a1000000-0000-4000-8000-000000000001', 'offers')
                     AND NOT (public.my_plan_switches('a1000000-0000-4000-8000-000000000001') -> 'switches' ->> 'offers')::boolean,
  'after the end date S1 follows its plan again');
-- Ending a try early.
SELECT public.admin_feature_override_set('e0000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000004', 'price.tests', true, 7, NULL);
SELECT pg_temp.check(public.tenant_has_feature('a1000000-0000-4000-8000-000000000004', 'price.tests'),
  'a Start shop trying price tests has them');
SELECT pg_temp.check((public.admin_feature_override_end('e0000000-0000-4000-8000-000000000001',
    (SELECT id FROM public.shop_feature_overrides WHERE tenant_id = 'a1000000-0000-4000-8000-000000000004' AND closed_at IS NULL)) ->> 'success')::boolean,
  'Ali ends a try early');
SELECT pg_temp.check(NOT public.tenant_has_feature('a1000000-0000-4000-8000-000000000004', 'price.tests'),
  'the ended try no longer opens the tool');
SELECT pg_temp.check(public.admin_feature_override_end('e0000000-0000-4000-8000-000000000001', gen_random_uuid()) ->> 'error' = 'not_open',
  'ending a try that is not open says so');

-- 8. Undo -----------------------------------------------------------------------------
SELECT pg_temp.check(public.admin_plan_undo('e0000000-0000-4000-8000-000000000001', 1, NULL, false) ->> 'error' = 'not_newest',
  'only the newest batch can be undone');
SELECT pg_temp.check((SELECT (c ->> 'gain')::int = 3
                        FROM jsonb_array_elements(public.admin_plan_undo('e0000000-0000-4000-8000-000000000001', 2, NULL, false) -> 'changes') c),
  'the undo has its own dry run: S1, S2 and the trial get offers back');
SELECT pg_temp.check((public.admin_plan_undo('e0000000-0000-4000-8000-000000000001', 2, NULL, true) ->> 'applied')::boolean,
  'Ali undoes the move');
SELECT pg_temp.check((SELECT min_plan::text FROM public.plan_features WHERE feature_key = 'offers') = 'growth',
  'the undo puts offers back on Team');
SELECT pg_temp.check((SELECT undone_by = 3 FROM public.plan_change_log WHERE id = 2)
                     AND (SELECT undo_of = 2 AND reason = 'Undo of change 2' FROM public.plan_change_log WHERE id = 3),
  'the log links the batch and its undo');
SELECT pg_temp.check(public.admin_plan_undo('e0000000-0000-4000-8000-000000000001', 3, NULL, true) ->> 'error' = 'already_undone',
  'an undo is not undone again');

-- 9. The apps' reads -------------------------------------------------------------------
SELECT pg_temp.check((SELECT public.my_plan_switches('a1000000-0000-4000-8000-000000000004') -> 'needs' ->> 'offers') = 'growth',
  'the merchant app reads the lowest plan that opens each tool');
SELECT pg_temp.check(ARRAY(SELECT x FROM public.tenants_with_feature(ARRAY['a1000000-0000-4000-8000-000000000003',
                                                                      'a1000000-0000-4000-8000-000000000004',
                                                                      'a1000000-0000-4000-8000-000000000005']::uuid[], 'offers') x ORDER BY x)
                     = ARRAY['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000005']::uuid[],
  'a job asks which shops may run a tool: the trial and Business, not Start');

-- 10. Writing one change directly is what the save does --------------------------------
SELECT public.plan_control_write(public.plan_control_effect('{"kind":"limit","plan":"starter","field":"monthly_screenshot_reads","value":null}'), NULL);
SELECT pg_temp.check((SELECT monthly_screenshot_reads IS NULL FROM public.plan_limits WHERE plan = 'starter'),
  'an allowance can be set to no limit');

RESET ROLE;
SELECT 'ALL ASSERTIONS PASSED' AS result;
ROLLBACK;
