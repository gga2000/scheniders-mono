-- Behaviour test for «فحص القطعة الأصلية» (20261224235500_piece_check).
--
-- Rules under test:
--   the check needs the numbers written at packing;
--   stickers are made only for the shop's own product with the sticker check,
--   by someone who may edit products; every code is new;
--   a member of the shop learns which product a sticker is of, nobody else;
--   a code answers only for its own shop, however it is typed;
--   sold = out on a live order; a cancelled, deleted or returned one is not;
--   a box number answers only while the switch is on, a sticker always;
--   the answer never names the buyer;
--   checks count phones and times, a reload is one check, a resold piece
--   starts again, and more than ten phones is a copied code;
--   one address brings a piece three new phones a day at most;
--   a product with a piece out that answers is not deleted from the app;
--   the shop sees its own copied codes and nobody else's;
--   the browser reads no table and no server function.

\set ON_ERROR_STOP 1
\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''
\set OUD '''00000000-0000-0000-0000-0000000000c1'''
\set PHONE '''00000000-0000-0000-0000-0000000000c2'''
\set PLAIN '''00000000-0000-0000-0000-0000000000c3'''

INSERT INTO public.tenants VALUES (:A), (:B);
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-0000000000f1');
INSERT INTO public.products (id, tenant_id, name, display_name, size_ml, track_serials, check_by) VALUES
  (:OUD, :A, 'Royal oud oil for men', 'Royal oud', 12, true, 'sticker'),
  (:PHONE, :A, 'Phone', NULL, NULL, true, 'box'),
  (:PLAIN, :A, 'Case', NULL, NULL, true, NULL);
INSERT INTO public.product_variants VALUES ('00000000-0000-0000-0000-0000000000d1', :PHONE, '256 GB');
INSERT INTO public.orders (id, tenant_id, order_id, status, customer_name, phone, created_at) VALUES
  ('00000000-0000-0000-0000-0000000000a1', :A, '4261200001', 'delivered', 'Ahmed', '07701234567', '2026-12-11 22:30+00'),
  ('00000000-0000-0000-0000-0000000000a2', :A, '4261200002', 'confirmed', 'Sara', '07707654321', '2026-12-14 09:00+00');

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.act(p_tenant uuid, p_perms text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('test.tenant', p_tenant::text, false), set_config('test.perms', p_perms, false),
         set_config('test.uid', '00000000-0000-0000-0000-0000000000f1', false);
$$;
-- The code a call is refused with, or 'ok'.
CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END $$;
-- A number written on an order an hour ago, so a check of now comes after it.
CREATE FUNCTION pg_temp.pack(p_order text, p_product uuid, p_serial text, p_ago interval DEFAULT '1 hour', p_variant uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public.order_serials (tenant_id, order_id, product_id, variant_id, serial)
  SELECT o.tenant_id, o.id, p_product, p_variant, p_serial FROM public.orders o WHERE o.order_id = p_order;
  UPDATE public.order_serials SET added_at = now() - p_ago WHERE serial = p_serial AND added_at = now();
END $$;
CREATE FUNCTION pg_temp.state(p_tenant uuid, p_code text, p_visitor text DEFAULT 'v1') RETURNS text LANGUAGE sql AS $$
  SELECT public.piece_by_code(p_tenant, p_code, p_visitor)->>'state'
$$;

-- ---------------------------------------------------------------- switching on
SELECT pg_temp.check(pg_temp.try('UPDATE public.products SET track_serials = false WHERE id = ' || quote_literal(:OUD)) = '23514', 'the check needs the numbers');
SELECT pg_temp.check(pg_temp.try('UPDATE public.products SET check_by = ''other'' WHERE id = ' || quote_literal(:OUD)) = '23514', 'two ways only');

-- -------------------------------------------------------------------- stickers
SELECT pg_temp.act(:A, 'products.edit');
CREATE TEMP TABLE made AS SELECT * FROM public.make_piece_stickers(:A, :OUD, 300) AS code;
SELECT pg_temp.check((SELECT count(DISTINCT code) = 300 AND bool_and(code ~ '^[2-9A-HJ-NP-Z]{10}$') FROM made), 'three hundred new codes');
SELECT pg_temp.check((SELECT count(*) = 300 FROM public.piece_stickers WHERE product_id = :OUD AND made_by = auth.uid()), 'kept with who made them');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.make_piece_stickers(%L, %L, 301)', :A, :OUD)) = '22023', 'not more than 300 at once');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.make_piece_stickers(%L, %L, 1)', :A, :PHONE)) = 'P0002', 'no stickers for a box number');
SELECT pg_temp.act(:A, 'orders.edit');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.make_piece_stickers(%L, %L, 1)', :A, :OUD)) = '42501', 'products.edit makes stickers');
SELECT pg_temp.act(:B, 'products.edit');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.make_piece_stickers(%L, %L, 1)', :A, :OUD)) = '42501', 'another shop makes none here');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.make_piece_stickers(%L, %L, 1)', :B, :OUD)) = 'P0002', 'nor for a product that is not its own');

SELECT code AS sticker FROM made ORDER BY code LIMIT 1 \gset
SELECT code AS second FROM made ORDER BY code OFFSET 1 LIMIT 1 \gset

-- What packing asks before a code goes on a piece.
SELECT pg_temp.check(public.sticker_product(:B, :'sticker') IS NULL, 'another shop has no such sticker');
SELECT pg_temp.check(public.sticker_product(:A, :'sticker') IS NULL, 'and learns nothing about this one''s');
SELECT pg_temp.act(:A, '');
SELECT pg_temp.check(public.sticker_product(:A, lower(:'sticker')) = :OUD, 'the product a sticker was printed for');
SELECT pg_temp.check(public.sticker_product(:A, '35209900176148') IS NULL AND public.sticker_product(:A, 'NEVER12345') IS NULL AND public.sticker_product(:A, NULL) IS NULL, 'any other number is no sticker');

-- ------------------------------------------------------------------ the answer
SELECT pg_temp.check(pg_temp.state(:A, 'NEVER12345') = 'unknown', 'a code the shop never made');
SELECT pg_temp.check(pg_temp.state(:A, '') = 'unknown', 'an empty code');
SELECT pg_temp.check(public.piece_by_code(:A, :'sticker', 'v1') @> '{"state":"not_sold","product":{"display_name":"Royal oud"}}', 'a sticker nobody scanned at packing');
SELECT pg_temp.pack('4261200001', :OUD, :'sticker');
SELECT pg_temp.check(public.piece_by_code(:A, lower(:'sticker'), 'v1') =
  jsonb_build_object('state', 'sold', 'number', :'sticker', 'sold_on', '2026-12-12', 'times', 1, 'phones', 1, 'copied', false,
    'product', jsonb_build_object('name', 'Royal oud oil for men', 'display_name', 'Royal oud', 'image_url', NULL, 'size_ml', 12, 'variant', NULL)),
  'sold, on its Baghdad day, and nothing about the buyer');
SELECT pg_temp.check(pg_temp.state(:B, :'sticker') = 'unknown', 'another shop does not answer for it');

SELECT pg_temp.pack('4261200002', :PHONE, '35-209900 176148', '1 hour', '00000000-0000-0000-0000-0000000000d1');
SELECT pg_temp.pack('4261200002', :PLAIN, 'CASE-1');
SELECT pg_temp.check(public.piece_by_code(:A, '٣٥٢٠٩٩٠٠١٧٦١٤٨', 'v1') @> '{"state":"sold","product":{"variant":"256 GB"}}', 'a box number however it is typed');
SELECT pg_temp.check(pg_temp.state(:A, 'CASE-1') = 'unknown', 'a product without the switch says nothing');
UPDATE public.products SET check_by = NULL WHERE id IN (:OUD, :PHONE);
SELECT pg_temp.check(pg_temp.state(:A, '35209900176148') = 'unknown', 'a box number stops with the switch');
SELECT pg_temp.check(pg_temp.state(:A, :'sticker') = 'sold', 'a sticker already on a box keeps answering');
UPDATE public.products SET check_by = 'sticker' WHERE id = :OUD;

UPDATE public.orders SET status = 'cancelled' WHERE order_id = '4261200001';
SELECT pg_temp.check(pg_temp.state(:A, :'sticker') = 'not_sold', 'a cancelled order sold nothing');
UPDATE public.orders SET status = 'delivered', deleted_at = now() WHERE order_id = '4261200001';
SELECT pg_temp.check(pg_temp.state(:A, :'sticker') = 'not_sold', 'nor a deleted one');
UPDATE public.orders SET deleted_at = NULL WHERE order_id = '4261200001';

-- ------------------------------------------------------------------ the counts
SELECT public.count_piece_check(:A, :'second', 'v1', '10.0.0.1'), public.count_piece_check(:A, 'NEVER12345', 'v1', '10.0.0.1'), public.count_piece_check(:B, :'sticker', 'v1', '10.0.0.1');
SELECT pg_temp.check((SELECT count(*) = 0 FROM public.piece_checks), 'only a sold piece is counted, in its own shop');

SELECT public.count_piece_check(:A, :'sticker', 'v1', '10.0.0.1'), public.count_piece_check(:A, :'sticker', 'v1', '10.0.0.1');
SELECT pg_temp.check((SELECT count(*) = 1 AND max(times) = 1 FROM public.piece_checks), 'a reload is one check');
SELECT pg_temp.check((SELECT phone NOT LIKE '%v1%' FROM public.piece_checks), 'the visitor key itself is not kept');
SELECT pg_temp.check(public.piece_by_code(:A, :'sticker', 'v1') @> '{"times":1,"phones":1}', 'the same phone still reads the first time');
SELECT pg_temp.check(public.piece_by_code(:A, :'sticker', 'v2') @> '{"times":2,"phones":2}', 'another phone reads itself in');
UPDATE public.piece_checks SET first_at = now() - interval '30 minutes', last_at = now() - interval '20 minutes';
SELECT pg_temp.check(public.piece_by_code(:A, :'sticker', 'v1') @> '{"times":2,"phones":1}', 'later on it is a second check');
SELECT public.count_piece_check(:A, :'sticker', 'v1', '10.0.0.1');
SELECT pg_temp.check((SELECT times = 2 FROM public.piece_checks), 'and is counted as one');

SELECT count(public.count_piece_check(:A, :'sticker', 'v' || n, '10.0.0.' || n)) FROM generate_series(2, 10) n;
SELECT pg_temp.check(public.piece_by_code(:A, :'sticker', 'v1') @> '{"phones":10,"copied":false}', 'ten phones are friends');
SELECT pg_temp.act(:A, '');
SELECT pg_temp.check((SELECT count(*) = 0 FROM public.copied_pieces(:A)), 'nothing to tell the shop yet');
SELECT pg_temp.check(public.piece_by_code(:A, :'sticker', 'v11') @> '{"phones":11,"copied":true}', 'the eleventh reads the warning');
SELECT public.count_piece_check(:A, :'sticker', 'v11', '10.0.0.11');
SELECT pg_temp.check((SELECT count(*) = 1 AND bool_and(serial = :'sticker' AND order_number = '4261200001' AND product_id = :OUD AND times = 12 AND phones = 11) FROM public.copied_pieces(:A)), 'and the shop is told');
SELECT pg_temp.act(:B, 'products.edit');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.copied_pieces(%L)', :A)) = '42501', 'another shop is not');

-- One person who clears the browser before every look, however the code is spelled.
SELECT pg_temp.pack('4261200002', :OUD, :'second');
SELECT count(public.count_piece_check(:A, CASE WHEN n % 2 = 0 THEN :'second' ELSE lower(left(:'second', 5) || '-' || substr(:'second', 6)) END, 'w' || n, '10.9.9.9')) FROM generate_series(1, 12) n;
SELECT pg_temp.check(public.piece_by_code(:A, :'second', 'w1') @> '{"phones":3,"copied":false}', 'one address is three phones a day at most');
UPDATE public.piece_checks SET last_at = now() - interval '20 minutes' WHERE serial_key = :'second';
SELECT public.count_piece_check(:A, :'second', 'w1', '10.9.9.9');
SELECT pg_temp.check((SELECT sum(times) = 4 FROM public.piece_checks WHERE serial_key = :'second'), 'a phone already counted there is still read again');
SELECT public.count_piece_check(:A, :'second', 'x1', '10.9.9.8');
SELECT pg_temp.check((SELECT count(*) = 4 FROM public.piece_checks WHERE serial_key = :'second'), 'a phone somewhere else is counted');
UPDATE public.api_rate_limits SET window_start = now() - interval '25 hours';
SELECT public.count_piece_check(:A, :'second', 'w13', '10.9.9.9');
SELECT pg_temp.check((SELECT count(*) = 5 FROM public.piece_checks WHERE serial_key = :'second'), 'and the next day a new one there');
SELECT pg_temp.check((SELECT bool_and(bucket_key NOT LIKE '%10.%') FROM public.api_rate_limits), 'the address itself is not kept');

-- It came back and was sold again: a new buyer, a new count.
SELECT pg_temp.pack('4261200002', :OUD, :'sticker', '-1 minute');
SELECT pg_temp.check(public.piece_by_code(:A, :'sticker', 'v1') @> '{"sold_on":"2026-12-14","times":1,"phones":1,"copied":false}', 'a resold piece starts again');
SELECT pg_temp.act(:A, '');
SELECT pg_temp.check((SELECT count(*) = 0 FROM public.copied_pieces(:A)), 'and leaves the list');

-- ------------------------------------------------------------ deleting a product
INSERT INTO public.products (id, tenant_id, name, track_serials, check_by) VALUES ('00000000-0000-0000-0000-0000000000c4', :A, 'Never sold', true, 'sticker');
SELECT pg_temp.act(:A, 'products.edit');
SELECT count(*) FROM public.make_piece_stickers(:A, '00000000-0000-0000-0000-0000000000c4', 2);
UPDATE public.products SET check_by = 'box' WHERE id = :PHONE;
CREATE FUNCTION pg_temp.remove(p_product uuid) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.try('DELETE FROM public.products WHERE id = ' || quote_literal(p_product))
$$;
SET ROLE authenticated;
SELECT pg_temp.check(pg_temp.remove(:OUD) = '23503', 'a product with a sticker out is not deleted');
SELECT pg_temp.check(pg_temp.remove(:PHONE) = '23503', 'nor one whose box numbers answer');
SELECT pg_temp.check(pg_temp.remove(:PLAIN) = 'ok', 'numbers alone hold no product');
SELECT pg_temp.check(pg_temp.remove('00000000-0000-0000-0000-0000000000c4') = 'ok', 'nor stickers on no sold piece');
RESET ROLE;
UPDATE public.products SET check_by = NULL;
SET ROLE authenticated;
SELECT pg_temp.check(pg_temp.remove(:OUD) = '23503', 'a sticker out keeps its product after the switch is off');
SELECT pg_temp.check(pg_temp.remove(:PHONE) = 'ok', 'a box number does not');
RESET ROLE;
SELECT pg_temp.check((SELECT bool_and(product_id = :OUD) FROM public.piece_stickers), 'the unsold stickers went with their product');

-- ----------------------------------------------------------------- the browser
SELECT pg_temp.check((SELECT bool_and(NOT has_table_privilege(r, t, 'SELECT, INSERT, UPDATE, DELETE'))
  FROM unnest(ARRAY['anon', 'authenticated']) r, unnest(ARRAY['public.piece_stickers', 'public.piece_checks']) t), 'no table is open');
SELECT pg_temp.check((SELECT bool_and(NOT has_function_privilege(r, f, 'EXECUTE'))
  FROM unnest(ARRAY['anon', 'authenticated']) r,
       unnest(ARRAY['public.piece_sale(uuid,text)', 'public.piece_by_code(uuid,text,text)', 'public.count_piece_check(uuid,text,text,text)', 'public.piece_product(uuid,uuid)']) f), 'no server function is open');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.copied_pieces(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.sticker_product(uuid,text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.make_piece_stickers(uuid,uuid,integer)', 'EXECUTE'), 'nor anything to a visitor');

BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.check(public.piece_by_code(:A, :'sticker', 'server')->>'state' = 'sold', 'the store''s server reads it');
SELECT public.count_piece_check(:A, :'sticker', 'server', '10.0.0.1');
SELECT pg_temp.check((SELECT s.is_out AND public.piece_product(s.product_id, s.variant_id)->>'display_name' = 'Royal oud' FROM public.piece_sale(:A, :'sticker') s), 'and what stands behind the answer');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.piece_checks WHERE phone = public.piece_check_mark(:A, :'sticker', 'server')) AND public.piece_check_most_phones() = 10, 'and counts the phone');
COMMIT;

-- A whole shop goes, whatever its buyers can still check.
DELETE FROM public.products WHERE id = :OUD;
