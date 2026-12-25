-- Behaviour test for the product tools: «آخر سعر», the cost history and the
-- prices it asks to raise, the products sheet and one product's report. Every
-- check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test: staff read «آخر سعر» and only products.manage sets it, on
-- the shop's own products; every cost change is written down whoever makes it;
-- a rise asks for a new price until the price moves or the merchant keeps it,
-- and a raise that was undone asks again; the sheet saves all rows or none,
-- never over someone else's change, each field by its own right; a price or a
-- cost that is one number for every size moves on all of them; a photo that
-- becomes the main one changes places with it, never over someone else's
-- change; the report counts each order once by how it ended and hides cost from
-- those who may not see it; another shop's member gets nothing.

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
CREATE FUNCTION pg_temp.sheet(p_rows text) RETURNS integer LANGUAGE sql AS $$
    SELECT public.save_product_sheet('00000000-0000-0000-0000-0000000000a1', p_rows::jsonb, 'sheet')
$$;

\set A '00000000-0000-0000-0000-0000000000a1'
\set P '10000000-0000-0000-0000-000000000001'
\set Q '10000000-0000-0000-0000-000000000002'
\set N '10000000-0000-0000-0000-000000000003'
\set S '10000000-0000-0000-0000-000000000004'
\set X '10000000-0000-0000-0000-000000000009'

SELECT set_config('test.uid', '90000000-0000-0000-0000-000000000001', false), set_config('test.member_of', :'A', false),
       set_config('test.rights', 'products.edit,products.manage', false), set_config('test.sees_cost', 'yes', false);
SET ROLE authenticated;

-- 1. «آخر سعر» -------------------------------------------------------------------
INSERT INTO public.product_floor_prices (product_id, tenant_id, price) VALUES (:'P', :'A', 27500);
INSERT INTO public.product_floor_prices (product_id, tenant_id, price) VALUES (:'P', :'A', 27000)
    ON CONFLICT (product_id) DO UPDATE SET price = excluded.price, tenant_id = excluded.tenant_id;
SELECT pg_temp.eq((SELECT price || '/' || set_by FROM public.product_floor_prices), '27000/90000000-0000-0000-0000-000000000001', 'floor saved, with who');
SELECT pg_temp.fails($$INSERT INTO public.product_floor_prices (product_id, tenant_id, price) VALUES ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000a1', 1000)$$, '42501', 'floor on another shop''s product');
SELECT pg_temp.fails($$INSERT INTO public.product_floor_prices (product_id, tenant_id, price) VALUES ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 0)$$, '23514', 'floor of zero');
SELECT pg_temp.fails($$UPDATE public.product_floor_prices SET set_by = NULL$$, '42501', 'the browser cannot say who set it');

-- 2. Costs are written down ----------------------------------------------------------
SELECT pg_temp.eq((SELECT string_agg(coalesce(old_cost::text, '-') || '>' || new_cost, ',' ORDER BY new_cost) FROM public.product_cost_history), '->4000,->4500,->8000,->8000,->8000,->10000', 'one first row for each cost on file');
SELECT pg_temp.fails($$UPDATE public.product_cost_history SET old_cost = 1$$, '42501', 'nobody rewrites the history');
RESET ROLE;
-- The past, so what happens now comes after it.
UPDATE public.product_cost_history SET created_at = now() - interval '200 days';
SET ROLE authenticated;

-- 3. The sheet -----------------------------------------------------------------------
SELECT pg_temp.eq(pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"cost":10000},"now":{"cost":12000}},
    {"id":"10000000-0000-0000-0000-000000000003","was":{"cost":null,"price":15000,"stock":5,"is_visible":true},"now":{"cost":6000,"price":16000,"stock":9,"is_visible":false}}]'), 2, 'sheet: rows saved');
SELECT pg_temp.eq((SELECT price::int || '/' || cost::int || '/' || stock_quantity || '/' || is_visible FROM public.products WHERE id = :'N'), '16000/6000/9/false', 'sheet: every field');
SELECT pg_temp.eq((SELECT quantity_before || '>' || quantity_after || ' ' || notes FROM public.inventory_history), '5>9 sheet', 'sheet: stock through the count, with its history');
SELECT pg_temp.eq((SELECT reason FROM public.product_price_history), 'sheet', 'sheet: the price says why');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"price":30000},"now":{"price":31000}},{"id":"10000000-0000-0000-0000-000000000003","was":{"price":15000},"now":{"price":17000}}]')$$, 'PT409', 'sheet: someone else changed one of them');
SELECT pg_temp.eq((SELECT price::int FROM public.products WHERE id = :'P'), 30000, 'sheet: then nothing is saved');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"price":30000},"now":{"price":0}}]')$$, '22023', 'sheet: price zero');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"price":30000},"now":{"price":null}}]')$$, '22023', 'sheet: no price');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{},"now":{"price":31000}}]')$$, '22023', 'sheet: without the value it had');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"name":"Oud"},"now":{"name":"x"}}]')$$, '22023', 'sheet: a field it does not hold');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000002","was":{"stock":5},"now":{"stock":6}}]')$$, '22023', 'sheet: stock of a product with sizes');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000009","was":{"price":15000},"now":{"price":1}}]')$$, 'P0002', 'sheet: another shop''s product');
-- Sizes that all stand at the product's price and cost move with it, and back.
CREATE FUNCTION pg_temp.sizes() RETURNS text LANGUAGE sql AS $$
    SELECT string_agg(coalesce(price::int::text, '-') || '/' || coalesce(cost::int::text, '-'), ' ' ORDER BY id)
      FROM public.product_variants WHERE product_id = '10000000-0000-0000-0000-000000000004'
$$;
SELECT pg_temp.eq(pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000004","was":{"price":20000,"cost":8000},"now":{"price":22000,"cost":9000}}]'), 1, 'sheet: a product with sizes');
SELECT pg_temp.eq(pg_temp.sizes(), '22000/9000 22000/9000 -/-', 'sheet: its sizes move with it');
SELECT pg_temp.eq(pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000004","was":{"price":22000,"cost":9000},"now":{"price":20000,"cost":8000}}]'), 1, 'sheet: undo with sizes');
SELECT pg_temp.eq(pg_temp.sizes(), '20000/8000 20000/8000 -/-', 'sheet: undo brings the sizes back');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000002","was":{"price":20000},"now":{"price":21000}}]')$$, 'PT409', 'sheet: a size with a price of its own');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000002","was":{"cost":4000},"now":{"cost":4200}}]')$$, 'PT409', 'sheet: a size with a cost of its own');
SELECT set_config('test.rights', 'products.edit', false);
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"price":30000},"now":{"price":31000}}]')$$, '42501', 'sheet: price without products.manage');
SELECT pg_temp.eq(pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"stock":10},"now":{"stock":11}}]'), 1, 'sheet: stock with products.edit');
SELECT set_config('test.rights', 'products.edit,products.manage', false);

-- 4. Which prices to raise -------------------------------------------------------------
-- Oud rose 10,000 > 12,000. Amber had no cost before, so it did not rise.
SELECT pg_temp.eq((SELECT string_agg(product_id || ' ' || old_cost::int || '>' || new_cost::int, ',') FROM public.cost_rises(:'A')), '10000000-0000-0000-0000-000000000001 10000>12000', 'the rise');
SELECT pg_temp.eq(pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"price":30000},"now":{"price":32000}}]'), 1, 'raise the price');
SELECT pg_temp.eq((SELECT count(*) FROM public.cost_rises(:'A')), 0::bigint, 'a raised price is done');
SELECT pg_temp.eq(pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"price":32000},"now":{"price":30000}}]'), 1, 'undo the raise');
SELECT pg_temp.eq((SELECT count(*) FROM public.cost_rises(:'A')), 1::bigint, 'an undone raise asks again');
SELECT pg_temp.eq(public.keep_prices_after_cost_rise(:'A', ARRAY[:'P', :'X']::uuid[]), 1, 'keep the price');
SELECT pg_temp.eq((SELECT count(*) FROM public.cost_rises(:'A')), 0::bigint, 'a kept price is done');
-- A second rise asks from the cost that was accepted.
SELECT pg_temp.eq(pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"cost":12000},"now":{"cost":13000}}]'), 1, 'a second rise');
SELECT pg_temp.eq((SELECT old_cost::int || '>' || new_cost::int FROM public.cost_rises(:'A')), '12000>13000', 'only the new part');
SELECT pg_temp.eq(pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"cost":13000},"now":{"cost":10000}}]'), 1, 'the cost comes back');
SELECT pg_temp.eq((SELECT count(*) FROM public.cost_rises(:'A')), 0::bigint, 'nothing to raise');

-- A received order with the shirt on several lines: one transaction, one time on every row.
BEGIN;
UPDATE public.products SET cost = 8100 WHERE id = :'S';
UPDATE public.products SET cost = 8300 WHERE id = :'S';
UPDATE public.products SET cost = 8200 WHERE id = :'S';
UPDATE public.products SET cost = 8700 WHERE id = :'S';
UPDATE public.products SET cost = 8600 WHERE id = :'S';
COMMIT;
SELECT pg_temp.eq((SELECT old_cost::int || '>' || new_cost::int FROM public.cost_rises(:'A') WHERE product_id = :'S'), '8000>8600', 'the rise starts at the cost before the first line');
SELECT pg_temp.eq((SELECT string_agg(c ->> 'cost', ' ' ORDER BY n) FROM jsonb_array_elements(public.product_report(:'A', :'S', 30) -> 'costs') WITH ORDINALITY AS x(c, n)), '8000 9000 8000 8100 8300 8200 8700 8600', 'the report lists them as written');

-- 4b. Prices changed from the list -------------------------------------------------------
CREATE FUNCTION pg_temp.prices(p_changes text) RETURNS integer LANGUAGE sql AS $$ SELECT public.set_product_prices(p_changes::jsonb, 'list') $$;
SELECT pg_temp.eq(pg_temp.prices('[{"id":"10000000-0000-0000-0000-000000000004","price":25000,"with_sizes":true}]'), 1, 'list: one price for every size');
SELECT pg_temp.eq((SELECT price::int FROM public.products WHERE id = :'S') || ' ' || pg_temp.sizes(), '25000 25000/8000 25000/8000 -/-', 'list: the sizes move with the product');
SELECT pg_temp.eq(pg_temp.prices('[{"id":"10000000-0000-0000-0000-000000000004","price":20000,"expected_price":25000,"with_sizes":true}]'), 1, 'list: undo');
SELECT pg_temp.eq(pg_temp.sizes(), '20000/8000 20000/8000 -/-', 'list: undo brings the sizes back');
SELECT pg_temp.fails($$SELECT pg_temp.prices('[{"id":"10000000-0000-0000-0000-000000000004","price":21000,"expected_price":25000}]')$$, 'PT409', 'list: someone changed the price first');
SELECT pg_temp.fails($$SELECT pg_temp.prices('[{"id":"10000000-0000-0000-0000-000000000002","price":21000,"with_sizes":true}]')$$, 'PT409', 'list: a size with a price of its own');
SELECT pg_temp.eq(pg_temp.prices('[{"id":"10000000-0000-0000-0000-000000000002","price":21000}]'), 1, 'list: a product whose sizes have their own prices');
SELECT pg_temp.eq((SELECT price::int FROM public.product_variants WHERE product_id = :'Q'), 24000, 'list: a size keeps its own price');
SELECT set_config('test.rights', 'products.edit', false);
SELECT pg_temp.eq(pg_temp.prices('[{"id":"10000000-0000-0000-0000-000000000004","price":21000,"expected_price":20000,"with_sizes":true}]'), 1, 'list: staff change one price');
SELECT pg_temp.eq(pg_temp.sizes(), '21000/8000 21000/8000 -/-', 'list: with its sizes');
SELECT pg_temp.fails($$SELECT pg_temp.prices('[{"id":"10000000-0000-0000-0000-000000000004","price":1},{"id":"10000000-0000-0000-0000-000000000002","price":1}]')$$, '42501', 'list: staff do not change many at once');
SELECT set_config('test.rights', '', false);
SELECT pg_temp.fails($$SELECT pg_temp.prices('[{"id":"10000000-0000-0000-0000-000000000004","price":1}]')$$, '42501', 'list: a viewer changes nothing');
SELECT set_config('test.rights', 'products.edit,products.manage', false);
SELECT pg_temp.fails($$SELECT pg_temp.prices('[{"id":"10000000-0000-0000-0000-000000000009","price":1}]')$$, '42501', 'list: another shop''s product');

-- 4c. A photo of the strip becomes the main one ----------------------------------------------
CREATE FUNCTION pg_temp.photos() RETURNS text LANGUAGE sql AS $$
    SELECT p.image_url || ' ' || i.image_url FROM public.products p JOIN public.product_images i ON i.product_id = p.id
$$;
SELECT pg_temp.eq(public.swap_product_main_photo(:'P', '40000000-0000-0000-0000-000000000001', 'front.jpg') ->> 'image_url', 'side.jpg', 'photo: the new main one');
SELECT pg_temp.eq(pg_temp.photos(), 'side.jpg front.jpg', 'photo: they change places');
SELECT pg_temp.fails($$SELECT public.swap_product_main_photo('10000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'front.jpg')$$, 'PT409', 'photo: someone changed the main one first');
SELECT pg_temp.fails($$SELECT public.swap_product_main_photo('10000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', 'side.jpg')$$, 'P0002', 'photo: of another product');
SELECT pg_temp.eq(pg_temp.photos(), 'side.jpg front.jpg', 'photo: then nothing moves');

-- 5. The report ------------------------------------------------------------------------
RESET ROLE;
INSERT INTO public.orders (tenant_id, status, source, items, price, delivery_fee, created_at, is_test, is_return)
SELECT :'A', s.status, 'storefront', jsonb_build_array(jsonb_build_object('product_id', s.pid, 'price', 30000, 'quantity', s.qty)), 30000, 5000,
       now() - (g || ' days')::interval, s.test, s.ret
  FROM (VALUES (:'P', 'delivered', 1, 20, false, false), (:'P', 'rejected', 1, 5, false, false), (:'P', 'cancelled', 1, 3, false, false),
               (:'P', 'no_response', 1, 2, false, false), (:'P', 'in_transit', 1, 1, false, false), (:'P', 'delivered', 2, 1, false, false),
               (:'P', 'delivered', 1, 4, true, false), (:'P', 'delivered', 1, 4, false, true),
               (:'Q', 'delivered', 1, 21, false, false), (:'Q', 'rejected', 1, 1, false, false),
               (:'N', 'delivered', 1, 3, false, false)) s(pid, status, qty, n, test, ret),
       generate_series(1, s.n) g;
INSERT INTO public.offers (id, tenant_id, name, product_ids, starts_at) VALUES
    ('30000000-0000-0000-0000-000000000001', :'A', 'Ten percent', ARRAY[:'P']::uuid[], now() - interval '6 days'),
    ('30000000-0000-0000-0000-000000000002', :'A', 'On another product', ARRAY[:'Q']::uuid[], now() - interval '6 days');
INSERT INTO public.product_activity_log (product_id, tenant_id, action, changes_json, created_at) VALUES
    (:'P', :'A', 'updated', '{"image_url":{"before":"a","after":"b"},"sku":{"before":"1","after":"2"}}', now() - interval '8 days');
SET ROLE authenticated;

CREATE TEMP TABLE report AS SELECT public.product_report(:'A', :'P', 30) AS r;
SELECT pg_temp.eq((SELECT r -> 'outcomes' FROM report), '{"delivered":21,"returned":5,"no_answer":2,"cancelled":3,"open":1}'::jsonb, 'report: how the orders ended, tests and refunds out');
SELECT pg_temp.eq((SELECT (r ->> 'pieces')::int FROM report), 22, 'report: pieces delivered');
SELECT pg_temp.eq((SELECT jsonb_array_length(r -> 'days') FROM report), 44, 'report: 30 days and the two weeks before');
SELECT pg_temp.eq((SELECT sum((d ->> 'orders')::int) FROM report, jsonb_array_elements(r -> 'days') d), 32::bigint, 'report: every order on a day');
SELECT pg_temp.eq((SELECT string_agg((o ->> 'name') || ' ' || (o ->> 'returned') || '/' || (o ->> 'delivered'), ',') FROM report, jsonb_array_elements(r -> 'others') o), 'Musk 1/21', 'report: compared with products that have enough parcels');
SELECT pg_temp.eq((SELECT string_agg(m ->> 'kind', ',' ORDER BY m ->> 'at') FROM report, jsonb_array_elements(r -> 'marks') m), 'photo,offer_on,price,price', 'report: what was changed on this product');
SELECT pg_temp.eq((SELECT jsonb_array_length(r -> 'costs') FROM report), 4, 'report: every cost it had');
SELECT pg_temp.eq((SELECT (r -> 'kept' ->> 'orders')::int FROM report), 21, 'report: what stays, from the delivered ones');
SELECT pg_temp.fails($$SELECT public.product_report('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000009', 30)$$, 'P0002', 'report: another shop''s product');

-- 6. Staff who may not see cost ------------------------------------------------------------
SELECT set_config('test.rights', '', false), set_config('test.sees_cost', '', false);
SELECT pg_temp.eq((SELECT price FROM public.product_floor_prices), 27000, 'staff read the lowest price');
SELECT pg_temp.eq((SELECT count(*) FROM public.product_cost_history), 0::bigint, 'staff do not read costs');
UPDATE public.product_floor_prices SET price = 1;
SELECT pg_temp.eq((SELECT price FROM public.product_floor_prices), 27000, 'staff do not set the lowest price');
SELECT pg_temp.eq((SELECT (r -> 'kept')::text || (r -> 'costs')::text || (r ->> 'can_see_cost') FROM (SELECT public.product_report(:'A', :'P', 30) AS r) x), 'nullnullfalse', 'staff see the report without money');
SELECT pg_temp.fails($$SELECT * FROM public.cost_rises('00000000-0000-0000-0000-0000000000a1')$$, '42501', 'staff: prices to raise');
SELECT pg_temp.fails($$SELECT public.keep_prices_after_cost_rise('00000000-0000-0000-0000-0000000000a1', '{}')$$, '42501', 'staff: keep prices');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"stock":11},"now":{"stock":1}}]')$$, '42501', 'staff: the sheet');

-- 7. Another shop's owner ---------------------------------------------------------------------
SELECT set_config('test.member_of', '00000000-0000-0000-0000-0000000000b2', false), set_config('test.rights', 'products.edit,products.manage', false), set_config('test.sees_cost', 'yes', false);
SELECT pg_temp.eq((SELECT count(*) FROM public.product_floor_prices), 0::bigint, 'other shop: lowest prices');
SELECT pg_temp.eq((SELECT string_agg(new_cost::int::text, ',') FROM public.product_cost_history), '5000', 'other shop: only its own costs');
SELECT pg_temp.fails($$SELECT public.product_report('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', 30)$$, '42501', 'other shop: the report');
SELECT pg_temp.fails($$SELECT * FROM public.cost_rises('00000000-0000-0000-0000-0000000000a1')$$, '42501', 'other shop: prices to raise');
SELECT pg_temp.fails($$SELECT pg_temp.sheet('[{"id":"10000000-0000-0000-0000-000000000001","was":{"price":30000},"now":{"price":1}}]')$$, '42501', 'other shop: the sheet');
RESET ROLE;

-- Nobody signed out may call any of them.
SELECT pg_temp.eq((SELECT bool_or(has_function_privilege('anon', f::regprocedure, 'EXECUTE')) FROM unnest(ARRAY[
    'public.cost_rises(uuid)', 'public.keep_prices_after_cost_rise(uuid,uuid[])', 'public.product_report(uuid,uuid,integer)',
    'public.save_product_sheet(uuid,jsonb,text)']) f), false, 'signed out');
