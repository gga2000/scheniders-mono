-- What an order sets off by itself when it arrives and when it ships:
--   the bell rings once, for that order and that store;
--   the open "unfinished checkout" card of the same phone closes, in that store only;
--   bags and boxes come off the shelf when it ships, once;
--   a paused or cancelled store takes no order;
--   the track page says "delivered" only when it is.
\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF; END $$;
CREATE FUNCTION pg_temp.u(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

CREATE TRIGGER lifecycle BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.enforce_order_tenant_lifecycle();
CREATE TRIGGER bell AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.log_order_notification();
CREATE TRIGGER carts AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_abandoned_cart_after_insert();
CREATE TRIGGER supplies AFTER INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_use_supplies();

INSERT INTO public.tenants (id, status, plan) VALUES (pg_temp.u(1), 'active', 'pro'), (pg_temp.u(2), 'active', 'pro'), (pg_temp.u(3), 'active', 'pro');
-- A bottle that uses one bag per piece and one box per order.
INSERT INTO public.products (id, tenant_id, stock_quantity, is_supply, slug) VALUES
  (pg_temp.u(10), pg_temp.u(1), 50, false, 'bottle'), (pg_temp.u(11), pg_temp.u(1), 100, true, NULL), (pg_temp.u(12), pg_temp.u(1), 100, true, NULL);
INSERT INTO public.bom_items VALUES (pg_temp.u(1), pg_temp.u(10), pg_temp.u(11), 1, 'per_unit'), (pg_temp.u(1), pg_temp.u(10), pg_temp.u(12), 1, 'per_order');
-- The same phone left a checkout unfinished in two stores.
INSERT INTO public.orders (id, tenant_id, order_id, status, phone, abandoned_cart_at) VALUES
  (pg_temp.u(20), pg_temp.u(1), 'lead', 'pending_checkout', '07701234567', now() - interval '1 hour'),
  (pg_temp.u(21), pg_temp.u(2), 'lead', 'pending_checkout', '07701234567', now() - interval '1 hour');
INSERT INTO public.abandoned_carts (tenant_id, phone) VALUES (pg_temp.u(1), '07701234567'), (pg_temp.u(2), '07701234567');
TRUNCATE public.notifications;

INSERT INTO public.orders (id, tenant_id, order_id, status, source, customer_name, phone, items) VALUES
  (pg_temp.u(30), pg_temp.u(1), '4001', 'new', 'storefront', 'Sara', '+964 770 123 4567',
   jsonb_build_array(jsonb_build_object('product_id', pg_temp.u(10), 'quantity', 3)));

SELECT pg_temp.check((SELECT count(*) = 1 AND min(entity_id::text) = pg_temp.u(30)::text AND min(entity_label) = '#4001' AND min(tenant_id::text) = pg_temp.u(1)::text
  FROM public.notifications WHERE type = 'order.created'), 'a new order rings the bell once, for its own store');
SELECT pg_temp.check((SELECT deleted_at IS NOT NULL AND abandoned_cart_outcome = 'returned' AND abandoned_cart_order_id = pg_temp.u(30)
  FROM public.orders WHERE id = pg_temp.u(20)), 'the shopper ordered: the unfinished checkout closes');
SELECT pg_temp.check((SELECT deleted_at IS NULL FROM public.orders WHERE id = pg_temp.u(21)), 'another store''s card stays');
SELECT pg_temp.check((SELECT count(*) FILTER (WHERE recovered_at IS NOT NULL) = 1 FROM public.abandoned_carts), 'and only this store''s cart is recovered');

SELECT pg_temp.check((SELECT stage = 'placed' FROM public.lookup_order(pg_temp.u(1), '07701234567', '4001')), 'track page: placed');
UPDATE public.orders SET status = 'confirmed' WHERE id = pg_temp.u(30);
SELECT pg_temp.check((SELECT min(stock_quantity) = 100 FROM public.products WHERE is_supply), 'confirmed: no bag used yet');
UPDATE public.orders SET status = 'in_transit' WHERE id = pg_temp.u(30);
SELECT pg_temp.check((SELECT stage = 'shipped' AND status = 'shipped' FROM public.lookup_order(pg_temp.u(1), '07701234567', '4001')), 'track page: with the courier is not delivered');
UPDATE public.orders SET status = 'delivered' WHERE id = pg_temp.u(30);
SELECT pg_temp.check((SELECT stage = 'delivered' FROM public.lookup_order(pg_temp.u(1), '07701234567', '4001')), 'track page: delivered');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.lookup_order(pg_temp.u(1), '07709999999', '4001')), 'track page: another phone sees nothing');
SELECT pg_temp.check((SELECT stock_quantity = 97 FROM public.products WHERE id = pg_temp.u(11)), 'shipped: three bags used, once');
SELECT pg_temp.check((SELECT stock_quantity = 99 FROM public.products WHERE id = pg_temp.u(12)), 'and one box');

DO $$
DECLARE state record; n int := 40;
BEGIN
  FOR state IN SELECT * FROM (VALUES ('suspended', NULL::jsonb), ('cancelled', NULL), ('limited', '{"blocks": {"new_orders": true}}')) s(status, restrictions) LOOP
    UPDATE public.tenants SET status = state.status, restrictions = state.restrictions WHERE id = pg_temp.u(3);
    n := n + 1;
    BEGIN
      INSERT INTO public.orders (id, tenant_id, order_id, status) VALUES (pg_temp.u(n), pg_temp.u(3), n::text, 'new');
      RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = format('FAIL a %s store took an order', state.status);
    EXCEPTION WHEN raise_exception THEN NULL;
    END;
  END LOOP;
  UPDATE public.tenants SET status = 'active', restrictions = NULL WHERE id = pg_temp.u(3);
  INSERT INTO public.orders (id, tenant_id, order_id, status) VALUES (pg_temp.u(50), pg_temp.u(3), '50', 'new');
END $$;
