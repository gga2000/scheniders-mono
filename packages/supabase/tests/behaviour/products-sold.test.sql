-- Behaviour test for what a product sold (money audit round 1, PG-2, PG-8).
-- Every check raises on a wrong result.
--
-- The rules under test: a product's revenue is its share of what the customer
-- paid, so a discount is spread and the parts add up to the order; a refund
-- comes off on the day the money went back; and the dashboard's top products
-- are delivered sales, while its cities still count every order placed.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.is(p_got text, p_want text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;

INSERT INTO public.products (id, tenant_id, name) VALUES
    ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'Oud'),
    ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000a', 'Musk'),
    ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000000a', 'Amber'),
    ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-00000000000b', 'Other shop');

INSERT INTO public.orders (order_id, tenant_id, city, price, status, items, created_at, delivered_at, completed_at, refund_paid_at, is_return, is_test, is_archived, take_kind, deleted_at) VALUES
    -- Lines 60,000 and 40,000 (2 x 20,000), sold together for 80,000.
    ('1', '00000000-0000-4000-8000-00000000000a', 'Karrada', 80000, 'delivered',
     '[{"product_id":"10000000-0000-4000-8000-000000000001","name":"Oud","quantity":1,"price":60000},{"product_id":"10000000-0000-4000-8000-000000000002","name":"Musk","quantity":2,"price":20000}]',
     now() - interval '3 days', now() - interval '1 day', NULL, NULL, false, false, false, NULL, NULL),
    -- Half of the money is a line with no product, one with a broken id.
    ('2', '00000000-0000-4000-8000-00000000000a', 'Karrada', 30000, 'completed',
     '[{"product_id":"10000000-0000-4000-8000-000000000001","name":"Oud","quantity":1,"price":20000},{"name":"Gift box","quantity":1,"price":10000},{"product_id":"not-an-id","name":"Bag","quantity":1,"price":10000}]',
     now() - interval '70 days', NULL, now() - interval '60 days', NULL, false, false, false, NULL, NULL),
    -- No line carries a price: by quantity.
    ('3', '00000000-0000-4000-8000-00000000000a', 'Basra', 40000, 'delivered',
     '[{"product_id":"10000000-0000-4000-8000-000000000002","name":"Musk","quantity":3},{"product_id":"10000000-0000-4000-8000-000000000003","name":"Amber","quantity":1}]',
     now() - interval '60 days', now() - interval '50 days', NULL, NULL, false, false, false, NULL, NULL),
    -- The parcel came back 40 days ago, the money went back 2 days ago.
    ('4', '00000000-0000-4000-8000-00000000000a', 'Karrada', 45000, 'refund_delivered',
     '[{"product_id":"10000000-0000-4000-8000-000000000001","name":"Oud","quantity":1,"price":60000}]',
     now() - interval '45 days', now() - interval '40 days', NULL, now() - interval '2 days', true, false, false, NULL, NULL),
    -- Not sold: new, on the road, refused, test, archived, taken, deleted.
    ('5', '00000000-0000-4000-8000-00000000000a', 'Basra', 60000, 'new', '[{"product_id":"10000000-0000-4000-8000-000000000003","name":"Amber","quantity":9,"price":60000}]', now(), NULL, NULL, NULL, false, false, false, NULL, NULL),
    ('6', '00000000-0000-4000-8000-00000000000a', 'Basra', 60000, 'in_transit', '[{"product_id":"10000000-0000-4000-8000-000000000003","name":"Amber","quantity":9,"price":60000}]', now(), NULL, NULL, NULL, false, false, false, NULL, NULL),
    ('7', '00000000-0000-4000-8000-00000000000a', 'Basra', 60000, 'rejected', '[{"product_id":"10000000-0000-4000-8000-000000000003","name":"Amber","quantity":9,"price":60000}]', now(), NULL, NULL, NULL, false, false, false, NULL, NULL),
    ('8', '00000000-0000-4000-8000-00000000000a', 'Hilla', 60000, 'delivered', '[{"product_id":"10000000-0000-4000-8000-000000000003","name":"Amber","quantity":9,"price":60000}]', now(), now(), NULL, NULL, false, false, true, NULL, NULL),
    ('9', '00000000-0000-4000-8000-00000000000a', 'Hilla', 60000, 'delivered', '[{"product_id":"10000000-0000-4000-8000-000000000003","name":"Amber","quantity":9,"price":60000}]', now(), now(), NULL, NULL, false, false, false, NULL, now());

-- 1. The products list ----------------------------------------------------------
CREATE TEMP TABLE sales AS
SELECT p.name, s.* FROM public.get_product_sales('00000000-0000-4000-8000-00000000000a') s JOIN public.products p ON p.id = s.product_id;

SELECT pg_temp.is((SELECT string_agg(name, ',' ORDER BY name) FROM sales), 'Amber,Musk,Oud', 'products sold');
-- Oud: 48,000 of order 1 + 15,000 of order 2 - 45,000 paid back.
SELECT pg_temp.is((SELECT revenue || '/' || units_sold || '/' || order_count FROM sales WHERE name = 'Oud'), '18000/1/2', 'Oud, all time');
SELECT pg_temp.is((SELECT revenue_30d || '/' || units_sold_30d FROM sales WHERE name = 'Oud'), '3000/0', 'Oud, 30 days: the refund counts on the day it was paid back');
SELECT pg_temp.is((SELECT revenue || '/' || units_sold || '/' || revenue_30d FROM sales WHERE name = 'Musk'), '62000/5/32000', 'Musk');
SELECT pg_temp.is((SELECT revenue || '/' || units_sold || '/' || revenue_30d FROM sales WHERE name = 'Amber'), '10000/1/0', 'Amber');

-- Test orders and stock taken out are not sales.
INSERT INTO public.orders (tenant_id, price, status, items, delivered_at, is_test, take_kind)
SELECT '00000000-0000-4000-8000-00000000000a', 60000, 'delivered', '[{"product_id":"10000000-0000-4000-8000-000000000003","name":"Amber","quantity":9,"price":60000}]', now(), k = 'test', nullif(k, 'test')
  FROM unnest(ARRAY['test', 'stock_taken']) k;
SELECT pg_temp.is((SELECT revenue::text FROM public.get_product_sales('00000000-0000-4000-8000-00000000000a') WHERE product_id = '10000000-0000-4000-8000-000000000003'), '10000', 'no test order, no stock taken');
DELETE FROM public.orders WHERE is_test OR take_kind IS NOT NULL;

DO $$
BEGIN
    PERFORM * FROM public.get_product_sales('00000000-0000-4000-8000-00000000000b');
    RAISE EXCEPTION 'FAIL another shop''s products can be read';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
SELECT pg_temp.is(has_function_privilege('anon', 'public.get_product_sales(uuid)', 'EXECUTE')::text, 'false', 'anon may not run it');
SELECT pg_temp.is(has_function_privilege('authenticated', 'public.get_product_sales(uuid)', 'EXECUTE')::text, 'true', 'a member may');

-- 2. The dashboard's top products ----------------------------------------------
CREATE TEMP TABLE dash AS SELECT public.get_dashboard_metrics('all', '00000000-0000-4000-8000-00000000000a') AS d;
SELECT pg_temp.is((SELECT d #>> '{products,Amber}' FROM dash), '[1, 20000]', 'Amber: the one delivered, not the 18 still open');
SELECT pg_temp.is((SELECT d #>> '{products,Oud}' FROM dash), '[2, 63000]', 'Oud: two delivered, no refund row');
SELECT pg_temp.is((SELECT d #>> '{products,Musk}' FROM dash), '[5, 52000]', 'Musk');
SELECT pg_temp.is((SELECT d #>> '{cities}' FROM dash), '{"Basra": 3, "Karrada": 3}', 'cities still count every order placed');
