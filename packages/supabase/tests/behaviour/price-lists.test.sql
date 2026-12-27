-- Behaviour test for the price lists (20261225114108_price_lists).
--
-- Rules under test:
--   a list keeps its products in the order given, once each; another shop's
--   product or a deleted one is left out; saving again keeps the link;
--   a change made on an older list than the saved one is refused whole;
--   a retail list never keeps a price; a wholesale one needs a price and the
--   least pieces;
--   a link answers only for its own shop; a changed link ends the old one and
--   leaves the other list's alone;
--   an open counts on its day and an order once, only for the link's own shop;
--   the week's numbers leave out older days and deleted orders;
--   a viewer sees the lists and changes nothing; another shop's people see
--   nothing; the browser reads no table and no server function.

\set ON_ERROR_STOP 1

INSERT INTO public.tenants VALUES
  ('40000000-0000-4000-8000-00000000000a', 'Store A'),
  ('40000000-0000-4000-8000-00000000000b', 'Store B');
INSERT INTO public.products VALUES
  ('60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-00000000000a'),
  ('60000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-00000000000a'),
  ('60000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-00000000000a'),
  ('60000000-0000-4000-8000-000000000009', '40000000-0000-4000-8000-00000000000b');
INSERT INTO public.orders VALUES
  ('70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-00000000000a', NULL),
  ('70000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-00000000000a', now()),
  ('70000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-00000000000a', NULL),
  ('70000000-0000-4000-8000-000000000009', '40000000-0000-4000-8000-00000000000b', NULL);

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.act(p_who text, p_shop text DEFAULT 'a') RETURNS void LANGUAGE sql AS $$
  SELECT set_config('test.viewer', CASE WHEN p_who = 'viewer' THEN 'yes' ELSE '' END, false),
         set_config('test.member_of', '40000000-0000-4000-8000-00000000000' || p_shop, false);
$$;
-- The code a call is refused with, or 'ok'.
CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END $$;
-- A save by somebody who has the list as it is now.
CREATE FUNCTION pg_temp.save(p_shop uuid, p_kind text, p_look text, p_items jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT public.save_price_list(p_shop, p_kind, p_look, p_items, (public.my_price_lists(p_shop)->p_kind->>'saved_at')::timestamptz)->>'link_code'
$$;
CREATE FUNCTION pg_temp.p(p_n int, p_more jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('product_id', '60000000-0000-4000-8000-00000000000' || p_n) || p_more
$$;
CREATE FUNCTION pg_temp.ids(p_list jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(right(i->>'product_id', 1), '' ORDER BY n) FROM jsonb_array_elements(p_list->'items') WITH ORDINALITY AS x(i, n)
$$;
\set a '''40000000-0000-4000-8000-00000000000a'''
\set b '''40000000-0000-4000-8000-00000000000b'''

-- Saving
SELECT pg_temp.act('staff');
SELECT pg_temp.check(public.my_price_lists(:a) = '{}', 'a shop starts with no list');
SELECT pg_temp.save(:a, 'retail', 'shanasheel',
  jsonb_build_array(pg_temp.p(3), pg_temp.p(1, '{"price_iqd": 5}'), pg_temp.p(3), pg_temp.p(9), pg_temp.p(8), pg_temp.p(2))) AS code \gset
SELECT pg_temp.check(:'code' ~ '^[0-9a-f]{12}$', 'the link is twelve characters');
SELECT pg_temp.check(pg_temp.ids(public.my_price_lists(:a)->'retail') = '312', 'the shop''s order, each once, only its own products');
SELECT pg_temp.check(public.my_price_lists(:a)->'retail'->'items'->1->>'price_iqd' IS NULL, 'a retail price is not kept');
SELECT pg_temp.check(pg_temp.save(:a, 'retail', 'menu', jsonb_build_array(pg_temp.p(2))) = :'code', 'the link never changes on a save');
SELECT pg_temp.check(public.my_price_lists(:a)->'retail'->>'look' = 'menu' AND pg_temp.ids(public.my_price_lists(:a)->'retail') = '2', 'a save replaces the list');
DO $$
DECLARE v_look text;
BEGIN
  FOREACH v_look IN ARRAY ARRAY['shanasheel', 'menu', 'poster', 'hills', 'kashi', 'stamps', 'magazine', 'bow', 'led', 'sadu', 'daftar', 'velvet', 'sufra', 'nights', 'brand', 'gallery'] LOOP
    PERFORM pg_temp.save('40000000-0000-4000-8000-00000000000a', 'retail', v_look, '[]');
    PERFORM pg_temp.check(public.my_price_lists('40000000-0000-4000-8000-00000000000a')->'retail'->>'look' = v_look, 'a list can wear ' || v_look);
  END LOOP;
END $$;
SELECT pg_temp.check(pg_temp.try(format('SELECT pg_temp.save(%L, %L, %L, %L)', :a, 'retail', 'neon', '[]')) = '23514', 'and none the store cannot draw');
SELECT pg_temp.save(:a, 'retail', 'menu', jsonb_build_array(pg_temp.p(2)));

SELECT pg_temp.check(pg_temp.try(format('SELECT public.save_price_list(%L, %L, %L, %L, NULL)', :a, 'wholesale', 'menu', jsonb_build_array(pg_temp.p(1)))) = '23514', 'wholesale needs a price');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.save_price_list(%L, %L, %L, %L, NULL)', :a, 'wholesale', 'menu', jsonb_build_array(pg_temp.p(1, '{"price_iqd": 0, "min_pieces": 6}')))) = '23514', 'a wholesale price is above 0');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.save_price_list(%L, %L, %L, %L, NULL)', :a, 'gold', 'menu', '[]')) = '23514', 'only two kinds');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.save_price_list(%L, %L, %L, %L, NULL)', :a, 'retail', 'menu', '{}')) = '22023', 'the items are a list');
SELECT pg_temp.save(:a, 'wholesale', 'poster', jsonb_build_array(pg_temp.p(1, '{"price_iqd": 36000, "min_pieces": 6}'))) AS secret \gset
SELECT pg_temp.check(:'secret' <> :'code', 'each list has its own link');

-- Two people on one list: the second one's screen is behind the first one's save.
SELECT public.my_price_lists(:a)->'wholesale'->>'saved_at' AS seen \gset
SELECT public.save_price_list(:a, 'wholesale', 'poster', jsonb_build_array(pg_temp.p(1, '{"price_iqd": 36000, "min_pieces": 6}'), pg_temp.p(2, '{"price_iqd": 20000, "min_pieces": 6}')), :'seen')->>'saved_at' AS after \gset
SELECT pg_temp.check(public.my_price_lists(:a)->'wholesale'->>'saved_at' = :'after' AND :'after' <> :'seen', 'a save answers when it was made');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.save_price_list(%L, %L, %L, %L, %L)', :a, 'wholesale', 'menu', '[]', :'seen')) = 'PT409', 'an older screen writes over nothing');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.save_price_list(%L, %L, %L, %L, NULL)', :a, 'wholesale', 'menu', '[]')) = 'PT409', 'nor one that saw no list');
SELECT pg_temp.check(pg_temp.ids(public.my_price_lists(:a)->'wholesale') = '12' AND public.my_price_lists(:a)->'wholesale'->>'look' = 'poster', 'and the prices are all there');
SELECT pg_temp.save(:a, 'wholesale', 'poster', jsonb_build_array(pg_temp.p(1, '{"price_iqd": 36000, "min_pieces": 6}')));

-- The link
SELECT pg_temp.check(public.price_list_by_link(:a, :'secret') = jsonb_build_object('kind', 'wholesale', 'look', 'poster', 'items',
  jsonb_build_array(jsonb_build_object('product_id', '60000000-0000-4000-8000-000000000001', 'price_iqd', 36000, 'min_pieces', 6))), 'the link answers the list');
SELECT pg_temp.check(public.price_list_by_link(:b, :'secret') IS NULL, 'not on another shop''s store');
SELECT pg_temp.check(public.price_list_by_link(:a, 'nope') IS NULL, 'a wrong code finds nothing');
SELECT public.change_price_list_link(:a, 'wholesale') AS fresh \gset
SELECT pg_temp.check(:'fresh' <> :'secret' AND public.price_list_by_link(:a, :'secret') IS NULL AND public.price_list_by_link(:a, :'fresh') IS NOT NULL, 'a changed link ends the old one');
SELECT pg_temp.check(public.price_list_by_link(:a, :'code') IS NOT NULL, 'and leaves the retail link alone');

-- The numbers
SELECT public.count_price_list_open(:a, :'code'), public.count_price_list_open(:a, :'code'), public.count_price_list_open(:b, :'code'), public.count_price_list_open(:a, 'nope');
INSERT INTO public.price_list_opens VALUES (:a, 'retail', (now() AT TIME ZONE 'Asia/Baghdad')::date - 6, 5), (:a, 'retail', (now() AT TIME ZONE 'Asia/Baghdad')::date - 7, 100);
SELECT public.count_price_list_order(:a, :'code', '70000000-0000-4000-8000-000000000001'),
       public.count_price_list_order(:a, :'code', '70000000-0000-4000-8000-000000000001'),
       public.count_price_list_order(:a, :'code', '70000000-0000-4000-8000-000000000002'),
       public.count_price_list_order(:a, :'code', '70000000-0000-4000-8000-000000000003'),
       public.count_price_list_order(:a, :'code', '70000000-0000-4000-8000-000000000009');
UPDATE public.price_list_orders SET created_at = now() - interval '8 days' WHERE order_id = '70000000-0000-4000-8000-000000000003';
SELECT pg_temp.check((public.my_price_lists(:a)->'retail'->>'opens_week')::int = 7, 'opens of the last seven days');
SELECT pg_temp.check((public.my_price_lists(:a)->'retail'->>'orders_week')::int = 1, 'orders of the last seven days, not a deleted one, each once');
SELECT pg_temp.check((SELECT count(*) = 3 FROM public.price_list_orders), 'another shop''s order is not counted');
SELECT pg_temp.check((public.my_price_lists(:a)->'wholesale'->>'opens_week')::int = 0, 'each list has its own numbers');

-- Who may
SELECT pg_temp.act('viewer');
SELECT pg_temp.check(public.my_price_lists(:a) ? 'retail', 'a viewer sees the lists');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.save_price_list(%L, %L, %L, %L, NULL)', :a, 'retail', 'menu', '[]')) = '42501', 'a viewer cannot save');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.change_price_list_link(%L, %L)', :a, 'retail')) = '42501', 'nor change the link');
SELECT pg_temp.act('staff', 'b');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.my_price_lists(%L)', :a)) = '42501', 'another shop sees nothing');
SELECT pg_temp.check(pg_temp.try(format('SELECT public.save_price_list(%L, %L, %L, %L, NULL)', :a, 'retail', 'menu', '[]')) = '42501', 'and saves nothing');

SELECT pg_temp.check(NOT has_function_privilege(r, f, 'EXECUTE'), r || ' cannot run ' || f)
  FROM unnest(ARRAY['anon', 'authenticated']) r,
       unnest(ARRAY['public.price_list_by_link(uuid, text)', 'public.count_price_list_open(uuid, text)', 'public.count_price_list_order(uuid, text, uuid)']) f;
SELECT pg_temp.check(NOT has_function_privilege('anon', f, 'EXECUTE'), 'anon cannot run ' || f)
  FROM unnest(ARRAY['public.my_price_lists(uuid)', 'public.save_price_list(uuid, text, text, jsonb, timestamptz)', 'public.change_price_list_link(uuid, text)']) f;
SELECT pg_temp.check(NOT has_table_privilege(r, t, 'SELECT, INSERT, UPDATE, DELETE'), r || ' cannot touch ' || t)
  FROM unnest(ARRAY['anon', 'authenticated']) r,
       unnest(ARRAY['public.price_lists', 'public.price_list_items', 'public.price_list_opens', 'public.price_list_orders']) t;

-- The store's server, with its own rights and nothing more.
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.count_price_list_open(:a, :'code'), public.count_price_list_order(:a, :'code', '70000000-0000-4000-8000-000000000001');
SELECT pg_temp.check(public.price_list_by_link(:a, :'code')->>'kind' = 'retail'
  AND (SELECT l.opens = 3 FROM public.price_list_opens l WHERE l.tenant_id = :a AND l.kind = 'retail' AND l.day = (now() AT TIME ZONE 'Asia/Baghdad')::date), 'the server reads a list and counts for it');
COMMIT;

-- A deleted product leaves the lists by itself.
DELETE FROM public.products WHERE id = '60000000-0000-4000-8000-000000000001';
SELECT pg_temp.check(public.price_list_by_link(:a, :'fresh')->'items' = '[]', 'a deleted product leaves the list');
