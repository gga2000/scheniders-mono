-- Behaviour test for the order line guard and the guide's state size,
-- security week (29 Nov), run against the newest definitions in
-- packages/supabase/migrations (see run.sh). Every check raises on a wrong
-- result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   G#5 (20261129214938): an order line of quantity 0 or 0.5 is refused
--   like a negative one (23514); 1 and more go in; another shop's product or variant is
--   still refused; an order whose items do not change is not judged again;
--   D-06 (20261129214952): the guide's answers and phases are kept under
--   16 KB each.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.raises(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END $$;

INSERT INTO public.tenants (id) VALUES ('10000000-0000-4000-8000-000000000001'), ('10000000-0000-4000-8000-000000000002');
INSERT INTO public.products (id, tenant_id) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002');

-- G#5 ---------------------------------------------------------------------------
SELECT pg_temp.check(pg_temp.raises($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 0}]')$$) = '23514 order item quantity must be at least 1 (got 0)',
  'a line of 0 went in');
SELECT pg_temp.check(pg_temp.raises($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": "0.0"}]')$$) LIKE '23514 %',
  'a line of "0.0" went in');
SELECT pg_temp.check(pg_temp.raises($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 0.5}]')$$) = '23514 order item quantity must be at least 1 (got 0.5)',
  'a line of 0.5 went in');
SELECT pg_temp.check(pg_temp.raises($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": "0.99"}]')$$) LIKE '23514 %',
  'a line of "0.99" went in');
SELECT pg_temp.check(pg_temp.raises($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": -2}]')$$) LIKE '23514 %',
  'a negative line went in');
SELECT pg_temp.check(pg_temp.raises($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 1}, {"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 3}]')$$) IS NULL,
  'lines of 1 and 3 were refused');
SELECT pg_temp.check(pg_temp.raises($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": "two"}]')$$) = '23514 order item quantity must be a number',
  'a quantity that is not a number went in');
-- One shop's order must not break a sum over every shop (20261224145133).
SELECT pg_temp.check(pg_temp.raises(format($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": %s}]')$$, q)) LIKE '23514 %', 'a line went in with quantity ' || q)
  FROM unnest(ARRAY['""', '"NaN"', '"Infinity"', '"1e9"', '1e300', '100001', 'true', '[1]', '{"a": 1}', '"1; 2"']) q;
SELECT pg_temp.check(pg_temp.raises(format($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": %s}]')$$, q)) IS NULL, 'a line was refused with quantity ' || q)
  FROM unnest(ARRAY['null', '1.5', '"2"', '" 3 "', '100000']) q;
SELECT pg_temp.check(pg_temp.raises(format($$INSERT INTO public.orders (tenant_id, price) VALUES ('10000000-0000-4000-8000-000000000001', %L)$$, p))
  LIKE '23514 %orders_price_in_range%', 'a price went in: ' || p)
  FROM unnest(ARRAY['1e300', 'NaN', 'Infinity', '-Infinity', '10000000001', '-10000000001']) p;
SELECT pg_temp.check(pg_temp.raises(format($$INSERT INTO public.orders (tenant_id, price) VALUES ('10000000-0000-4000-8000-000000000001', %L)$$, p)) IS NULL,
  'a price was refused: ' || coalesce(p, 'null'))
  FROM unnest(ARRAY[NULL, '0', '-73500', '447500', '29750.5']) p;
SELECT pg_temp.check(pg_temp.raises(format($$INSERT INTO public.orders (tenant_id, created_at) VALUES ('10000000-0000-4000-8000-000000000001', %L)$$, t))
  LIKE '23514 %orders_created_at_finite%', 'a time went in: ' || t)
  FROM unnest(ARRAY['-infinity', 'infinity']) t;
-- Best sellers with 1.5 kg in a line: ranked, not a failed job.
UPDATE public.orders SET status = 'completed' WHERE items @> '[{"quantity": 1.5}]';
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.check(public.refresh_bestseller_ranks() = 1, 'the product sold by weight was not ranked');
COMMIT;
SELECT pg_temp.check(pg_temp.raises($$INSERT INTO public.orders (tenant_id, items) VALUES ('10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]')$$) LIKE '42501 %belongs to another tenant',
  'another shop''s product went in');

-- Changing a line to 0 is refused; an order stored before keeps its items
-- until they change.
SELECT pg_temp.check(pg_temp.raises($$UPDATE public.orders SET items = '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 0}]'
  WHERE items @> '[{"quantity": 3}]'$$) LIKE '23514 %', 'a line changed to 0 went in');
ALTER TABLE public.orders DISABLE TRIGGER trg_orders_items_tenant_guard;
INSERT INTO public.orders (id, tenant_id, items) VALUES ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 0}]');
ALTER TABLE public.orders ENABLE TRIGGER trg_orders_items_tenant_guard;
SELECT pg_temp.check(pg_temp.raises($$UPDATE public.orders SET tenant_id = tenant_id WHERE id = '30000000-0000-4000-8000-000000000001'$$) IS NULL,
  'an order whose items did not change was judged again');

-- D-06 --------------------------------------------------------------------------
SELECT pg_temp.check(pg_temp.raises($$INSERT INTO public.merchant_guide_progress (tenant_id, user_id, answers, phases)
  VALUES ('10000000-0000-4000-8000-000000000001', gen_random_uuid(), '{"channel": "online", "staff": true}', '{"foundation": {"done": true}}')$$) IS NULL,
  'a normal guide state was refused');
SELECT pg_temp.check(pg_temp.raises(format($$INSERT INTO public.merchant_guide_progress (tenant_id, user_id, phases)
  VALUES ('10000000-0000-4000-8000-000000000001', gen_random_uuid(), %L)$$,
  (SELECT jsonb_object_agg('k' || n, md5(n::text)) FROM generate_series(1, 600) n))) LIKE '23514 %merchant_guide_progress_phases_size%',
  'phases of about 30 KB went in');
SELECT pg_temp.check(pg_temp.raises(format($$INSERT INTO public.merchant_guide_progress (tenant_id, user_id, answers)
  VALUES ('10000000-0000-4000-8000-000000000001', gen_random_uuid(), %L)$$,
  jsonb_build_object('note', repeat('x', 20000)))) LIKE '23514 %merchant_guide_progress_answers_size%',
  'answers of 20 KB went in');
