-- Behaviour test: the confirm helper («مساعد التأكيد») offers a deal or an
-- add-on only inside its dates (offers phase 2), the same rule the store
-- follows. Every check raises on a wrong result (see run.sh).

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- 'available' when the helper would offer it, else the error it raised.
CREATE FUNCTION pg_temp.try(p_source text, p_offer uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  o public.orders;
  r record;
BEGIN
  SELECT * INTO o FROM public.orders LIMIT 1;
  SELECT * INTO r FROM public.confirm_helper_offer(o, p_source, p_offer);
  RETURN 'available';
EXCEPTION WHEN raise_exception THEN
  RETURN SQLERRM;
END $$;

-- Shop T: the order has A (paid); B is the offered product, 20,000.
INSERT INTO public.products (id, tenant_id, name, price) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'A', 30000),
  ('bbbbbbbb-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'B', 20000);
INSERT INTO public.orders (tenant_id, items) VALUES
  ('00000000-0000-0000-0000-0000000000a1',
   '[{"product_id":"aaaaaaaa-0000-0000-0000-000000000001","price":30000,"quantity":1}]');

-- Deals: always on, not started yet, ended, running now.
INSERT INTO public.post_purchase_offers (id, tenant_id, offer_product_id, offer_price, trigger_product_ids, starts_at, ends_at) VALUES
  ('d0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-000000000002', 18000, '{aaaaaaaa-0000-0000-0000-000000000001}', NULL, NULL),
  ('d0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-000000000002', 18000, '{aaaaaaaa-0000-0000-0000-000000000001}', now() + interval '1 day', NULL),
  ('d0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-000000000002', 18000, '{aaaaaaaa-0000-0000-0000-000000000001}', NULL, now() - interval '1 minute'),
  ('d0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-000000000002', 18000, '{aaaaaaaa-0000-0000-0000-000000000001}', now() - interval '1 day', now() + interval '1 day');

-- Add-ons the same way.
INSERT INTO public.product_order_bumps (id, tenant_id, product_id, bump_product_id, fixed_price, starts_at, ends_at) VALUES
  ('b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 18000, NULL, NULL),
  ('b0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 18000, now() + interval '1 day', NULL),
  ('b0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 18000, NULL, now() - interval '1 minute'),
  ('b0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 18000, now() - interval '1 day', now() + interval '1 day');

SELECT pg_temp.check(pg_temp.try('deal', 'd0000000-0000-0000-0000-000000000001') = 'available', 'deal with no dates is offered');
SELECT pg_temp.check(pg_temp.try('deal', 'd0000000-0000-0000-0000-000000000002') = 'offer_not_available', 'deal before its start is refused');
SELECT pg_temp.check(pg_temp.try('deal', 'd0000000-0000-0000-0000-000000000003') = 'offer_not_available', 'deal after its end is refused');
SELECT pg_temp.check(pg_temp.try('deal', 'd0000000-0000-0000-0000-000000000004') = 'available', 'deal inside its dates is offered');
SELECT pg_temp.check(pg_temp.try('bump', 'b0000000-0000-0000-0000-000000000001') = 'available', 'add-on with no dates is offered');
SELECT pg_temp.check(pg_temp.try('bump', 'b0000000-0000-0000-0000-000000000002') = 'offer_not_available', 'add-on before its start is refused');
SELECT pg_temp.check(pg_temp.try('bump', 'b0000000-0000-0000-0000-000000000003') = 'offer_not_available', 'add-on after its end is refused');
SELECT pg_temp.check(pg_temp.try('bump', 'b0000000-0000-0000-0000-000000000004') = 'available', 'add-on inside its dates is offered');
