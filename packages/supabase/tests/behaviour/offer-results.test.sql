-- Behaviour test for the offer results page (/offers/results), run against the
-- newest definitions in packages/supabase/migrations (see run.sh). Every check
-- raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test: an order counts once per offer, by how it ended; tests,
-- returns, merged and deleted orders do not count; kept = paid + delivery -
-- money back - goods - courier - wallet charge on a delivered order, minus the
-- courier on a returned one, nothing on a cancelled or open one; an add-on is
-- judged on its own pieces; a piece with no cost is counted, not guessed; the
-- comparison is with store orders only; cost hides from members who may not
-- see it; another shop's member is refused; a merged order's offers and codes
-- count on the order it was merged into.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.eq(p_got anyelement, p_want anyelement, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;

\set A '00000000-0000-0000-0000-0000000000a1'
\set B '00000000-0000-0000-0000-0000000000b2'
\set P '10000000-0000-0000-0000-000000000001'
\set Q '10000000-0000-0000-0000-000000000002'
\set N '10000000-0000-0000-0000-000000000003'
\set V '20000000-0000-0000-0000-000000000001'
\set O1 '30000000-0000-0000-0000-000000000001'
\set O2 '30000000-0000-0000-0000-000000000002'
\set D1 '40000000-0000-0000-0000-000000000001'

INSERT INTO public.tenants VALUES (:'A'), (:'B');
-- P costs 10,000 (its option V 12,000); Q 4,000; N has no cost on file.
INSERT INTO public.products VALUES (:'P', :'A', 10000), (:'Q', :'A', 4000), (:'N', :'A', 0);
INSERT INTO public.product_variants VALUES (:'V', :'P', NULL, 12000);
INSERT INTO public.offers VALUES (:'O1', :'A', 'Free delivery');

CREATE FUNCTION pg_temp.line(p uuid, price int, qty int DEFAULT 1, extra jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
    SELECT jsonb_build_object('product_id', p, 'price', price, 'quantity', qty) || extra
$$;
CREATE FUNCTION pg_temp.o(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('50000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
CREATE FUNCTION pg_temp.deal(p_id uuid) RETURNS jsonb LANGUAGE sql AS $$
    SELECT jsonb_build_object('offer', jsonb_build_object('source', 'deal', 'id', p_id, 'placement', 'after_order', 'name', 'Second bottle'))
$$;

INSERT INTO public.orders (id, tenant_id, created_at, status, source, items, item_unit_costs, price, delivery_fee, discount_amount) VALUES
  -- 1: free delivery offer, delivered. 30,000 - cost 10,000 - parcel 5,000 - charge 55 = 14,945.
  (pg_temp.o(1), :'A', '2026-12-10 22:30+00', 'completed', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 30000, 0, 0),
  -- 2: the same offer, no parcel or file: the courier is the delivery the shopper would have paid.
  --    50,000 - (12,000 option cost) - 5,000 = 33,000.
  (pg_temp.o(2), :'A', '2026-12-11 08:00+00', 'delivered', 'storefront', jsonb_build_array(pg_temp.line(:'P', 50000, 1, jsonb_build_object('variant_id', :'V'))), NULL, 50000, 0, 0),
  -- 3: the same offer, refused at the door: costs its parcel, 5,000.
  (pg_temp.o(3), :'A', '2026-12-11 09:00+00', 'rejected', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 30000, 0, 0),
  -- 4: the same offer, cancelled; 5: still moving.
  (pg_temp.o(4), :'A', '2026-12-11 10:00+00', 'cancelled', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 30000, 0, 0),
  (pg_temp.o(5), :'A', '2026-12-11 11:00+00', 'in_transit', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 30000, 0, 0),
  -- 6: a code worth 3,000 of the order's 5,000 discount; delivered, cost frozen
  --    at 9,000, courier from the payment file 6,000: 25,000 + 5,000 - 9,000 - 6,000 = 15,000.
  (pg_temp.o(6), :'A', '2026-12-12 08:00+00', 'completed', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), ARRAY[9000], 25000, 5000, 5000),
  -- 7: an older code row with no part of its own reads the whole discount; no
  --    courier known: customer paid 5,000 delivery, courier 5,000. 26,000 - 10,000 = 16,000.
  (pg_temp.o(7), :'A', '2026-12-12 09:00+00', 'completed', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 26000, 5000, 4000),
  -- 8: an after-order piece of Q at 15,000 (two of them): 2 x (15,000 - 4,000) = 22,000 on its own.
  (pg_temp.o(8), :'A', '2026-12-12 10:00+00', 'completed', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000), pg_temp.line(:'Q', 15000, 2, pg_temp.deal(:'D1'))), NULL, 60000, 0, 0),
  -- 9: the same add-on on a refused order brings nothing.
  (pg_temp.o(9), :'A', '2026-12-12 11:00+00', 'rejected', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000), pg_temp.line(:'Q', 15000, 1, pg_temp.deal(:'D1'))), NULL, 45000, 0, 0),
  -- 10: the add-on is a piece with no cost on file.
  (pg_temp.o(10), :'A', '2026-12-12 12:00+00', 'delivered', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000), pg_temp.line(:'N', 15000, 1, pg_temp.deal(:'D1'))), NULL, 45000, 0, 0),
  -- 11: store order with no offer, delivered then refunded in full = returned.
  (pg_temp.o(11), :'A', '2026-12-13 08:00+00', 'completed', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 30000, 0, 0),
  -- 12: store order with no offer, delivered: 30,000 - 10,000 = 20,000.
  (pg_temp.o(12), :'A', '2026-12-13 09:00+00', 'completed', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 30000, 0, 0),
  -- 13: typed in by staff, no offer: not part of the comparison.
  (pg_temp.o(13), :'A', '2026-12-13 10:00+00', 'completed', NULL, jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 30000, 0, 0),
  -- 20: another shop's order.
  (pg_temp.o(20), :'B', '2026-12-11 08:00+00', 'completed', 'storefront', '[]', NULL, 99000, 0, 0),
  -- 21: before the period; 22: on the end bound, which is outside.
  (pg_temp.o(21), :'A', '2026-11-01 08:00+00', 'completed', 'storefront', '[]', NULL, 99000, 0, 0),
  (pg_temp.o(22), :'A', '2026-12-20 00:00+00', 'completed', 'storefront', '[]', NULL, 99000, 0, 0),
  -- 23: items that are not a list must not break the read.
  (pg_temp.o(23), :'A', '2026-12-13 11:00+00', 'new', 'storefront', '{"offer": {}}', NULL, 1000, 0, 0);
UPDATE public.orders SET refund_status = 'refunded', refunded_amount = 30000 WHERE id = pg_temp.o(11);

-- None of these count, although the offer was on every one of them.
INSERT INTO public.orders (id, tenant_id, created_at, status, source, price, is_test, is_return, is_replacement, guide_practice, take_kind, deleted_at, rejection_reason, abandoned_cart_order_id) VALUES
  (pg_temp.o(30), :'A', '2026-12-11 08:00+00', 'completed',        'storefront', 9, true,  false, false, false, NULL,    NULL,  NULL, NULL),
  (pg_temp.o(31), :'A', '2026-12-11 08:00+00', 'completed',        'storefront', 9, false, true,  false, false, NULL,    NULL,  NULL, NULL),
  (pg_temp.o(32), :'A', '2026-12-11 08:00+00', 'completed',        'storefront', 9, false, false, true,  false, NULL,    NULL,  NULL, NULL),
  (pg_temp.o(33), :'A', '2026-12-11 08:00+00', 'completed',        'storefront', 9, false, false, false, true,  NULL,    NULL,  NULL, NULL),
  (pg_temp.o(34), :'A', '2026-12-11 08:00+00', 'completed',        'storefront', 9, false, false, false, false, 'gift',  NULL,  NULL, NULL),
  (pg_temp.o(35), :'A', '2026-12-11 08:00+00', 'completed',        'storefront', 9, false, false, false, false, NULL,    now(), NULL, NULL),
  (pg_temp.o(36), :'A', '2026-12-11 08:00+00', 'cancelled',        'storefront', 9, false, false, false, false, NULL,    NULL,  'duplicate_merged', NULL),
  (pg_temp.o(37), :'A', '2026-12-11 08:00+00', 'pending_checkout', 'storefront', 9, false, false, false, false, NULL,    NULL,  NULL, NULL),
  (pg_temp.o(38), :'A', '2026-12-11 08:00+00', 'completed',        'storefront', 9, false, false, false, false, NULL,    NULL,  NULL, pg_temp.o(1));

INSERT INTO public.order_offers (tenant_id, order_id, offer_id, kind, saved_iqd)
SELECT :'A', pg_temp.o(n), :'O1', 'delivery', 5000 FROM unnest(ARRAY[1, 2, 3, 4, 5, 21, 22, 30, 31, 32, 33, 34, 35, 36, 37, 38]) n;
-- Order 2 also had a price offer the merchant deleted later, in two parts.
INSERT INTO public.order_offers (tenant_id, order_id, offer_id, kind, saved_iqd) VALUES
  (:'A', pg_temp.o(2), :'O2', 'price', 2000), (:'A', pg_temp.o(2), :'O2', 'basket', 1000);
INSERT INTO public.coupon_redemptions (tenant_id, code_lower, phone_normalized, order_id, saved_iqd) VALUES
  (:'A', 'welcome10', '07700000001', pg_temp.o(6), 3000), (:'A', 'welcome10', '07700000002', pg_temp.o(7), NULL);

INSERT INTO public.prime_shipments (tenant_id, order_id, shipment_charge, cancelled_at) VALUES
  (:'A', pg_temp.o(1), 5000, NULL), (:'A', pg_temp.o(1), 5000, now()), (:'A', pg_temp.o(3), 5000, NULL),
  -- A parcel the courier has not priced yet falls through to the next source.
  (:'A', pg_temp.o(2), NULL, NULL);
INSERT INTO public.delivery_imports (id, tenant_id, status, created_at) VALUES
  ('60000000-0000-0000-0000-000000000001', :'A', 'confirmed', '2026-12-14'),
  ('60000000-0000-0000-0000-000000000002', :'A', 'pending',   '2026-12-15'),
  ('60000000-0000-0000-0000-000000000003', :'B', 'confirmed', '2026-12-16');
INSERT INTO public.delivery_import_items (import_id, order_id, pdf_delivery_fee) VALUES
  ('60000000-0000-0000-0000-000000000001', pg_temp.o(6), 6000),
  ('60000000-0000-0000-0000-000000000002', pg_temp.o(6), 1),
  ('60000000-0000-0000-0000-000000000003', pg_temp.o(6), 2);
-- Charged, given back, charged again after the delivery was redone: 55.
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, reference_id, created_at) VALUES
  (:'A', 'charge', -55, 'delivered:' || pg_temp.o(1), '2026-12-14'),
  (:'A', 'refund',  55, 'delivered:' || pg_temp.o(1), '2026-12-14'),
  (:'A', 'charge', -55, 'delivered:' || pg_temp.o(1) || '#1', '2026-12-15'),
  (:'A', 'charge', -99, 'whatsapp:' || pg_temp.o(1), '2026-12-15');

INSERT INTO public.offer_events (tenant_id, source, offer_id, placement, event, created_at) VALUES
  (:'A', 'deal', :'D1', 'after_order', 'shown', '2026-12-12'), (:'A', 'deal', :'D1', 'after_order', 'shown', '2026-12-12'),
  (:'A', 'deal', :'D1', 'after_order', 'taken', '2026-12-12'), (:'A', 'deal', :'D1', 'last_chance', 'shown', '2026-12-12'),
  (:'A', 'deal', :'D1', 'after_order', 'shown', '2026-11-01'), (:'B', 'deal', :'D1', 'after_order', 'shown', '2026-12-12');

-- ── As the shop's owner ──────────────────────────────────────────────
SET test.member_of = '00000000-0000-0000-0000-0000000000a1';
SET test.sees_cost = 'yes';
SET ROLE authenticated;

SELECT public.offer_results(:'A', '2026-12-01', '2026-12-20') AS r \gset
RESET ROLE;
CREATE FUNCTION pg_temp.src(r jsonb, p_kind text, p_id text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT s FROM jsonb_array_elements(r->'sources') s WHERE s->>'kind' = p_kind AND s->>'id' = p_id
$$;

SELECT pg_temp.eq(jsonb_array_length((:'r')::jsonb->'sources'), 4, 'four sources');
SELECT pg_temp.eq(pg_temp.src(:'r', 'offer', :'O1'),
  jsonb_build_object('kind', 'offer', 'id', :'O1', 'name', 'Free delivery', 'orders', 5, 'delivered', 2, 'returned', 1, 'cancelled', 1, 'open', 1,
                     'sales', 80000, 'saved', 10000, 'kept', 14945 + 33000, 'cost_missing', 0), 'free delivery offer');
SELECT pg_temp.eq(pg_temp.src(:'r', 'offer', :'O2'),
  jsonb_build_object('kind', 'offer', 'id', :'O2', 'name', NULL, 'orders', 1, 'delivered', 1, 'returned', 0, 'cancelled', 0, 'open', 0,
                     'sales', 50000, 'saved', 3000, 'kept', 33000, 'cost_missing', 0), 'deleted offer, two parts, one order');
SELECT pg_temp.eq(pg_temp.src(:'r', 'code', 'welcome10'),
  jsonb_build_object('kind', 'code', 'id', 'welcome10', 'name', 'WELCOME10', 'orders', 2, 'delivered', 2, 'returned', 0, 'cancelled', 0, 'open', 0,
                     'sales', 61000, 'saved', 7000, 'kept', 31000, 'cost_missing', 0), 'code');
SELECT pg_temp.eq(pg_temp.src(:'r', 'deal', :'D1'),
  jsonb_build_object('kind', 'deal', 'id', :'D1', 'name', 'Second bottle', 'orders', 3, 'delivered', 2, 'returned', 1, 'cancelled', 0, 'open', 0,
                     'sales', 105000, 'saved', NULL, 'kept', 22000, 'cost_missing', 1), 'after-order add-on');

SELECT pg_temp.eq((:'r')::jsonb->'groups'->'with',
  jsonb_build_object('orders', 10, 'delivered', 6, 'returned', 2, 'cancelled', 1, 'open', 1, 'sales', 246000, 'saved', 20000,
                     'kept', 14945 + 33000 + 31000 + 22000, 'cost_missing', 1,
                     -- Whole orders: 1, 2, 6, 7 and 8 (60,000 - 10,000 - 8,000); order 10 has a piece with no cost.
                     'order_kept', 14945 + 33000 + 31000 + 42000, 'order_kept_count', 5), 'orders with an offer');
SELECT pg_temp.eq((:'r')::jsonb->'groups'->'without',
  jsonb_build_object('orders', 3, 'delivered', 1, 'returned', 1, 'cancelled', 0, 'open', 1, 'sales', 30000, 'saved', 0,
                     -- The refunded order lost its goods: 30,000 - 30,000 - 10,000.
                     'kept', 20000 - 10000, 'cost_missing', 0, 'order_kept', 20000, 'order_kept_count', 1), 'store orders with none');
-- 22:30 UTC on the 10th is 01:30 on the 11th in Baghdad.
SELECT pg_temp.eq((:'r')::jsonb->'daily', '[{"day": "2026-12-11", "with": 5, "without": 0}, {"day": "2026-12-12", "with": 5, "without": 0}, {"day": "2026-12-13", "with": 0, "without": 3}]'::jsonb, 'days');
SELECT pg_temp.eq((SELECT jsonb_agg(e ORDER BY e->>'placement') FROM jsonb_array_elements((:'r')::jsonb->'events') e),
  jsonb_build_array(jsonb_build_object('kind', 'deal', 'id', :'D1', 'placement', 'after_order', 'shown', 2, 'taken', 1),
                    jsonb_build_object('kind', 'deal', 'id', :'D1', 'placement', 'last_chance', 'shown', 1, 'taken', 0)), 'shown and taken');

-- ── One offer opened ─────────────────────────────────────────────────
SET ROLE authenticated;
SELECT public.offer_result_detail(:'A', 'offer', ARRAY[:'O1'], '2026-12-01', '2026-12-20') AS d \gset
SELECT public.offer_result_detail(:'A', 'deal', ARRAY[:'D1'], '2026-12-01', '2026-12-20') AS e \gset
SELECT public.offer_result_detail(:'A', 'code', ARRAY['nope'], '2026-12-01', '2026-12-20') AS n \gset
RESET ROLE;
SELECT pg_temp.eq((:'d')::jsonb, jsonb_build_object(
  'daily', '[{"day": "2026-12-11", "orders": 5}]'::jsonb,
  'orders', jsonb_build_array(
    jsonb_build_object('id', pg_temp.o(5), 'outcome', 'open',      'saved', 5000, 'kept', NULL),
    jsonb_build_object('id', pg_temp.o(4), 'outcome', 'cancelled', 'saved', 5000, 'kept', NULL),
    jsonb_build_object('id', pg_temp.o(3), 'outcome', 'returned',  'saved', 5000, 'kept', 0),
    jsonb_build_object('id', pg_temp.o(2), 'outcome', 'delivered', 'saved', 5000, 'kept', 33000),
    jsonb_build_object('id', pg_temp.o(1), 'outcome', 'delivered', 'saved', 5000, 'kept', 14945))), 'the offer''s own orders');
SELECT pg_temp.eq((:'e')::jsonb->'orders', jsonb_build_array(
    jsonb_build_object('id', pg_temp.o(10), 'outcome', 'delivered', 'saved', NULL, 'kept', NULL),
    jsonb_build_object('id', pg_temp.o(9),  'outcome', 'returned',  'saved', NULL, 'kept', NULL),
    jsonb_build_object('id', pg_temp.o(8),  'outcome', 'delivered', 'saved', NULL, 'kept', 22000)), 'the add-on''s own orders');
SELECT pg_temp.eq((:'n')::jsonb, '{"daily": [], "orders": []}'::jsonb, 'nothing found is empty, not every order');

-- ── Nothing in the period ────────────────────────────────────────────
SET ROLE authenticated;
SELECT public.offer_results(:'A', '2025-01-01', '2025-02-01') AS z \gset
RESET ROLE;
SELECT pg_temp.eq((:'z')::jsonb->'sources', '[]'::jsonb, 'no sources');
SELECT pg_temp.eq(((:'z')::jsonb->'groups'->'with'->>'orders')::int, 0, 'no orders with an offer');
SELECT pg_temp.eq(((:'z')::jsonb->'groups'->'without'->>'kept')::int, 0, 'no orders without');

-- ── A member who may not see cost ────────────────────────────────────
SET test.sees_cost = '';
SET ROLE authenticated;
SELECT public.offer_results(:'A', '2026-12-01', '2026-12-20') AS h \gset
SELECT public.offer_result_detail(:'A', 'offer', ARRAY[:'O1'], '2026-12-01', '2026-12-20') AS i \gset
RESET ROLE;
SELECT pg_temp.eq((:'h')::jsonb->'can_see_cost', 'false'::jsonb, 'cost switch');
SELECT pg_temp.eq((SELECT count(*) FROM jsonb_array_elements((:'h')::jsonb->'sources') s WHERE s->>'kept' IS NOT NULL OR s->>'cost_missing' IS NOT NULL), 0::bigint, 'kept hidden per source');
SELECT pg_temp.eq((SELECT count(*) FROM jsonb_each((:'h')::jsonb->'groups') g WHERE coalesce(g.value->>'kept', g.value->>'order_kept', g.value->>'order_kept_count', g.value->>'cost_missing') IS NOT NULL), 0::bigint, 'kept hidden per group');
SELECT pg_temp.eq((SELECT count(*) FROM jsonb_array_elements((:'i')::jsonb->'orders') s WHERE s->>'kept' IS NOT NULL), 0::bigint, 'kept hidden per order');
SELECT pg_temp.eq((pg_temp.src(:'h', 'offer', :'O1')->>'saved')::int, 10000, 'the discount still shows');

-- ── Who may ask, and what ────────────────────────────────────────────
CREATE FUNCTION pg_temp.refused(p_sql text, p_state text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RAISE EXCEPTION 'FAIL % was allowed', p_label;
EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE <> p_state THEN RAISE; END IF;
END $$;
SET ROLE authenticated;
SELECT pg_temp.refused($$SELECT public.offer_results('00000000-0000-0000-0000-0000000000b2', '2026-12-01', '2026-12-20')$$, '42501', 'another shop''s results');
SELECT pg_temp.refused($$SELECT public.offer_result_detail('00000000-0000-0000-0000-0000000000b2', 'offer', ARRAY['x'], '2026-12-01', '2026-12-20')$$, '42501', 'another shop''s orders');
SELECT pg_temp.refused($$SELECT public.offer_results('00000000-0000-0000-0000-0000000000a1', '2020-01-01', '2026-12-20')$$, '22023', 'a period of years');
SELECT pg_temp.refused($$SELECT public.offer_result_detail('00000000-0000-0000-0000-0000000000a1', 'x', ARRAY['x'], '2026-12-01', '2026-12-20')$$, '22023', 'an unknown kind');
SELECT pg_temp.refused($$SELECT public.offer_result_detail('00000000-0000-0000-0000-0000000000a1', 'offer', '{}', '2026-12-01', '2026-12-20')$$, '22023', 'no ids');
SELECT pg_temp.refused($$SELECT * FROM public.offer_result_money('00000000-0000-0000-0000-0000000000a1', '2026-12-01', '2026-12-20')$$, '42501', 'the money helper');
SELECT pg_temp.refused($$SELECT * FROM public.offer_result_refs('00000000-0000-0000-0000-0000000000a1', '2026-12-01', '2026-12-20')$$, '42501', 'the refs helper');
RESET ROLE;
SET ROLE anon;
SELECT pg_temp.refused($$SELECT public.offer_results('00000000-0000-0000-0000-0000000000a1', '2026-12-01', '2026-12-20')$$, '42501', 'a visitor');
RESET ROLE;

-- ── With the service role's own rights ───────────────────────────────
-- The helpers read what they need, and the page's reads still ask for a
-- member: the service role is not one.
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.eq((SELECT count(*) FROM public.offer_result_money(:'A', '2026-12-01', '2026-12-20')), 14::bigint, 'orders that count, as the service role');
SELECT pg_temp.eq((SELECT count(*) FROM public.offer_result_refs(:'A', '2026-12-01', '2026-12-20') WHERE kind = 'code'), 2::bigint, 'code uses, as the service role');
SET LOCAL test.member_of = '';
SELECT pg_temp.refused($$SELECT public.offer_results('00000000-0000-0000-0000-0000000000a1', '2026-12-01', '2026-12-20')$$, '42501', 'no member, as the service role');
SELECT pg_temp.refused($$SELECT public.offer_result_detail('00000000-0000-0000-0000-0000000000a1', 'code', ARRAY['x'], '2026-12-01', '2026-12-20')$$, '42501', 'no member, one offer');
ROLLBACK;

-- ── Orders merged into one ───────────────────────────────────────────
-- The merge adds the archived order's price to the kept one, so its offers and
-- codes count there: once, however many of the merged orders had them.
\set C '00000000-0000-0000-0000-0000000000c3'
\set O3 '30000000-0000-0000-0000-000000000003'
INSERT INTO public.tenants VALUES (:'C');
INSERT INTO public.offers VALUES (:'O3', :'C', 'Two together');
INSERT INTO public.orders (id, tenant_id, created_at, status, source, items, item_unit_costs, price, rejection_reason) VALUES
  -- 60 is kept: its own 30,000 with nothing on it, 61's 20,000 and 62's 10,000. 60,000 - 25,000 = 35,000.
  (pg_temp.o(60), :'C', '2026-12-11 08:00+00', 'completed', 'storefront', jsonb_build_array(pg_temp.line(:'P', 60000)), ARRAY[25000], 60000, NULL),
  -- 62 went into 61, then 61 into 60. 62 came before the period: its order did not.
  (pg_temp.o(61), :'C', '2026-12-11 07:00+00', 'rejected', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 30000, 'duplicate_merged'),
  (pg_temp.o(62), :'C', '2026-11-30 07:00+00', 'rejected', 'storefront', jsonb_build_array(pg_temp.line(:'P', 10000)), NULL, 10000, 'duplicate_merged'),
  -- 63 was merged into 60 and taken out again: an order of its own, still moving.
  (pg_temp.o(63), :'C', '2026-12-11 06:00+00', 'new', 'storefront', jsonb_build_array(pg_temp.line(:'P', 30000)), NULL, 30000, NULL);
INSERT INTO public.order_merge_log (tenant_id, keep_order_id, archive_order_id, undone_at) VALUES
  (:'C', pg_temp.o(61), pg_temp.o(62), NULL), (:'C', pg_temp.o(60), pg_temp.o(61), NULL), (:'C', pg_temp.o(60), pg_temp.o(63), now());
INSERT INTO public.order_offers (tenant_id, order_id, offer_id, kind, saved_iqd) VALUES
  (:'C', pg_temp.o(61), :'O3', 'basket', 2000), (:'C', pg_temp.o(62), :'O3', 'basket', 1000), (:'C', pg_temp.o(63), :'O3', 'basket', 4000);
INSERT INTO public.coupon_redemptions (tenant_id, code_lower, phone_normalized, order_id, saved_iqd) VALUES
  (:'C', 'sara10', '07700000003', pg_temp.o(61), 2000), (:'C', 'sara10', '07700000003', pg_temp.o(62), 1000);

SET test.member_of = '00000000-0000-0000-0000-0000000000c3';
SET test.sees_cost = 'yes';
SET ROLE authenticated;
SELECT public.offer_results(:'C', '2026-12-01', '2026-12-20') AS m \gset
SELECT public.offer_result_detail(:'C', 'offer', ARRAY[:'O3'], '2026-12-01', '2026-12-20') AS k \gset
RESET ROLE;
SELECT pg_temp.eq(pg_temp.src(:'m', 'offer', :'O3'),
  jsonb_build_object('kind', 'offer', 'id', :'O3', 'name', 'Two together', 'orders', 2, 'delivered', 1, 'returned', 0, 'cancelled', 0, 'open', 1,
                     'sales', 60000, 'saved', 3000, 'kept', 35000, 'cost_missing', 0), 'a merged order''s offer');
SELECT pg_temp.eq(pg_temp.src(:'m', 'code', 'sara10'),
  jsonb_build_object('kind', 'code', 'id', 'sara10', 'name', 'SARA10', 'orders', 1, 'delivered', 1, 'returned', 0, 'cancelled', 0, 'open', 0,
                     'sales', 60000, 'saved', 3000, 'kept', 35000, 'cost_missing', 0), 'a merged order''s code');
SELECT pg_temp.eq(((:'m')::jsonb->'groups'->'with'->>'orders')::int, 2, 'the merged order is one with an offer');
SELECT pg_temp.eq(((:'m')::jsonb->'groups'->'without'->>'orders')::int, 0, 'and not one without');
SELECT pg_temp.eq((:'k')::jsonb->'orders', jsonb_build_array(
    jsonb_build_object('id', pg_temp.o(60), 'outcome', 'delivered', 'saved', 3000, 'kept', 35000),
    jsonb_build_object('id', pg_temp.o(63), 'outcome', 'open', 'saved', 4000, 'kept', NULL)), 'the offer opens the kept order');
