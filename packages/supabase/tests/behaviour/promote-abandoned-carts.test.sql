-- Behaviour test for promote_abandoned_carts (round 3, R3-WH-02), run
-- against the newest definitions in packages/supabase/migrations (run.sh).
-- Every check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- pg_cron runs the job ('SELECT public.promote_abandoned_carts(5);', every
-- minute) as postgres in a session with no JWT, so auth.role() is NULL there.
-- The promote makes its card through create_order_atomic, and both that and
-- mask_order_margin read a NULL role as the server's (their old service-role
-- form, kept on purpose). Were either switched to the strict form while the
-- job still runs with no JWT, every run would fail and the failure would show
-- only in cron.job_run_details. This suite runs the job the way pg_cron does.
--
-- Rules under test:
--   with no JWT, as postgres, a cart left idle past the wait becomes one
--   pending_checkout card: the shopper's phone, governorate, city and address,
--   «بدون اسم» when no name was typed, the cart's subtotal as its price, COD,
--   source storefront, the note «[سلة متروكة]», a server order number
--   (source 4) and the store's next sequence number; each line carries the
--   product's short name, the variant's name, the price the capture carries,
--   the picture and the tag colour;
--   a second capture for the same phone (in any spelling) joins that card
--   instead of adding one; each store's carts make that store's card;
--   a cart still being filled, one already recovered or linked, and an empty
--   one are left alone; a second run links nothing more;
--   the same job under a service role JWT works the same.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

INSERT INTO public.products (id, tenant_id, name, short_name, image_url, tag_color) VALUES
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'Marketing title', 'Ops name', 'https://cdn.test/p1.jpg', '#ff0000'),
  ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-00000000000a', 'Plain product', NULL, NULL, NULL),
  ('a0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-00000000000b', 'Store B product', 'B ops', NULL, NULL);
INSERT INTO public.product_variants (id, tenant_id, name) VALUES
  ('b0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', 'XL');

INSERT INTO public.abandoned_carts (id, tenant_id, phone, items, subtotal_iqd, governorate, customer_name, city, address, updated_at, recovered_at, order_id) VALUES
  -- Store A, idle 10 minutes, no name typed.
  ('c0000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', '07701234567',
   '[{"product_id": "a0000000-0000-4000-8000-000000000001", "variant_id": "b0000000-0000-4000-8000-000000000001", "name": "Shopper text", "quantity": 2, "price": 15000},
     {"product_id": "a0000000-0000-4000-8000-000000000002", "variant_id": "", "name": "Shopper text 2", "quantity": 1, "price": 5000}]',
   35000, 'BGD', NULL, 'Karrada', 'Street 1', now() - interval '10 minutes', NULL, NULL),
  -- The same phone, another spelling, captured a little later: joins that card.
  ('c0000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000a', '+964 770 123 4567',
   '[{"product_id": "a0000000-0000-4000-8000-000000000002", "quantity": 1, "price": 5000}]',
   5000, 'BGD', 'Ali', NULL, NULL, now() - interval '8 minutes', NULL, NULL),
  -- Still being filled (idle 2 minutes).
  ('c0000000-0000-4000-8000-00000000000c', '10000000-0000-4000-8000-00000000000a', '07801111111',
   '[{"product_id": "a0000000-0000-4000-8000-000000000002", "quantity": 1, "price": 5000}]',
   5000, 'BGD', NULL, NULL, NULL, now() - interval '2 minutes', NULL, NULL),
  -- Already recovered (the shopper ordered).
  ('c0000000-0000-4000-8000-00000000000d', '10000000-0000-4000-8000-00000000000a', '07802222222',
   '[{"product_id": "a0000000-0000-4000-8000-000000000002", "quantity": 1, "price": 5000}]',
   5000, 'BGD', NULL, NULL, NULL, now() - interval '30 minutes', now() - interval '20 minutes', NULL),
  -- Empty.
  ('c0000000-0000-4000-8000-00000000000e', '10000000-0000-4000-8000-00000000000a', '07803333333',
   '[]', 0, 'BGD', NULL, NULL, NULL, now() - interval '30 minutes', NULL, NULL),
  -- Store B, another phone.
  ('c0000000-0000-4000-8000-0000000000b1', '10000000-0000-4000-8000-00000000000b', '07504444444',
   '[{"product_id": "a0000000-0000-4000-8000-000000000003", "quantity": 3, "price": 2000}]',
   6000, 'ERB', 'Sara', 'Erbil', 'Road 2', now() - interval '15 minutes', NULL, NULL);

-- ---------------------------------------------------------------------------
-- As pg_cron runs it: postgres, no JWT.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  _a constant uuid := '10000000-0000-4000-8000-00000000000a';
  _b constant uuid := '10000000-0000-4000-8000-00000000000b';
  _linked integer;
  _card public.orders%ROWTYPE;
  _b_card public.orders%ROWTYPE;
BEGIN
  PERFORM pg_temp.check(auth.role() IS NULL AND current_user = 'postgres', 'the session is pg_cron''s: postgres with no JWT');

  _linked := public.promote_abandoned_carts(5);
  PERFORM pg_temp.check(_linked = 3, format('no JWT: three carts linked (got %s)', _linked));

  PERFORM pg_temp.check((SELECT count(*) FROM public.orders WHERE tenant_id = _a) = 1, 'no JWT: one card for store A''s phone');
  SELECT * INTO _card FROM public.orders WHERE tenant_id = _a;
  PERFORM pg_temp.check(_card.status = 'pending_checkout', 'card: pending_checkout');
  PERFORM pg_temp.check(_card.customer_name = 'بدون اسم', 'card: «بدون اسم» when no name was typed');
  PERFORM pg_temp.check(_card.phone = '07701234567' AND _card.governorate_code = 'BGD'
      AND _card.city = 'Karrada' AND _card.address_details = 'Street 1', 'card: the shopper''s phone and address');
  PERFORM pg_temp.check(_card.price = 35000 AND _card.payment_status = 'cod' AND _card.source = 'storefront'
      AND _card.priority = 'normal' AND _card.notes = '[سلة متروكة]', 'card: price, COD, source and note');
  PERFORM pg_temp.check(_card.order_id ~ '^4[0-9]{9}$', format('card: a server order number, source 4 (got %s)', _card.order_id));
  PERFORM pg_temp.check(_card.sequence_number = 1 AND _card.entered_by IS NULL, 'card: the store''s first sequence number, nobody typed it');
  PERFORM pg_temp.check(_card.items = '[
      {"product_id": "a0000000-0000-4000-8000-000000000001", "variant_id": "b0000000-0000-4000-8000-000000000001",
       "name": "Ops name", "variant_name": "XL", "quantity": 2, "price": 15000,
       "image_url": "https://cdn.test/p1.jpg", "tag_color": "#ff0000"},
      {"product_id": "a0000000-0000-4000-8000-000000000002", "variant_id": null,
       "name": "Plain product", "variant_name": null, "quantity": 1, "price": 5000}]'::jsonb,
    format('card: lines with the ops name, variant, price, picture and tag colour (got %s)', _card.items));

  PERFORM pg_temp.check((SELECT order_id FROM public.abandoned_carts WHERE id = 'c0000000-0000-4000-8000-00000000000a') = _card.id,
    'the cart is linked to its card');
  PERFORM pg_temp.check((SELECT order_id FROM public.abandoned_carts WHERE id = 'c0000000-0000-4000-8000-00000000000b') = _card.id,
    'the same phone in another spelling joins that card');
  PERFORM pg_temp.check((SELECT count(*) FROM public.abandoned_carts
      WHERE id IN ('c0000000-0000-4000-8000-00000000000c', 'c0000000-0000-4000-8000-00000000000d', 'c0000000-0000-4000-8000-00000000000e')
        AND order_id IS NULL) = 3, 'a cart still being filled, a recovered one and an empty one are left alone');

  SELECT * INTO _b_card FROM public.orders WHERE tenant_id = _b;
  PERFORM pg_temp.check(_b_card.customer_name = 'Sara' AND _b_card.price = 6000 AND _b_card.sequence_number = 1
      AND _b_card.items->0->>'name' = 'B ops', 'store B''s cart makes store B''s own card');
  PERFORM pg_temp.check((SELECT order_id FROM public.abandoned_carts WHERE id = 'c0000000-0000-4000-8000-0000000000b1') = _b_card.id,
    'store B''s cart is linked to its card');

  _linked := public.promote_abandoned_carts(5);
  PERFORM pg_temp.check(_linked = 0 AND (SELECT count(*) FROM public.orders) = 2, 'a second run links nothing more');
END $$;

-- ---------------------------------------------------------------------------
-- The same job under a service role JWT (should the job ever carry one).
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  _linked integer;
BEGIN
  UPDATE public.abandoned_carts SET updated_at = now() - interval '6 minutes'
   WHERE id = 'c0000000-0000-4000-8000-00000000000c';
  PERFORM set_config('request.jwt.claims', '{"role": "service_role"}', true);
  _linked := public.promote_abandoned_carts(5);
  PERFORM pg_temp.check(_linked = 1, format('service role: the cart now idle long enough is linked (got %s)', _linked));
  PERFORM pg_temp.check((SELECT o.status FROM public.orders o JOIN public.abandoned_carts c ON c.order_id = o.id
      WHERE c.id = 'c0000000-0000-4000-8000-00000000000c') = 'pending_checkout', 'service role: its card is made');
  PERFORM pg_temp.check((SELECT sequence_number FROM public.orders o JOIN public.abandoned_carts c ON c.order_id = o.id
      WHERE c.id = 'c0000000-0000-4000-8000-00000000000c') = 2, 'service role: the store''s next sequence number');
END $$;

-- A wait under one minute is refused.
DO $$
BEGIN
  BEGIN
    PERFORM public.promote_abandoned_carts(0);
    RAISE EXCEPTION 'FAIL a zero wait was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN
    NULL;
  END;
END $$;
