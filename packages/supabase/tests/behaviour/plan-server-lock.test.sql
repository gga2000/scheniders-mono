-- The paid tools' lock in the database (20261224*_plan_tools_server_lock).
\set ON_ERROR_STOP 1
INSERT INTO public.tenants (id, plan, status, is_demo, store_config_v2) VALUES
    ('00000000-0000-0000-0000-000000000001', 'starter', 'active', false, '{"commerce": {}}'),
    ('00000000-0000-0000-0000-000000000002', 'growth', 'active', false, '{"commerce": {}}'),
    ('00000000-0000-0000-0000-000000000003', 'professional', 'active', false, '{"commerce": {}}'),
    ('00000000-0000-0000-0000-000000000004', 'internal', 'active', false, '{"commerce": {}}'),
    ('00000000-0000-0000-0000-000000000005', 'starter', 'trial', false, '{"commerce": {}}'),
    ('00000000-0000-0000-0000-000000000006', 'starter', 'active', true, '{"commerce": {}}');
INSERT INTO public.user_profiles VALUES ('00000000-0000-0000-0000-0000000000aa', 'admin');
INSERT INTO public.price_tests SELECT id, id FROM public.tenants;

-- What a call answers: ok, or the refusal's text.
CREATE FUNCTION public.try(p_shop int, p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_shop text := '00000000-0000-0000-0000-00000000000' || p_shop;
BEGIN
    PERFORM set_config('test.shop', v_shop, true);
    EXECUTE replace(p_sql, '$SHOP', quote_literal(v_shop) || '::uuid');
    RETURN 'ok';
EXCEPTION WHEN raise_exception THEN RETURN SQLERRM;
END $$;
GRANT EXECUTE ON FUNCTION public.try(int, text) TO authenticated, service_role;

-- The calls, and the lowest shop of the list above that may make each.
CREATE TABLE public.calls (name text, q text, tool text, team boolean);
INSERT INTO public.calls VALUES
    ('leaderboard', 'SELECT * FROM public.team_leaderboard(NULL)', 'team.activity', true),
    ('totals', 'SELECT * FROM public.team_period_totals(now() - interval ''1 day'', now())', 'team.activity', true),
    ('rollup', 'SELECT public.team_activity_rollup(now() - interval ''1 day'', now())', 'team.activity', true),
    ('member', 'SELECT public.team_member_activity_rollup(now() - interval ''1 day'', now(), auth.uid())', 'team.activity', true),
    ('season', 'SELECT public.get_dashboard_monthly_sales($SHOP, 3)', 'analytics.pro', false),
    ('goal', 'INSERT INTO public.team_goals (tenant_id) VALUES ($SHOP)', 'team.performance', false),
    ('purchase order', 'INSERT INTO public.purchase_orders (tenant_id) VALUES ($SHOP)', 'stock.pro', false),
    ('chat', 'INSERT INTO public.chat_messages (tenant_id, body) VALUES ($SHOP, ''x'')', 'team.chat', true),
    ('repeating expense', 'INSERT INTO public.expenses (tenant_id, is_recurring) VALUES ($SHOP, true)', 'expenses.pro', true),
    ('bundle', 'UPDATE public.tenants SET store_config_v2 = ''{"commerce": {"bundles": [{"id": "b"}]}}'' WHERE id = $SHOP', 'store.growth', true),
    ('gift', 'UPDATE public.tenants SET store_config_v2 = ''{"commerce": {"free_gift": {"enabled": true}}}'' WHERE id = $SHOP', 'store.growth', true),
    ('redirect', 'UPDATE public.tenants SET store_config_v2 = ''{"redirects": [{"from": "/a"}]}'' WHERE id = $SHOP', 'store.growth', true),
    ('points', 'UPDATE public.tenants SET store_config_v2 = ''{"commerce": {"loyalty": {"enabled": true}}}'' WHERE id = $SHOP', 'loyalty.referrals', false),
    ('referral', 'UPDATE public.tenants SET store_config_v2 = ''{"commerce": {"referral": {"enabled": true}}}'' WHERE id = $SHOP', 'loyalty.referrals', false),
    ('audience', 'UPDATE public.tenants SET store_config_v2 = ''{"segments": [{"id": "s"}]}'' WHERE id = $SHOP', 'store.versions', false),
    ('experiment', 'UPDATE public.tenants SET store_config_v2 = ''{"experiments": [{"status": "running"}]}'' WHERE id = $SHOP', 'store.versions', false),
    ('schedule', 'UPDATE public.tenants SET store_config_v2 = ''{"schedules": [{"id": "s"}]}'' WHERE id = $SHOP', 'store.versions', false);
GRANT SELECT ON public.calls TO authenticated;

CREATE FUNCTION public.check_all(p_locked boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE c record; s int; v_open boolean; v_got text;
BEGIN
    FOR c IN SELECT * FROM public.calls LOOP
        FOR s IN 1..6 LOOP
            v_open := NOT p_locked OR s IN (3, 4, 6) OR (c.team AND s IN (2, 5));
            v_got := public.try(s, c.q);
            ASSERT v_got = CASE WHEN v_open THEN 'ok' ELSE 'plan_locked_' || c.tool END, format('%s, shop %s: %s', c.name, s, v_got);
        END LOOP;
    END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.check_all(boolean) TO authenticated, service_role;

-- 1. Each plan makes exactly the calls its screen opens; a trial is Team,
--    demo and Internal open everything.
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL test.role = 'authenticated';
SELECT public.check_all(true);
ROLLBACK;

-- 2. The switch: off opens every call, on and a broken value lock.
BEGIN;
INSERT INTO public.admin_settings (key, value) VALUES ('plan_server_lock', '{"on": false}');
SET LOCAL ROLE authenticated;
SET LOCAL test.role = 'authenticated';
SELECT public.check_all(false);
ROLLBACK;
BEGIN;
INSERT INTO public.admin_settings (key, value) VALUES ('plan_server_lock', '{"on": true}');
SET LOCAL ROLE authenticated;
SET LOCAL test.role = 'authenticated';
SELECT public.check_all(true);
RESET ROLE;
UPDATE public.admin_settings SET value = '{"on": "no"}';
SET LOCAL ROLE authenticated;
DO $$ BEGIN ASSERT public.try(1, 'SELECT * FROM public.team_leaderboard(NULL)') = 'plan_locked_team.activity'; END $$;
ROLLBACK;

-- 3. The server's own calls and jobs without a token are not asked.
BEGIN;
SET LOCAL test.role = 'service_role';
SET LOCAL ROLE service_role;
SELECT public.check_all(false);
SELECT public.require_plan_feature('00000000-0000-0000-0000-000000000001', 'offers');
SET LOCAL test.shop = '00000000-0000-0000-0000-000000000001';
SELECT * FROM public.team_leaderboard(NULL);
SELECT * FROM public.team_period_totals(now() - interval '1 day', now());
SELECT public.team_activity_rollup(now() - interval '1 day', now());
SELECT public.team_member_activity_rollup(now() - interval '1 day', now(), auth.uid());
SELECT public.get_dashboard_monthly_sales('00000000-0000-0000-0000-000000000001', 3);
-- A test order and stock taken by hand are no orders of the month.
RESET ROLE;
INSERT INTO public.orders (tenant_id, status, price, is_test, take_kind) VALUES
    ('00000000-0000-0000-0000-000000000001', 'new', 50000, false, NULL),
    ('00000000-0000-0000-0000-000000000001', 'new', 50000, true, NULL),
    ('00000000-0000-0000-0000-000000000001', 'new', 50000, false, 'gift');
DO $$ DECLARE v_was integer := (SELECT count(*) FROM public.orders WHERE tenant_id = '00000000-0000-0000-0000-000000000001'); BEGIN
    ASSERT (public.get_dashboard_monthly_sales('00000000-0000-0000-0000-000000000001', 1) #>> '{0,orders}')::integer = v_was - 2, 'test and taken orders counted';
END $$;
SET LOCAL ROLE service_role;
DO $$ BEGIN
    ASSERT public.plan_opens('00000000-0000-0000-0000-000000000001', 'offers');
    ASSERT public.store_paid_tools('{"segments": [1], "commerce": {"loyalty": {"enabled": true}}}') = '{loyalty,segments}';
    ASSERT public.store_paid_tools(NULL) = '{}';
END $$;
ROLLBACK;
BEGIN;
SELECT public.check_all(false);
ROLLBACK;

-- 4. The offer and price test reports refuse a locked shop.
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL test.role = 'authenticated';
DO $$ BEGIN
    ASSERT public.try(1, 'SELECT public.offer_results($SHOP, now() - interval ''1 day'', now())') = 'plan_locked_offers';
    ASSERT public.try(1, 'SELECT public.offer_result_detail($SHOP, ''offer'', ARRAY[''x''], now() - interval ''1 day'', now())') = 'plan_locked_offers';
    ASSERT public.try(2, 'SELECT public.price_test_report($SHOP)') = 'plan_locked_price.tests';
END $$;
ROLLBACK;

-- 5. A tool staff opened for the shop opens here too; either team tool opens the team numbers.
BEGIN;
INSERT INTO public.shop_feature_overrides VALUES ('00000000-0000-0000-0000-000000000001', 'team.performance', true, now() - interval '1 day', now() + interval '1 day', NULL);
SET LOCAL ROLE authenticated;
SET LOCAL test.role = 'authenticated';
DO $$ BEGIN
    ASSERT public.try(1, 'SELECT * FROM public.team_leaderboard(NULL)') = 'ok';
    ASSERT public.try(1, 'INSERT INTO public.team_goals (tenant_id) VALUES ($SHOP)') = 'ok';
END $$;
ROLLBACK;

-- 6. Freeze, never take away: what the store runs keeps running, takes other
--    changes and can be switched off; an order's own chat line, a one-time
--    expense and edits of a repeating one always pass.
BEGIN;
UPDATE public.tenants SET store_config_v2 = '{"commerce": {"loyalty": {"enabled": true}, "bundles": [{"id": "a"}]}}' WHERE id = '00000000-0000-0000-0000-000000000001';
INSERT INTO public.expenses (tenant_id, amount, is_recurring) VALUES ('00000000-0000-0000-0000-000000000001', 1, true);
SET LOCAL ROLE authenticated;
SET LOCAL test.role = 'authenticated';
DO $$ BEGIN
    ASSERT public.try(1, 'UPDATE public.tenants SET store_config_v2 = jsonb_set(store_config_v2, ''{brand_kit}'', ''{"a": 1}'') WHERE id = $SHOP') = 'ok';
    ASSERT public.try(1, 'UPDATE public.tenants SET store_config_v2 = jsonb_set(store_config_v2, ''{commerce,free_gift}'', ''{"enabled": true}'') WHERE id = $SHOP') = 'plan_locked_store.growth';
    ASSERT public.try(1, 'UPDATE public.tenants SET store_config_v2 = ''{"commerce": {}}'' WHERE id = $SHOP') = 'ok';
    ASSERT public.try(1, 'UPDATE public.tenants SET store_config_v2 = ''{"commerce": {"loyalty": {"enabled": true}}}'' WHERE id = $SHOP') = 'plan_locked_loyalty.referrals';
    ASSERT public.try(1, 'UPDATE public.tenants SET store_config_v2 = ''{"commerce": {"loyalty": {"enabled": false}, "bundles": [{"enabled": false}]}, "experiments": [{"status": "draft"}], "segments": []}'' WHERE id = $SHOP') = 'ok';
    ASSERT public.try(1, 'INSERT INTO public.chat_messages (tenant_id, is_system) VALUES ($SHOP, true)') = 'ok';
    ASSERT public.try(1, 'INSERT INTO public.expenses (tenant_id) VALUES ($SHOP)') = 'ok';
    ASSERT public.try(1, 'UPDATE public.expenses SET amount = 2, is_recurring = is_recurring WHERE tenant_id = $SHOP') = 'ok';
    ASSERT public.try(1, 'UPDATE public.expenses SET is_recurring = true WHERE tenant_id = $SHOP') = 'plan_locked_expenses.pro';
    ASSERT public.try(1, 'UPDATE public.expenses SET is_recurring = false WHERE tenant_id = $SHOP') = 'ok';
END $$;
ROLLBACK;

-- 7. Another shop's plan is not told: a person outside it always hears "locked".
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL test.role = 'authenticated';
DO $$ BEGIN
    ASSERT public.try(1, 'SELECT public.require_plan_feature(''00000000-0000-0000-0000-000000000004'', ''offers'')') = 'plan_locked_offers';
    ASSERT public.try(1, 'SELECT public.require_plan_feature(NULL, ''offers'')') = 'plan_locked_offers';
    ASSERT public.try(4, 'SELECT public.require_plan_feature($SHOP, ''offers'')') = 'ok';
END $$;
ROLLBACK;

-- 8. Nobody signed in reads the lock's inner parts.
DO $$ BEGIN
    ASSERT NOT has_function_privilege('authenticated', 'public.plan_opens(uuid, text[])', 'EXECUTE');
    ASSERT NOT has_function_privilege('authenticated', 'public.store_paid_tools(jsonb)', 'EXECUTE');
    ASSERT NOT has_function_privilege('anon', 'public.require_plan_feature(uuid, text[])', 'EXECUTE');
END $$;
SELECT 'plan server lock ok';

-- 9. The months' money follows the person's right in the shop, not the role on
--    their profile: a profile admin without the right sees orders only, and a
--    profile employee with it sees the money.
BEGIN;
INSERT INTO public.orders (tenant_id, status, price, delivered_at) VALUES
    ('00000000-0000-0000-0000-000000000003', 'delivered', 50000, now());
SET LOCAL ROLE authenticated;
SET LOCAL test.role = 'authenticated';
SET LOCAL test.shop = '00000000-0000-0000-0000-000000000003';
SET LOCAL test.money = 'off';
DO $$ DECLARE v jsonb := public.get_dashboard_monthly_sales('00000000-0000-0000-0000-000000000003', 1) -> 0; BEGIN
    ASSERT v -> 'revenue' = 'null', 'months show money without the right';
    ASSERT (v ->> 'orders')::integer = 1, 'months lost the order count';
END $$;
RESET ROLE;
UPDATE public.user_profiles SET role = 'employee';
SET LOCAL ROLE authenticated;
SET LOCAL test.money = 'on';
DO $$ BEGIN
    ASSERT (public.get_dashboard_monthly_sales('00000000-0000-0000-0000-000000000003', 1) #>> '{0,revenue}')::integer = 50000, 'months hide money from someone with the right';
END $$;
ROLLBACK;
