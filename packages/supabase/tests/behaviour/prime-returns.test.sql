-- Which product comes back and the six months (20261224150155):
-- a parcel counts once per product whatever its pieces, old parcels and
-- broken item lists are left out, the team's reason wins over Prime's, a
-- member never reads another store, and the store's Prime numbers are the
-- server's only.

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.parcel(p_tenant text, p_status text, p_reason text, p_items jsonb, p_shipment text, p_prime_reason text, p_age interval)
RETURNS void LANGUAGE sql AS $$
  WITH o AS (
    INSERT INTO public.orders (tenant_id, status, rejection_reason, items) VALUES (p_tenant::uuid, p_status, p_reason, p_items) RETURNING id
  )
  INSERT INTO public.prime_shipments (tenant_id, order_id, shipment_status, step_code, return_reason, sent_at, status_changed_at)
  SELECT p_tenant::uuid, id, p_shipment, 'X', p_prime_reason, now() - p_age - interval '1 day', now() - p_age FROM o;
$$;

INSERT INTO public.tenants VALUES ('10000000-0000-4000-8000-000000000001'), ('10000000-0000-4000-8000-000000000002');
-- One order with the product on two lines, and a second product.
SELECT pg_temp.parcel('10000000-0000-4000-8000-000000000001', 'completed', NULL,
  '[{"product_id":"a","name":"A","image_url":"u"},{"product_id":"a","name":"A"},{"product_id":"b","name":"B"}]', 'DELIVERED', NULL, interval '1 hour');
SELECT pg_temp.parcel('10000000-0000-4000-8000-000000000001', 'rejected', ' team ', '[{"product_id":"a","name":"A"}]', 'RETURNED', 'PRIME', interval '1 hour');
SELECT pg_temp.parcel('10000000-0000-4000-8000-000000000001', 'in_transit', 'team', '[{"product_id":"a","name":"A"}]', 'RETURNED', 'PRIME', interval '1 hour');
-- Left out of the products: too old, no product id, not a list, no items.
SELECT pg_temp.parcel('10000000-0000-4000-8000-000000000001', 'completed', NULL, '[{"product_id":"a","name":"A"}]', 'DELIVERED', NULL, interval '31 days');
SELECT pg_temp.parcel('10000000-0000-4000-8000-000000000001', 'completed', NULL, '[{"name":"typed by hand"}]', 'DELIVERED', NULL, interval '1 hour');
SELECT pg_temp.parcel('10000000-0000-4000-8000-000000000001', 'completed', NULL, '{"product_id":"a"}', 'DELIVERED', NULL, interval '1 hour');
SELECT pg_temp.parcel('10000000-0000-4000-8000-000000000001', 'completed', NULL, NULL, 'DELIVERED', NULL, interval '1 hour');
-- Older than six months.
SELECT pg_temp.parcel('10000000-0000-4000-8000-000000000001', 'completed', NULL, NULL, 'DELIVERED', NULL, interval '200 days');
SELECT pg_temp.parcel('10000000-0000-4000-8000-000000000002', 'completed', NULL, '[{"product_id":"z","name":"Z"}]', 'DELIVERED', NULL, interval '1 hour');

SET ROLE authenticated;
SET test.tenant = '10000000-0000-4000-8000-000000000001';
SELECT pg_temp.check((SELECT sum(parcels) FROM public.prime_returns_products('10000000-0000-4000-8000-000000000001') WHERE product_id = 'a') = 3, 'a counts once per parcel');
SELECT pg_temp.check((SELECT sum(parcels) FROM public.prime_returns_products('10000000-0000-4000-8000-000000000001')) = 4, 'only parcels with a product in the window');
SELECT pg_temp.check((SELECT array_agg(reason ORDER BY reason) FROM public.prime_returns_products('10000000-0000-4000-8000-000000000001') WHERE shipment_status = 'RETURNED') = ARRAY['PRIME', 'team'], 'the team''s reason once it rejected the order, else Prime''s');
SELECT pg_temp.check((SELECT max(image_url) FROM public.prime_returns_products('10000000-0000-4000-8000-000000000001') WHERE product_id = 'a') = 'u', 'the picture');
SELECT pg_temp.check((SELECT sum(parcels) FROM public.prime_month_groups('10000000-0000-4000-8000-000000000001')) = 7, 'six months');
SELECT pg_temp.check((SELECT count(*) FROM public.prime_returns_products('10000000-0000-4000-8000-000000000002')) = 0, 'another store''s products stay hidden');
SELECT pg_temp.check((SELECT count(*) FROM public.prime_month_groups('10000000-0000-4000-8000-000000000002')) = 0, 'another store''s months stay hidden');
RESET ROLE;

-- The server's own rights read them too, and p_tenant_id still keeps to one store.
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.check((SELECT array_agg(DISTINCT product_id) FROM public.prime_returns_products('10000000-0000-4000-8000-000000000002')) = ARRAY['z'], 'the server reads one store''s products');
SELECT pg_temp.check((SELECT sum(parcels) FROM public.prime_month_groups('10000000-0000-4000-8000-000000000002')) = 1, 'the server reads one store''s months');
COMMIT;

SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.prime_returns_products(uuid)', 'EXECUTE'), 'anon products');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.prime_month_groups(uuid)', 'EXECUTE'), 'anon months');
SELECT pg_temp.check(NOT has_table_privilege('authenticated', 'public.prime_contacts', 'SELECT, INSERT, UPDATE, DELETE'), 'numbers are the server''s');
SELECT pg_temp.check((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.prime_contacts'::regclass), 'row security on');
SELECT 'ALL ASSERTIONS PASSED';
