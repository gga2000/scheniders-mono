-- Behaviour test for a till sale (money audit round 1: PT-1, PT-3, PT-11,
-- PT-18 header), run through till_create_sale itself. billing.test.sql inserts
-- a row that already has its till login, which the till never did.
\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END;
$$;

-- The patches live carries on these functions, then the migration under test.
\ir ../../migrations/20261104011441_orders_stock_taken.sql
DROP FUNCTION pg_temp.patch_fn(text, text[][]);
\ir ../../migrations/20261107144045_till_approval_amount.sql
\ir ../../migrations/20261108222703_security_r7_till_approval_purpose.sql
\ir ../../migrations/20261109230228_security_r8_till_approval_purpose_required.sql
\ir ../../migrations/20261129162226_create_order_keeps_internal_notes.sql
\ir ../../migrations/20261224152000_till_sale_born_as_a_till_sale.sql

CREATE TRIGGER orders_stamp_delivered_at BEFORE INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_stamp_delivered_at();
CREATE TRIGGER orders_snapshot_item_costs BEFORE INSERT OR UPDATE OF status, items, is_return, product_cost, item_unit_costs ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_snapshot_item_costs();
CREATE TRIGGER trg_orders_billing_phase BEFORE INSERT OR UPDATE OF billing_phase ON public.orders FOR EACH ROW EXECUTE FUNCTION public.stamp_order_billing_phase();
CREATE TRIGGER trg_orders_charge_delivered AFTER INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.charge_delivered_order();
CREATE TRIGGER trg_orders_end_trial_at_cap AFTER INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.end_trial_at_order_cap();

-- Shop A pays (wallet 1,000). Shop B is on trial with a cap of 3. Owner O runs both; cashier C sells in A.
INSERT INTO public.plan_limits VALUES ('starter', 55, 3);
INSERT INTO public.tenants (id, plan, status) VALUES
  ('10000000-0000-4000-8000-00000000000a', 'starter', 'active'),
  ('10000000-0000-4000-8000-00000000000b', 'starter', 'trial');
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('10000000-0000-4000-8000-00000000000a', 1000), ('10000000-0000-4000-8000-00000000000b', 0);
INSERT INTO public.user_profiles VALUES
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'Owner', true),
  ('e0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'Cashier', true);
INSERT INTO public.tenant_members VALUES
  ('10000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000001', 'admin', 'active'),
  ('10000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-000000000001', 'employee', 'active'),
  ('10000000-0000-4000-8000-00000000000b', 'a0000000-0000-4000-8000-000000000001', 'admin', 'active');
INSERT INTO public.role_permissions VALUES ('employee', 'till.sell'), ('employee', 'till.discount');
INSERT INTO public.shops (id, tenant_id, name) VALUES
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'Branch A'),
  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-00000000000b', 'Branch B');
INSERT INTO public.till_sessions (id, tenant_id, shop_id, cashier_id, opened_by) VALUES
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', '50000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001'),
  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-00000000000b', '50000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001');
INSERT INTO public.products (id, tenant_id, name, price, cost) VALUES
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'Oud', 25000, 12000),
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-00000000000a', 'Musk', 10000, 4000),
  ('70000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-00000000000b', 'Rose', 10000, 4000);
SELECT set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', false);

CREATE FUNCTION pg_temp.sell(p_id text, p_lines jsonb, p_payments jsonb, p_discount bigint DEFAULT 0) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.till_create_sale('60000000-0000-4000-8000-000000000001',
    jsonb_build_object('client_sale_id', p_id, 'lines', p_lines, 'payments', p_payments, 'discount', p_discount));
$$;
-- The refused sale's detail, or an error when it was not refused that way.
CREATE FUNCTION pg_temp.refused(p_id text, p_lines jsonb, p_payments jsonb, p_label text, p_discount bigint DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_detail text;
BEGIN
  PERFORM pg_temp.sell(p_id, p_lines, p_payments, p_discount);
  RAISE EXCEPTION 'FAIL %: the changed sale was accepted', p_label;
EXCEPTION WHEN unique_violation THEN
  GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_DETAIL;
  IF SQLERRM <> 'sale_already_saved' THEN RAISE EXCEPTION 'FAIL %: %', p_label, SQLERRM; END IF;
  RETURN v_detail::jsonb;
END;
$$;

-- ── 1. A till sale of 45,000 pays no order fee (PT-1) ────────────────────────
CREATE TEMP TABLE s1 AS SELECT pg_temp.sell('11111111-1111-4111-8111-111111111111',
  '[{"product_id":"70000000-0000-4000-8000-000000000001","quantity":1},{"product_id":"70000000-0000-4000-8000-000000000002","quantity":2}]',
  '[{"method":"card","amount":20000},{"method":"cash","amount":25000,"tendered":50000}]') AS r;
SELECT pg_temp.check((SELECT (r->'order'->>'total')::int = 45000 AND (r->>'change')::int = 25000 AND NOT (r->>'replay')::boolean FROM s1), '1 sale saved');
SELECT pg_temp.check((SELECT balance_iqd = 1000 FROM public.wallet WHERE tenant_id = '10000000-0000-4000-8000-00000000000a'), '1 wallet untouched');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.wallet_transactions), '1 no fee written');
SELECT pg_temp.check((SELECT shop_id = '50000000-0000-4000-8000-000000000001' AND till_session_id = '60000000-0000-4000-8000-000000000001'
                             AND entered_by = 'e0000000-0000-4000-8000-000000000001' AND status = 'completed' AND payment_status = 'paid'
                             AND product_cost = 20000 FROM public.orders), '1 shop, login, cashier and cost on the order');
-- ── 2. It has a completion day, so it can count for pay (PT-3) ───────────────
SELECT pg_temp.check((SELECT completed_at = now() OR completed_at > now() - interval '1 minute' FROM public.orders), '2 completed_at stamped');

-- ── 3. The same sale again is a replay; a changed one is refused (PT-11) ─────
SELECT pg_temp.check((SELECT (pg_temp.sell('11111111-1111-4111-8111-111111111111',
  '[{"product_id":"70000000-0000-4000-8000-000000000001","quantity":1},{"product_id":"70000000-0000-4000-8000-000000000002","quantity":2}]',
  '[{"method":"card","amount":20000},{"method":"cash","amount":25000,"tendered":50000}]')->>'replay')::boolean), '3 same sale replays');
SELECT pg_temp.check((SELECT d->>'total' = '45000' AND d->>'order_id' = (SELECT order_id FROM public.orders) FROM (SELECT pg_temp.refused('11111111-1111-4111-8111-111111111111',
  '[{"product_id":"70000000-0000-4000-8000-000000000001","quantity":1},{"product_id":"70000000-0000-4000-8000-000000000002","quantity":3}]',
  '[{"method":"card","amount":20000},{"method":"cash","amount":35000}]', '3 one more bottle') AS d) x), '3 names the saved sale');
SELECT pg_temp.refused('11111111-1111-4111-8111-111111111111',
  '[{"product_id":"70000000-0000-4000-8000-000000000001","quantity":1}]', '[{"method":"cash","amount":25000}]', '3 a line taken out');
SELECT pg_temp.refused('11111111-1111-4111-8111-111111111111',
  '[{"product_id":"70000000-0000-4000-8000-000000000001","quantity":1},{"product_id":"70000000-0000-4000-8000-000000000002","quantity":2}]',
  '[{"method":"cash","amount":45000}]', '3 paid another way');
SELECT pg_temp.refused('11111111-1111-4111-8111-111111111111',
  '[{"product_id":"70000000-0000-4000-8000-000000000001","quantity":1},{"product_id":"70000000-0000-4000-8000-000000000002","quantity":2}]',
  '[{"method":"card","amount":20000},{"method":"cash","amount":24000}]', '3 a discount added', 1000);
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.orders) AND (SELECT sum(amount) = 45000 FROM public.order_payments), '3 one sale, one set of payments');
-- A line cut and a discount: the retry is still a replay, also after the catalog price moved.
SELECT pg_temp.sell('22222222-1111-4111-8111-111111111111', '[{"product_id":"70000000-0000-4000-8000-000000000001","quantity":1,"price":24000},{"product_id":"70000000-0000-4000-8000-000000000002","quantity":1}]',
  '[{"method":"cash","amount":33500}]', 500);
UPDATE public.products SET price = 11000 WHERE id = '70000000-0000-4000-8000-000000000002';
SELECT pg_temp.check((SELECT (pg_temp.sell('22222222-1111-4111-8111-111111111111', '[{"product_id":"70000000-0000-4000-8000-000000000001","quantity":1,"price":24000},{"product_id":"70000000-0000-4000-8000-000000000002","quantity":1}]',
  '[{"method":"cash","amount":33500}]', 500)->>'replay')::boolean), '3 retry with a cut and a discount replays');

-- ── 4. The till header drops a cancelled sale (PT-18) ────────────────────────
SELECT pg_temp.check((SELECT o->'today' = '{"count":2,"total":78500}'::jsonb AND o->'mine' = o->'today'
                        FROM (SELECT public.till_overview('60000000-0000-4000-8000-000000000001') AS o) x), '4 header counts both');
UPDATE public.orders SET status = 'cancelled' WHERE price = 45000;
SELECT pg_temp.check((SELECT o->'today' = '{"count":1,"total":33500}'::jsonb AND o->'mine' = o->'today'
                        FROM (SELECT public.till_overview('60000000-0000-4000-8000-000000000001') AS o) x), '4 cancelled sale leaves it');
SELECT pg_temp.check((SELECT completed_at IS NULL FROM public.orders WHERE price = 45000), '4 no completion day once cancelled');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.wallet_transactions), '4 still no fee movement');

-- ── 5. A till sale never ends a trial (cap 3, two online orders) ─────────────
UPDATE public.user_profiles SET current_tenant_id = '10000000-0000-4000-8000-00000000000b' WHERE id = 'a0000000-0000-4000-8000-000000000001';
INSERT INTO public.orders (tenant_id, order_id, status, price, items) SELECT '10000000-0000-4000-8000-00000000000b', 'T' || g, 'confirmed', 10000, '[]' FROM generate_series(1, 2) g;
SELECT public.till_create_sale('60000000-0000-4000-8000-000000000002', jsonb_build_object('client_sale_id', gen_random_uuid(),
  'lines', '[{"product_id":"70000000-0000-4000-8000-000000000003","quantity":1}]'::jsonb, 'payments', '[{"method":"cash","amount":10000}]'::jsonb)) FROM generate_series(1, 2);
SELECT pg_temp.check((SELECT trial_ends_at IS NULL FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000b'), '5 trial goes on');
INSERT INTO public.orders (tenant_id, order_id, status, price, items) VALUES ('10000000-0000-4000-8000-00000000000b', 'T3', 'confirmed', 10000, '[]');
SELECT pg_temp.check((SELECT trial_ends_at IS NOT NULL FROM public.tenants WHERE id = '10000000-0000-4000-8000-00000000000b'), '5 the third online order still ends it');

-- ── 6. create_order_atomic takes a till login only when it is really one ─────
DO $$
DECLARE
  v jsonb;
  base jsonb := '{"customer_name":"x","phone":"","items":[],"price":1000,"is_shop_order":true,"source":"shop","status":"completed","till_session_id":"60000000-0000-4000-8000-000000000001"}';
BEGIN
  -- Not a completed shop sale: the login is left out (a split copies a till order's row).
  v := public.create_order_atomic(base || '{"status":"confirmed"}', '10000000-0000-4000-8000-00000000000a');
  PERFORM pg_temp.check(v->>'till_session_id' IS NULL AND v->>'shop_id' IS NULL, '6 an open order gets no till login');
  v := public.create_order_atomic(base || '{"is_return":true}', '10000000-0000-4000-8000-00000000000a');
  PERFORM pg_temp.check(v->>'till_session_id' IS NULL, '6 a return gets no till login');
  -- Another shop's login, an ended one, or someone else's device: refused.
  BEGIN
    PERFORM public.create_order_atomic(base, '10000000-0000-4000-8000-00000000000b');
    RAISE EXCEPTION 'FAIL 6 another shop''s login taken';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.till_sessions SET ended_at = now() WHERE id = '60000000-0000-4000-8000-000000000001';
  BEGIN
    PERFORM public.create_order_atomic(base, '10000000-0000-4000-8000-00000000000a');
    RAISE EXCEPTION 'FAIL 6 an ended login taken';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END;
$$;

-- ── 7. completed_at on the other doors ───────────────────────────────────────
INSERT INTO public.orders (id, tenant_id, order_id, status, completed_at, items) VALUES
  ('b0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'S1', 'completed', '2026-01-05T09:00:00Z', '[]'),
  ('b0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-00000000000a', 'S2', 'confirmed', '2026-01-05T09:00:00Z', '[]');
SELECT pg_temp.check((SELECT completed_at = '2026-01-05T09:00:00Z' FROM public.orders WHERE order_id = 'S1'), '7 a given completion day is kept');
SELECT pg_temp.check((SELECT completed_at IS NULL FROM public.orders WHERE order_id = 'S2'), '7 an open order has none');
UPDATE public.orders SET price = 5 WHERE order_id = 'S1';
SELECT pg_temp.check((SELECT completed_at = '2026-01-05T09:00:00Z' FROM public.orders WHERE order_id = 'S1'), '7 an edit does not move it');

SELECT 'till-sale: all checks passed' AS result;
