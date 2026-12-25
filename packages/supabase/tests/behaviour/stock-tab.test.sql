-- Behaviour test for the Stock tab: stock_pulse, stock_exit_months and
-- stock_exit_lines. Every check raises on a wrong result, so
-- psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test: a size that ran out keeps its speed (its days count only
-- while it was there), and one the store kept selling past zero counts its days
-- up to the last order; pieces sold by hand are demand; refused, test, practice, taken and opened-piece orders
-- are not demand; every piece that left has one plain reason and the lines add
-- up to the bars; a count that was put right the same month is not a loss; a
-- sold piece that came back broken is broken, not sold; the month turns at
-- midnight in Baghdad; cost only for those who may see it; another shop's
-- member and a member without products.edit get nothing.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.eq(p_got anyelement, p_want anyelement, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;
CREATE FUNCTION pg_temp.fails(p_sql text, p_state text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> p_state THEN RAISE EXCEPTION 'FAIL %: failed with % (%), want %', p_label, SQLSTATE, SQLERRM, p_state; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: went through', p_label;
END $$;

\set A '00000000-0000-0000-0000-0000000000a1'
\set B '00000000-0000-0000-0000-0000000000b1'
\set P '10000000-0000-0000-0000-000000000001'
\set S '10000000-0000-0000-0000-000000000002'
\set O '10000000-0000-0000-0000-000000000003'
\set BOX '10000000-0000-0000-0000-000000000004'
\set N '10000000-0000-0000-0000-000000000005'
\set Z '10000000-0000-0000-0000-000000000006'
\set M '20000000-0000-0000-0000-000000000001'
\set L '20000000-0000-0000-0000-000000000002'

SELECT set_config('test.member_of', :'A', false), set_config('test.rights', 'products.edit,products.manage', false);

-- 1. How it sells ------------------------------------------------------------------
CREATE FUNCTION pg_temp.ord(p_id int, p_days int, p_items jsonb, p_status text DEFAULT 'delivered') RETURNS uuid LANGUAGE sql AS $$
    INSERT INTO public.orders (id, tenant_id, order_id, status, items, created_at)
    VALUES (('30000000-0000-0000-0000-' || lpad(p_id::text, 12, '0'))::uuid, '00000000-0000-0000-0000-0000000000a1', 'A' || p_id, p_status, p_items, now() - make_interval(days => p_days))
    RETURNING id
$$;
SELECT pg_temp.ord(1, 5, jsonb_build_array(jsonb_build_object('product_id', :'P', 'quantity', 3))),
       pg_temp.ord(5, 12, jsonb_build_array(jsonb_build_object('product_id', :'S', 'variant_id', :'L', 'quantity', 4))),
       pg_temp.ord(2, 40, jsonb_build_array(jsonb_build_object('product_id', :'P', 'quantity', 2))),
       pg_temp.ord(3, 2, jsonb_build_array(jsonb_build_object('product_id', :'S', 'variant_id', :'M', 'quantity', 1)), 'confirmed'),
       pg_temp.ord(4, 120, jsonb_build_array(jsonb_build_object('product_id', :'O', 'quantity', 1))),
       pg_temp.ord(6, 40, jsonb_build_array(jsonb_build_object('product_id', :'Z', 'quantity', 2))),
       pg_temp.ord(7, 35, jsonb_build_array(jsonb_build_object('product_id', :'Z', 'quantity', 1))),
       pg_temp.ord(8, 20, jsonb_build_array(jsonb_build_object('product_id', :'Z', 'quantity', 1))),
       pg_temp.ord(9, 10, jsonb_build_array(jsonb_build_object('product_id', :'Z', 'quantity', 1)));
-- None of these is demand.
SELECT pg_temp.ord(10, 1, jsonb_build_array(jsonb_build_object('product_id', :'P', 'quantity', 50)), 'returned'),
       pg_temp.ord(11, 1, jsonb_build_array(jsonb_build_object('product_id', :'P', 'quantity', 50)), 'new'),
       pg_temp.ord(12, 1, jsonb_build_array(jsonb_build_object('product_id', :'P', 'quantity', 50))),
       pg_temp.ord(13, 1, jsonb_build_array(jsonb_build_object('product_id', :'P', 'quantity', 50))),
       pg_temp.ord(14, 1, jsonb_build_array(jsonb_build_object('product_id', :'P', 'quantity', 50))),
       pg_temp.ord(15, 1, jsonb_build_array(jsonb_build_object('product_id', :'P', 'quantity', 50))),
       pg_temp.ord(16, 1, jsonb_build_array(jsonb_build_object('product_id', :'P', 'quantity', 50, 'is_open_box', true)));
UPDATE public.orders SET is_test = true WHERE order_id = 'A12';
UPDATE public.orders SET guide_practice = true WHERE order_id = 'A13';
UPDATE public.orders SET take_kind = 'friend', taken_by = 'Ali' WHERE order_id = 'A14';
UPDATE public.orders SET deleted_at = now() WHERE order_id = 'A15';
-- L was there until its last 4 went, 12 days ago; 10 pieces of M arrived 20 days ago on top of 5.
INSERT INTO public.inventory_ledger (tenant_id, variant_id, delta_stock, reason, created_at) VALUES
    (:'A', :'L', -4, 'trigger:FULFILLED:delivered', now() - interval '12 days'),
    (:'A', :'M', 10, 'manual:received', now() - interval '20 days');
-- Its last 2 went 40 days ago, and the store sold 3 more it did not have.
INSERT INTO public.inventory_ledger (tenant_id, product_id, delta_stock, reason, created_at)
SELECT :'A', :'Z', -pieces, 'trigger:FULFILLED:delivered', now() - make_interval(days => days) FROM (VALUES (2, 40), (1, 35), (1, 20), (1, 10)) went(pieces, days);

CREATE FUNCTION pg_temp.pulse(p_item uuid) RETURNS text LANGUAGE sql AS $$
    SELECT concat_ws('/', sold_30d, sold_90d, (now()::date - last_sold_at::date), (now()::date - last_in_at::date), round(shelf_30d), round(shelf_90d))
      FROM public.stock_pulse('00000000-0000-0000-0000-0000000000a1') WHERE coalesce(variant_id, product_id) = p_item
$$;
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.pulse(:'P'), '3/5/5/30/90', 'perfume: sold, last sale 5 days ago, always there');
SELECT pg_temp.eq(pg_temp.pulse(:'L'), '4/4/12/18/78', 'size L: only the days it was there');
SELECT pg_temp.eq(pg_temp.pulse(:'Z'), '2/5/10/20/80', 'sold past zero: its days run to the last order, not to today');
SELECT pg_temp.eq(pg_temp.pulse(:'M'), '1/1/2/20/30/90', 'size M: came in 20 days ago');
SELECT pg_temp.eq(pg_temp.pulse(:'S'), '5/5/2/20/30/90', 'the shirt is all its sizes');
SELECT pg_temp.eq(pg_temp.pulse(:'O'), '0/0/120/30/90', 'oil: last sold 120 days ago');
SELECT pg_temp.eq(pg_temp.pulse(:'N'), '0/0/7/7', 'made last week: 7 days on the shelf, never sold');
SELECT pg_temp.eq(pg_temp.pulse(:'BOX'), NULL, 'packaging is not for sale');
SELECT pg_temp.eq((SELECT count(*) FROM public.stock_pulse(:'A')), 7::bigint, 'five products and two sizes');
RESET ROLE;
-- Sold in the shop, not through Fermi: the button «sold» on the stock takes it off.
INSERT INTO public.inventory_ledger (tenant_id, product_id, variant_id, delta_stock, reason, created_at) VALUES
    (:'A', :'O', NULL, -2, 'manual:sold', now() - interval '3 days'),
    (:'A', NULL, :'M', -1, 'manual:sold', now() - interval '1 day'),
    (:'A', :'P', NULL, -9, 'manual:damaged', now() - interval '1 day');
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.pulse(:'O'), '2/2/3/30/90', 'oil: sold by hand 3 days ago');
SELECT pg_temp.eq(pg_temp.pulse(:'M'), '2/2/1/20/30/90', 'size M: one more by hand');
SELECT pg_temp.eq(pg_temp.pulse(:'S'), '6/6/1/20/30/90', 'and its shirt');
SELECT pg_temp.eq(pg_temp.pulse(:'P'), '3/5/5/30/90', 'a damaged piece is not a sale');
RESET ROLE;

-- 2. Where the pieces went -----------------------------------------------------------
DELETE FROM public.inventory_ledger;
-- One transaction, as the app writes them: a movement and its note carry the same moment.
BEGIN;
INSERT INTO public.inventory_ledger (tenant_id, product_id, variant_id, order_id, delta_stock, delta_open_box, reason, created_at) VALUES
    (:'A', :'P', NULL, '30000000-0000-0000-0000-000000000001', -3, 0, 'trigger:FULFILLED:delivered', now()),
    (:'A', NULL, :'L', '30000000-0000-0000-0000-000000000001', -4, 0, 'trigger:FULFILLED:delivered', now()),
    (:'A', :'P', NULL, '30000000-0000-0000-0000-000000000014', -2, 0, 'trigger:FULFILLED:completed', now()),
    (:'A', :'P', NULL, NULL, -2, 0, 'manual:damaged', now()),
    (:'A', :'P', NULL, NULL, -1, 0, 'till_tester:open', now()),
    (:'A', NULL, :'M', NULL, -3, 0, 'manual:count', now() - interval '2 seconds'),
    (:'A', NULL, :'M', NULL, 2, 0, 'manual:count', now() - interval '1 second'),
    (:'A', :'O', NULL, NULL, -1, 0, 'manual:other', now()),
    (:'A', :'N', NULL, NULL, 1, 0, 'manual:count', now()),
    -- A returned piece taken in by mistake, then taken back: nothing sold either way.
    (:'A', :'P', NULL, '30000000-0000-0000-0000-000000000001', 1, 0, 'after_sale:restock', now()),
    (:'A', :'P', NULL, '30000000-0000-0000-0000-000000000001', -1, 0, 'after_sale:undo_restock', now()),
    -- Not a way out: arrivals, a piece moved to the opened pile, a reservation, packaging.
    (:'A', :'P', NULL, NULL, 20, 0, 'manual:received', now()),
    (:'A', :'P', NULL, NULL, -1, 1, 'manual:to_open_box', now()),
    (:'A', :'BOX', NULL, NULL, -9, 0, 'manual:damaged', now()),
    (:'B', '10000000-0000-0000-0000-000000000009', NULL, NULL, -7, 0, 'manual:damaged', now()),
    -- An hour before this month began in Baghdad.
    (:'A', :'P', NULL, NULL, -5, 0, 'manual:damaged', (date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad') - interval '1 hour') AT TIME ZONE 'Asia/Baghdad');
INSERT INTO public.inventory_history (product_id, tenant_id, quantity_change, notes, changed_by, created_at) VALUES
    (:'P', :'A', -2, 'fell off the shelf', '90000000-0000-0000-0000-000000000001', now());
INSERT INTO public.till_testers (tenant_id, product_id, opened_by, opened_at) VALUES (:'A', :'P', '90000000-0000-0000-0000-000000000001', now());
-- One of the three perfumes came back broken after the sale.
INSERT INTO public.after_sale_items (tenant_id, order_id, product_id, qty, received_at, received_by, disposition, inspected_note)
VALUES (:'A', '30000000-0000-0000-0000-000000000001', :'P', 1, now(), 'Karrar', 'write_off', 'cracked');
COMMIT;

CREATE FUNCTION pg_temp.months(p_back int) RETURNS text LANGUAGE sql AS $$
    SELECT string_agg(concat_ws(':', kind, pieces, coalesce(cost::text, '-'), coalesce(pieces_without_cost::text, '-')), ' ' ORDER BY kind)
      FROM public.stock_exit_months('00000000-0000-0000-0000-0000000000a1')
     WHERE month = (date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad') - make_interval(months => p_back))::date
$$;
CREATE FUNCTION pg_temp.lines() RETURNS text LANGUAGE sql AS $$
    SELECT string_agg(concat_ws(':', kind, product_name, variant_name, pieces, coalesce(cost::text, '-'), who, note, order_ref), ' | ' ORDER BY kind, product_name, pieces)
      FROM public.stock_exit_lines('00000000-0000-0000-0000-0000000000a1', (now() AT TIME ZONE 'Asia/Baghdad')::date)
$$;
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.months(0), 'broken:3:24000:0 found:1:4000:0 missing:1:7000:0 other:1:0:1 sold:6:52000:0 taken:2:16000:0 tester:1:8000:0', 'this month');
SELECT pg_temp.eq(pg_temp.months(1), 'broken:5:40000:0', 'the month before, by Baghdad''s midnight');
SELECT pg_temp.eq(pg_temp.lines(),
    'broken:Perfume:1:8000:Karrar:cracked:A1 | broken:Perfume:2:16000:Noor:fell off the shelf | found:New one:1:4000 | missing:Shirt:M:1:7000 | other:Oil:1:- | taken:Perfume:2:16000:Ali:A14 | tester:Perfume:1:8000:Noor',
    'each piece with who wrote it and why');
SELECT pg_temp.eq(
    (SELECT sum(pieces) FROM public.stock_exit_lines(:'A', (now() AT TIME ZONE 'Asia/Baghdad')::date)),
    (SELECT sum(pieces) FROM public.stock_exit_months(:'A', 1) WHERE kind <> 'sold'), 'the lines add up to the bar');

-- 3. Who may see what ------------------------------------------------------------------
SELECT set_config('test.rights', 'products.edit', false);
SELECT pg_temp.eq(pg_temp.months(1), 'broken:5:-:-', 'no cost without the right to it');
SELECT pg_temp.eq((SELECT count(cost) FROM public.stock_exit_lines(:'A', (now() AT TIME ZONE 'Asia/Baghdad')::date)), 0::bigint, 'nor on the lines');
SELECT pg_temp.fails($$SELECT * FROM public.stock_exit_months('00000000-0000-0000-0000-0000000000b1')$$, '42501', 'another shop''s months');
SELECT pg_temp.fails($$SELECT * FROM public.stock_exit_lines('00000000-0000-0000-0000-0000000000b1', current_date)$$, '42501', 'another shop''s lines');
SELECT pg_temp.fails($$SELECT * FROM public.stock_pulse('00000000-0000-0000-0000-0000000000b1')$$, '42501', 'another shop''s sales');
SELECT pg_temp.fails($$SELECT * FROM public.stock_pulse(NULL)$$, '42501', 'no shop');
SELECT pg_temp.fails($$SELECT * FROM public.stock_exit_rows('00000000-0000-0000-0000-0000000000a1', now(), now())$$, '42501', 'the raw rows');
SELECT pg_temp.fails($$SELECT * FROM public.stock_exit_months('00000000-0000-0000-0000-0000000000a1', 99)$$, '22023', 'too many months');
SELECT pg_temp.fails($$SELECT * FROM public.stock_exit_lines('00000000-0000-0000-0000-0000000000a1', NULL)$$, '22023', 'no month');
SELECT set_config('test.rights', '', false);
SELECT pg_temp.eq((SELECT count(*) FROM public.stock_pulse(:'A')), 7::bigint, 'any member sees what sells');
SELECT pg_temp.fails($$SELECT * FROM public.stock_exit_months('00000000-0000-0000-0000-0000000000a1')$$, '42501', 'months without products.edit');
RESET ROLE;
SET ROLE anon;
SELECT pg_temp.fails($$SELECT * FROM public.stock_pulse('00000000-0000-0000-0000-0000000000a1')$$, '42501', 'a visitor');
RESET ROLE;
