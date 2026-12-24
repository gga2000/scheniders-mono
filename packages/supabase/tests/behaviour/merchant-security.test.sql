-- Behaviour test for the merchant app audit of 24 Dec 2026: item costs,
-- product photos, the courier-file log and till sales.
\set ON_ERROR_STOP 1
\set shop '10000000-0000-4000-8000-000000000001'
\set other '20000000-0000-4000-8000-000000000002'
\set cashier 'b0000000-0000-4000-8000-000000000001'
\set session 'd0000000-0000-4000-8000-000000000001'

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.refused(p_sql text, p_reason text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE p_reason THEN RAISE; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL went through: %', p_sql;
END $$;

INSERT INTO public.tenants VALUES (:'shop', 'active'), (:'other', 'active');
INSERT INTO public.user_profiles VALUES (:'cashier', true);
INSERT INTO public.tenant_members VALUES (:'shop', :'cashier', 'member', 'active');
INSERT INTO public.role_permissions VALUES ('member', 'till.sell');
INSERT INTO public.products (id, tenant_id, name, price) VALUES
  ('c0000000-0000-4000-8000-000000000001', :'shop', 'Perfume', 25000),
  ('c0000000-0000-4000-8000-000000000002', :'other', 'Watch', 40000);
INSERT INTO public.till_sessions (id, tenant_id, shop_id, cashier_id, opened_by)
  VALUES (:'session', :'shop', gen_random_uuid(), :'cashier', :'cashier');

CREATE TRIGGER trg_a_till BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_till_server_only();
CREATE FUNCTION public.note_birth() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.session_at_birth := NEW.till_session_id; RETURN NEW; END $$;
CREATE TRIGGER trg_b_birth BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.note_birth();

-- 1. The server itself, with no signed-in person.
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.check(public.mask_order_margin('{"item_unit_costs":[1],"price":2}', :'shop') ? 'item_unit_costs', 'the server sees item costs');
SELECT pg_temp.check(NOT public.storage_object_readable('product-images', 'gallery/c0000000-0000-4000-8000-000000000001/a.jpg', NULL), 'no person, no file rows');
SELECT pg_temp.check(NOT public.storage_object_writable('product-images', 'gallery/c0000000-0000-4000-8000-000000000001/a.jpg', NULL), 'no person, no file writes');
SELECT pg_temp.refused(format('SELECT public.log_shipping_export(%L, ''prime'', 1, true)', :'shop'), '%signed-in operator%');
SELECT pg_temp.refused(format('SELECT public.till_create_sale(%L, ''{}'')', :'session'), 'till_locked');
COMMIT;

-- 2. An employee who may do nothing special.
SELECT set_config('test.role', 'authenticated', false), set_config('test.uid', :'cashier', false), set_config('test.tenants', :'shop', false);
SELECT pg_temp.check(public.mask_order_margin('{"item_unit_costs":[1],"net_profit":3,"shield_excused":true,"price":2}', :'shop') = '{"price":2}', 'an employee sees no costs');
SELECT pg_temp.check(public.storage_object_readable('product-images', 'gallery/c0000000-0000-4000-8000-000000000001/a.jpg', NULL), 'an employee reads the photos');
SELECT pg_temp.check(NOT public.storage_object_writable('product-images', 'gallery/c0000000-0000-4000-8000-000000000001/a.jpg', NULL), 'but does not change them');
SELECT pg_temp.check(NOT public.storage_object_writable('product-images', 'products/temp-1.jpg', :'cashier'), 'nor adds one for a new product');
SELECT pg_temp.refused(format('SELECT public.log_shipping_export(%L, ''prime'', 1, true)', :'shop'), '%cannot export%');

-- 3. With the permission: only in their own shop.
SELECT set_config('test.can', 'products.edit,orders.export', false);
SELECT pg_temp.check(public.storage_object_writable('product-images', 'gallery/c0000000-0000-4000-8000-000000000001/a.jpg', NULL), 'a product editor changes photos');
SELECT pg_temp.check(public.storage_object_writable('product-images', 'products/temp-1.jpg', :'cashier'), 'and adds one for a new product');
SELECT pg_temp.check(NOT public.storage_object_readable('product-images', 'gallery/c0000000-0000-4000-8000-000000000002/a.jpg', NULL), 'never reads another shop''s');
SELECT pg_temp.check(NOT public.storage_object_writable('product-images', 'gallery/c0000000-0000-4000-8000-000000000002/a.jpg', NULL), 'never changes another shop''s');
SELECT pg_temp.check(public.log_shipping_export(:'shop', 'prime', 1, true) IS NOT NULL, 'an exporter''s file is recorded');
SELECT pg_temp.refused(format('SELECT public.log_shipping_export(%L, ''prime'', 1, true)', :'other'), 'not a member%');

-- 4. A shop admin still sees the costs.
SELECT set_config('test.admin', 'yes', false);
SELECT pg_temp.check(public.mask_order_margin('{"item_unit_costs":[1]}', :'shop') ? 'item_unit_costs', 'an admin sees item costs');

-- 5. A till sale is marked as the till's while it is written, so the fee
--    trigger sees it, and the mark does not stay for the next order.
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.check((public.till_create_sale(:'session', '{"client_sale_id":"e0000000-0000-4000-8000-000000000001",
  "lines":[{"product_id":"c0000000-0000-4000-8000-000000000001","quantity":2}],
  "payments":[{"method":"cash","amount":50000,"tendered":60000}]}')->>'change')::int = 10000, 'the sale gives change');
RESET ROLE;
SELECT public.create_order_atomic('{"price":1000,"status":"new"}', :'shop');
COMMIT;
SELECT pg_temp.check((SELECT session_at_birth = :'session' AND price = 50000 FROM public.orders WHERE idempotency_key LIKE 'till:%'), 'born as a till sale');
SELECT pg_temp.check((SELECT till_session_id IS NULL FROM public.orders WHERE price = 1000), 'the next order is not the till''s');
