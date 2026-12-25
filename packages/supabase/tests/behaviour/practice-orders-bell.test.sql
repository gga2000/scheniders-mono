-- Behaviour test for the bell's order lines and the guide's practice orders,
-- run against the newest definitions in packages/supabase/migrations (run.sh).
--
-- Rules under test:
--   a practice order (orders.guide_practice) writes no line: not when it is
--   made, not at a step, not at an edit, and it does not push a small change
--   of real orders into the "many orders" line;
--   the merchant's own test order from the store keeps its lines, like a real one;
--   a real order's lines stay as they were: made, new status, many at once,
--   edited by a person, edited by the shopper on their own order page, and
--   nothing for a price an automation changed.

\set ON_ERROR_STOP 1

CREATE TRIGGER trigger_log_order_notification AFTER INSERT ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.log_order_notification();
CREATE TRIGGER trg_log_order_update_notifications AFTER UPDATE ON public.orders
    REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
    FOR EACH STATEMENT EXECUTE FUNCTION public.log_order_update_notifications();

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- The lines written since the last look, then a clean bell.
CREATE FUNCTION pg_temp.lines() RETURNS text LANGUAGE plpgsql AS $$
DECLARE said text;
BEGIN
  SELECT coalesce(string_agg(type || ' ' || coalesce(entity_label, payload ->> 'count') || ' by ' || actor_name, ', ' ORDER BY entity_label, type), '')
    INTO said FROM public.notifications;
  DELETE FROM public.notifications;
  RETURN said;
END $$;

INSERT INTO public.user_profiles (id, display_name) VALUES ('a1000000-0000-4000-8000-000000000001', 'Ali');

-- Made: the practice order is silent.
INSERT INTO public.orders (tenant_id, order_id, customer_name, source, is_test, guide_practice) VALUES
  ('aa000000-0000-4000-8000-00000000000a', 'P1', 'practice', 'manual',     true,  true),
  ('aa000000-0000-4000-8000-00000000000a', 'S1', 'own test', 'storefront', true,  false),
  ('aa000000-0000-4000-8000-00000000000a', 'R1', 'real',     'storefront', false, false);
SELECT pg_temp.check(pg_temp.lines() = 'order.created #R1 by Automation, order.created #S1 by Automation', 'made');

-- A checkout nobody finished is a lead, not a new order.
INSERT INTO public.orders (tenant_id, order_id, customer_name, source, status) VALUES ('aa000000-0000-4000-8000-00000000000a', 'L1', 'lead', 'storefront', 'pending_checkout');
SELECT pg_temp.check(pg_temp.lines() = 'order.lead #L1 by Automation', 'an unfinished checkout');
DELETE FROM public.orders WHERE order_id = 'L1';

-- A step on each, as the owner.
SELECT set_config('test.uid', 'a1000000-0000-4000-8000-000000000001', false);
UPDATE public.orders SET status = 'confirmed';
SELECT pg_temp.check(pg_temp.lines() = 'order.status_changed #R1 by Ali, order.status_changed #S1 by Ali', 'a new status');

-- An edit on each: name, then price.
UPDATE public.orders SET customer_name = customer_name || ' 2';
SELECT pg_temp.check(pg_temp.lines() = 'order.updated #R1 by Ali, order.updated #S1 by Ali', 'a new name');
UPDATE public.orders SET price = 5000;
SELECT pg_temp.check(pg_temp.lines() = 'order.updated #R1 by Ali, order.updated #S1 by Ali', 'a price a person changed');
SELECT set_config('test.uid', '', false);
UPDATE public.orders SET price = 6000;
SELECT pg_temp.check(pg_temp.lines() = '', 'a price an automation changed');

-- The shopper, on their own order page.
SELECT set_config('fermi.order_event_actor', 'Customer', false);
UPDATE public.orders SET city = 'الكرادة' WHERE order_id IN ('P1', 'R1');
SELECT pg_temp.check(pg_temp.lines() = 'order.updated #R1 by Customer', 'an address the shopper changed');
SELECT set_config('fermi.order_event_actor', '', false);

-- Five real orders and one practice order at once: six changed, five count.
INSERT INTO public.orders (tenant_id, order_id, customer_name)
SELECT 'aa000000-0000-4000-8000-00000000000a', 'M' || n, 'many' FROM generate_series(1, 4) n;
SELECT pg_temp.lines();
UPDATE public.orders SET status = 'processing' WHERE order_id LIKE 'M%' OR order_id IN ('P1', 'R1');
SELECT pg_temp.check((SELECT count(*) = 5 AND bool_and(type = 'order.status_changed') FROM public.notifications), 'five lines, one each');
SELECT pg_temp.lines();

-- Six real ones and the practice order: one line that says six.
UPDATE public.orders SET status = 'in_transit';
SELECT pg_temp.check(pg_temp.lines() = 'order.bulk_status_changed 6 by Automation', 'many at once');
