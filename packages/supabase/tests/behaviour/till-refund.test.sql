-- Behaviour test for cash back at the till (security audit round 4, C-10; Ali
-- 25 Dec 2026). Rules under test:
--   only our server calls till_refund, for a till session its user has open;
--   the cashier needs till.refund: without it nothing goes back, PIN or not;
--   a manager's PIN is needed when the shop's rule asks (on by default) or the
--   sale is older than the return days; it covers one refund up to its amount;
--   a manager at the till needs none;
--   the money is what was paid for the pieces, never more than was sold;
--   the pieces go back to stock, to open box, or are written off;
--   a refused refund leaves nothing behind, a retry answers with the first.
\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- Owner O runs the till; cashiers R (may refund) and N (may not) are employees. Shop B is another tenant.
INSERT INTO public.tenants (id, plan, status) VALUES
  ('10000000-0000-4000-8000-00000000000a', 'starter', 'active'), ('10000000-0000-4000-8000-00000000000b', 'starter', 'active');
INSERT INTO public.user_profiles VALUES
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'Owner', true),
  ('e0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'Refunder', true),
  ('e0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-00000000000a', 'Cashier', true);
INSERT INTO public.tenant_members VALUES
  ('10000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000001', 'admin', 'active'),
  ('10000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-000000000001', 'employee', 'active'),
  ('10000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-000000000002', 'employee', 'active');
INSERT INTO public.role_permissions VALUES ('employee', 'till.sell'), ('admin', 'till.refund');
INSERT INTO public.user_permissions VALUES ('10000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-000000000001', 'till.refund', true);
INSERT INTO public.shops (id, tenant_id, name) VALUES ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'Branch A');
INSERT INTO public.till_settings (tenant_id) VALUES ('10000000-0000-4000-8000-00000000000a');
INSERT INTO public.till_sessions (id, tenant_id, shop_id, cashier_id, opened_by) VALUES
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', '50000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001'),
  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-00000000000a', '50000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001'),
  ('60000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-00000000000a', '50000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001');
INSERT INTO public.products (id, tenant_id, name, price, stock_quantity) VALUES
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'Oud', 25000, 10),
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-00000000000a', 'Musk', 10000, 10);
-- Sale 1: one Oud and two Musk, 5,000 off = 40,000. Sale 2: the same, ten days ago.
-- 3 went out by courier, 4 is another shop's.
INSERT INTO public.orders (id, tenant_id, order_id, sequence_number, customer_name, phone, status, is_shop_order, shop_id, price, discount_amount, items, created_at)
SELECT ('b0000000-0000-4000-8000-00000000000' || n)::uuid,
       CASE WHEN n = 4 THEN '10000000-0000-4000-8000-00000000000b' ELSE '10000000-0000-4000-8000-00000000000a' END::uuid,
       '426122500' || n, n, '', '', CASE WHEN n = 3 THEN 'delivered' ELSE 'completed' END, n <> 3,
       CASE WHEN n <> 3 THEN '50000000-0000-4000-8000-000000000001'::uuid END, 40000, 5000,
       '[{"name":"Oud","price":25000,"quantity":1,"product_id":"70000000-0000-4000-8000-000000000001"},{"name":"Musk","price":10000,"quantity":2,"product_id":"70000000-0000-4000-8000-000000000002"}]',
       now() - CASE WHEN n = 2 THEN interval '10 days' ELSE interval '0' END
  FROM generate_series(1, 4) n;

-- What the refund answers, or the words it was refused with.
CREATE FUNCTION pg_temp.refund(p_session int, p_sale int, p_lines jsonb, p_approval uuid DEFAULT NULL, p_condition text DEFAULT 'sealed',
                               p_request uuid DEFAULT gen_random_uuid(), p_user uuid DEFAULT 'a0000000-0000-4000-8000-000000000001') RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.till_refund(p_user, ('60000000-0000-4000-8000-00000000000' || p_session)::uuid, p_request,
    ('b0000000-0000-4000-8000-00000000000' || p_sale)::uuid, p_lines, p_condition, NULL, p_approval);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('refused', SQLERRM);
END $$;
CREATE FUNCTION pg_temp.approve(p_session int, p_max bigint, p_purpose text DEFAULT 'refund') RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  v := public.till_approve(('60000000-0000-4000-8000-00000000000' || p_session)::uuid, 'a0000000-0000-4000-8000-000000000001', '1234', p_max, p_purpose);
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  RETURN (v->>'approval_id')::uuid;
END $$;

-- ── Who may call it ──────────────────────────────────────────────────────────
SELECT set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', false);
SELECT pg_temp.check(pg_temp.refund(3, 1, '[{"original_line":0,"qty":1}]')->>'refused' = 'till_refund is for the server only', 'a signed-in user is refused inside too');
SELECT pg_temp.check(public.till_refund_rule('60000000-0000-4000-8000-000000000001') = '{"can_refund":true,"is_manager":false,"pin_always":true,"return_days":7}', 'the rule for R');
SELECT pg_temp.check(public.till_refund_rule('60000000-0000-4000-8000-000000000002')->>'can_refund' = 'false', 'the rule for N');
SELECT pg_temp.check(public.till_refund_rule('60000000-0000-4000-8000-000000000003')->>'is_manager' = 'true', 'the rule for the owner');

BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
DO $$
DECLARE one jsonb := '[{"original_line":0,"qty":1}]'; req uuid := gen_random_uuid();
BEGIN
  IF public.till_refund('a0000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', req, 'b0000000-0000-4000-8000-000000000001', one, 'sealed') IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0003', MESSAGE = 'FAIL the default rule let a refund out with no PIN';
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM <> 'needs_manager' THEN RAISE; END IF;
END $$;
ROLLBACK;

SELECT set_config('request.jwt.claims', '{"role":"service_role"}', false);
DO $$
DECLARE
  one jsonb := '[{"original_line":0,"qty":1}]'; musk jsonb := '[{"original_line":1,"qty":1}]';
  r jsonb; ok uuid; req uuid := gen_random_uuid(); o public.orders%ROWTYPE;
BEGIN
  -- ── Refused, and nothing left behind ───────────────────────────────────────
  PERFORM pg_temp.check(pg_temp.refund(2, 1, one, pg_temp.approve(2, 100000))->>'refused' = 'refund_not_allowed', 'N has no till.refund, a PIN does not help');
  PERFORM pg_temp.check(pg_temp.refund(1, 1, one, NULL, 'sealed', gen_random_uuid(), 'e0000000-0000-4000-8000-000000000001')->>'refused' = 'till_locked', 'another login''s till');
  PERFORM pg_temp.check(pg_temp.refund(3, 3, one)->>'refused' = 'sale_not_found', 'a courier order is not a till sale');
  PERFORM pg_temp.check(pg_temp.refund(3, 4, one)->>'refused' = 'sale_not_found', 'another shop''s sale');
  PERFORM pg_temp.check(pg_temp.refund(3, 1, '[{"original_line":1,"qty":3}]')->>'refused' LIKE '%2 left to take back', 'more than was sold');
  PERFORM pg_temp.check(pg_temp.refund(3, 1, '[]')->>'refused' LIKE '%1 to 200 lines', 'no lines');
  PERFORM pg_temp.check(pg_temp.refund(3, 1, one, NULL, 'missing')->>'refused' LIKE 'condition must be%', 'money never goes out for a piece that is not there');
  PERFORM pg_temp.check(pg_temp.refund(1, 1, one, pg_temp.approve(1, 22221))->>'refused' = 'needs_manager', 'an OK for less than the refund');
  PERFORM pg_temp.check(pg_temp.refund(1, 1, one, pg_temp.approve(1, 100000, 'payout'))->>'refused' = 'needs_manager', 'an OK for a pay-out');
  PERFORM pg_temp.check(pg_temp.refund(1, 1, one, pg_temp.approve(3, 100000))->>'refused' = 'needs_manager', 'an OK from another till session');
  PERFORM pg_temp.check((SELECT count(*) = 4 FROM public.orders) AND NOT EXISTS (SELECT 1 FROM public.after_sale_items)
    AND NOT EXISTS (SELECT 1 FROM public.till_events) AND NOT EXISTS (SELECT 1 FROM public.write_requests), 'nothing left behind');

  -- ── R with a manager's PIN: the Oud goes back sealed ───────────────────────
  ok := pg_temp.approve(1, 22222);
  r := pg_temp.refund(1, 1, one, ok, 'sealed', req);
  -- 40,000 paid for 45,000 of goods: 25,000 of it is 22,222.
  PERFORM pg_temp.check((r->>'amount')::int = 22222 AND r->>'replay' = 'false', 'the share that was paid: ' || r::text);
  SELECT * INTO o FROM public.orders WHERE id = (r->>'id')::uuid;
  PERFORM pg_temp.check(o.status = 'refund_delivered' AND o.is_return AND o.is_shop_order AND o.price = -22222 AND o.delivery_fee = 0
    AND o.shop_id = '50000000-0000-4000-8000-000000000001' AND o.till_session_id = '60000000-0000-4000-8000-000000000001'
    AND o.entered_by = 'e0000000-0000-4000-8000-000000000001' AND o.original_order_id = 'b0000000-0000-4000-8000-000000000001', 'the refund order');
  PERFORM pg_temp.check((SELECT stock_quantity = 11 FROM public.products WHERE name = 'Oud'), 'the Oud is on the shelf again');
  PERFORM pg_temp.check((SELECT count(*) = 1 FROM public.till_events WHERE kind = 'refund' AND order_id = o.id AND (data->>'amount')::int = 22222
    AND cashier_id = 'e0000000-0000-4000-8000-000000000001' AND approved_by = 'a0000000-0000-4000-8000-000000000001'), 'the till log names both');
  -- The same request again answers with it, with no OK and no second refund.
  r := pg_temp.refund(1, 1, one, NULL, 'sealed', req);
  PERFORM pg_temp.check((r->>'id')::uuid = o.id AND r->>'replay' = 'true' AND (r->>'amount')::int = 22222, 'a retry');
  PERFORM pg_temp.check((SELECT stock_quantity = 11 FROM public.products WHERE name = 'Oud'), 'a retry moves no stock');
  PERFORM pg_temp.check(pg_temp.refund(1, 1, one, pg_temp.approve(1, 100000))->>'refused' LIKE '%0 left to take back', 'the same Oud twice');
  PERFORM pg_temp.check(pg_temp.refund(1, 1, musk, ok)->>'refused' = 'needs_manager', 'an OK is spent once');

  -- ── The rule switched off: R alone, but not for an old sale ────────────────
  UPDATE public.till_settings SET pin_for_refunds = false;
  r := pg_temp.refund(1, 1, musk, NULL, 'opened_usable');
  PERFORM pg_temp.check((r->>'amount')::int = 8889, 'one of two Musk: ' || r::text);
  PERFORM pg_temp.check((SELECT stock_quantity = 10 AND open_box_quantity = 1 FROM public.products WHERE name = 'Musk'), 'opened goes to open box');
  PERFORM pg_temp.check(pg_temp.refund(1, 2, one)->>'refused' = 'needs_manager', 'ten days old, the shop takes back for seven');
  UPDATE public.till_settings SET return_days = 10;
  PERFORM pg_temp.check(pg_temp.refund(1, 2, one) ? 'id', 'inside the return days');
  PERFORM pg_temp.check(pg_temp.refund(2, 1, musk)->>'refused' = 'refund_not_allowed', 'N still cannot');

  -- ── The owner at the till needs no PIN; broken is written off ──────────────
  UPDATE public.till_settings SET pin_for_refunds = true, return_days = 0;
  r := pg_temp.refund(3, 1, musk, NULL, 'damaged');
  PERFORM pg_temp.check((r->>'amount')::int = 8889, 'the last of sale 1: ' || r::text);
  PERFORM pg_temp.check((SELECT stock_quantity = 10 AND open_box_quantity = 1 FROM public.products WHERE name = 'Musk'), 'damaged goes nowhere');
  PERFORM pg_temp.check((SELECT sum(-price) = 40000 FROM public.orders WHERE original_order_id = 'b0000000-0000-4000-8000-000000000001'), 'all of it back is what was paid, no more');

  -- ── A till left alone is locked ────────────────────────────────────────────
  UPDATE public.till_sessions SET last_seen_at = now() - interval '3 minutes' WHERE id = '60000000-0000-4000-8000-000000000003';
  PERFORM pg_temp.check(pg_temp.refund(3, 2, musk)->>'refused' = 'till_locked', 'two minutes untouched');
  UPDATE public.till_sessions SET last_seen_at = now();
  -- ── A login that was switched off opens no till ────────────────────────────
  UPDATE public.user_profiles SET is_active = false WHERE id = 'a0000000-0000-4000-8000-000000000001';
  PERFORM pg_temp.check(pg_temp.refund(3, 2, musk)->>'refused' = 'till_locked', 'a switched-off login');
  UPDATE public.user_profiles SET is_active = true WHERE id = 'a0000000-0000-4000-8000-000000000001';
END $$;

-- ── What the till lists ──────────────────────────────────────────────────────
SELECT set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', false);
SELECT pg_temp.check((SELECT count(*) FILTER (WHERE (x->>'is_return')::boolean) = 4 AND count(*) FILTER (WHERE NOT (x->>'is_return')::boolean) = 1
  FROM jsonb_array_elements(public.till_sales_today('60000000-0000-4000-8000-000000000001')) x), 'today tells refunds from sales');
SELECT pg_temp.check(public.till_find_sale('60000000-0000-4000-8000-000000000001', '4261225002')->>'is_return' = 'false', 'a receipt lookup too');

-- ── The owner's live card: money given back leaves the drawer like a pay-out ──
-- Four refunds today: 22,222 + 8,889 + 22,222 + 8,889. One sale today, 40,000.
SELECT pg_temp.check((SELECT (x->>'payouts')::int = 62222 AND (x->>'sales')::int = 1 AND (x->>'total')::int = 40000
  FROM jsonb_array_elements(public.shops_live()) x WHERE x->>'name' = 'Branch A'), 'the live card takes refunds off the cash: ' || public.shops_live()::text);

-- ── The same steps with the rights our server has (build plan base rule) ─────
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.check(current_user = 'service_role', 'running as service_role');
SELECT pg_temp.check(public.till_refund_rule('60000000-0000-4000-8000-000000000003')->>'is_manager' = 'true', 'service_role: the rule');
SELECT pg_temp.check(public.till_approve('60000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', '1234', 1000, 'refund')->>'result' = 'ok',
  'service_role: a manager''s OK for a refund');
SELECT pg_temp.check(public.till_approve('60000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000002', '1234', 1000, 'refund')->>'result' = 'not_manager',
  'service_role: a cashier''s PIN is no OK');
SELECT pg_temp.check(jsonb_array_length(public.shops_live()) = 1, 'service_role: the live card');
ROLLBACK;
SELECT 'till-refund: all checks passed' AS result;
