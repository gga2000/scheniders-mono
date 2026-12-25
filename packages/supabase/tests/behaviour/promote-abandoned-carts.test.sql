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

-- ---------------------------------------------------------------------------
-- Order path audit round 1: a lead is kept once, never lost, never reborn.
-- Each step is its own transaction, as the capture and the jobs are.
-- ---------------------------------------------------------------------------
CREATE TRIGGER trg_orders_abandoned_cart_before_insert BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_abandoned_cart_before_insert();
DELETE FROM public.abandoned_carts;
DELETE FROM public.orders;

CREATE FUNCTION pg_temp.capture(p_phone text, p_price int, p_name text DEFAULT NULL, p_gov text DEFAULT NULL, p_fee int DEFAULT NULL) RETURNS boolean LANGUAGE sql AS $$
  SELECT public.capture_storefront_cart('10000000-0000-4000-8000-00000000000a', p_phone,
    jsonb_build_array(jsonb_build_object('product_id', 'a0000000-0000-4000-8000-000000000002', 'quantity', 1, 'price', p_price)),
    p_price, 3600, p_gov, 'ar', NULL, p_name, NULL, NULL, p_fee)
$$;
CREATE FUNCTION pg_temp.idle() RETURNS void LANGUAGE sql AS $$
  UPDATE public.abandoned_carts SET updated_at = now() - interval '6 minutes' WHERE updated_at > now() - interval '5 minutes'
$$;

-- A1: a phone with no location survives the sweep; one from another source does not.
SELECT pg_temp.capture('07701111111', 5000);
SELECT pg_temp.idle();
SELECT pg_temp.check(public.promote_abandoned_carts(5) = 1, 'A1: the phone-only cart makes a card');
INSERT INTO public.orders (order_id, customer_name, phone, price, status, source, tenant_id, created_at)
VALUES ('imported', 'x', '07709999999', 1, 'new', 'manual', '10000000-0000-4000-8000-00000000000a', now() - interval '3 days');
UPDATE public.orders SET status = 'pending_checkout' WHERE order_id = 'imported';
SELECT count(*) FROM public.sweep_abandoned_carts();
SELECT pg_temp.check((SELECT deleted_at IS NULL FROM public.orders WHERE phone = '07701111111'), 'A1: the sweep keeps a store lead without a location');
SELECT pg_temp.check((SELECT abandoned_cart_outcome = 'junk_location' AND deleted_at IS NOT NULL FROM public.orders WHERE order_id = 'imported'),
  'A1: the sweep still trashes another source''s card without a location');

-- A3 + A4: more typed while the card is open and untouched reaches the card, fee included.
UPDATE public.orders SET created_at = now() - interval '1 hour' WHERE phone = '07701111111';
SELECT pg_temp.capture('07701111111', 9000, 'Sara', 'BGD', 5000);
UPDATE public.abandoned_carts SET updated_at = now() + interval '1 second' WHERE phone = '07701111111';
SELECT pg_temp.check(public.promote_abandoned_carts(5) = 0, 'A3: a cart still being filled does not touch the card');
ALTER TABLE public.orders DISABLE TRIGGER trg_orders_updated_at;
UPDATE public.orders SET updated_at = now() - interval '30 minutes' WHERE phone = '07701111111';
ALTER TABLE public.orders ENABLE TRIGGER trg_orders_updated_at;
UPDATE public.abandoned_carts SET updated_at = now() - interval '6 minutes' WHERE phone = '07701111111';
SELECT pg_temp.check(public.promote_abandoned_carts(5) = 0, 'A3: an open card is not doubled');
SELECT pg_temp.check((SELECT count(*) = 1 AND min(price) = 9000 AND min(customer_name) = 'Sara' AND min(governorate_code) = 'BGD'
    AND min(delivery_fee) = 5000 AND min(items->0->>'price') = '9000' FROM public.orders WHERE phone = '07701111111'), 'A3/A4: the open card follows the cart');

-- A card staff contacted is theirs.
ALTER TABLE public.orders DISABLE TRIGGER trg_orders_updated_at;
UPDATE public.orders SET contact_count = 1, last_contacted_at = now(), updated_at = now() - interval '30 minutes' WHERE phone = '07701111111';
ALTER TABLE public.orders ENABLE TRIGGER trg_orders_updated_at;
SELECT pg_temp.capture('07701111111', 1000);
SELECT pg_temp.idle();
SELECT public.promote_abandoned_carts(5);
SELECT pg_temp.check((SELECT count(*) = 1 AND min(price) = 9000 FROM public.orders WHERE phone = '07701111111'), 'A3: a card staff worked on stays as they left it');

-- A3: once the card is closed, coming back is a new lead.
UPDATE public.orders SET status = 'cancelled', created_at = now() - interval '3 days' WHERE phone = '07701111111';
SELECT pg_temp.capture('07701111111', 24000, 'Sara', 'BGD', 0);
SELECT pg_temp.idle();
SELECT pg_temp.check(public.promote_abandoned_carts(5) = 1, 'A3: a shopper who comes back after the card closed makes a new card');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.orders WHERE phone = '07701111111' AND status = 'pending_checkout' AND price = 24000), 'A3: the new card has the new cart');

-- A2: the purge of a trashed card does not bring its cart back.
DELETE FROM public.orders WHERE phone = '07701111111';
UPDATE public.abandoned_carts SET order_id = NULL, updated_at = now() - interval '31 days' WHERE phone = '07701111111';
SELECT pg_temp.check(public.promote_abandoned_carts(5) = 0, 'A2: a month-old cart is not a new lead');

-- A11: a shop taking no orders, and a cart that cannot become a card, hold up nobody else.
DELETE FROM public.abandoned_carts;
DELETE FROM public.orders;
INSERT INTO public.abandoned_carts (tenant_id, phone, items, subtotal_iqd, updated_at) VALUES
  ('10000000-0000-4000-8000-00000000000b', '07501111111', '[{"product_id":"x","quantity":1,"price":1}]', 1, now() - interval '20 minutes'),
  ('10000000-0000-4000-8000-00000000000a', '07701111112', '[{"product_id":"x","quantity":"many","price":1}]', 1, now() - interval '19 minutes'),
  ('10000000-0000-4000-8000-00000000000a', '07701111113', '[{"product_id":"x","name":"y","quantity":1,"price":1}]', 1, now() - interval '18 minutes');
DO $$
BEGIN
  PERFORM set_config('test.blocked', '10000000-0000-4000-8000-00000000000b', true);
  PERFORM pg_temp.check(public.promote_abandoned_carts(5) = 1, 'A11: only the good cart of an open shop makes a card');
END $$;
SELECT pg_temp.check((SELECT phone = '07701111113' FROM public.orders), 'A11: and it is that one');
SELECT pg_temp.check(public.promote_abandoned_carts(5) = 1, 'A11: the blocked shop''s cart waited and is promoted when it opens');

-- ---------------------------------------------------------------------------
-- Every cart function with the server's own rights, as the store calls them.
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public, auth TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
BEGIN;
SET LOCAL ROLE service_role;
SET LOCAL request.jwt.claims = '{"role": "service_role"}';
DO $$
DECLARE
  _t uuid := '10000000-0000-4000-8000-00000000000a';
  _lines jsonb := '[{"product_id":"x","name":"y","quantity":1,"price":1000}]';
BEGIN
  PERFORM public.capture_storefront_cart(_t, '07709999999', _lines, 1000, 1800, _delivery_fee_iqd => 5000);
  ASSERT (SELECT delivery_fee_iqd = 5000 FROM public.abandoned_carts WHERE phone = '07709999999'), 'the cart is kept with its delivery fee';
  UPDATE public.abandoned_carts SET updated_at = now() - interval '6 minutes' WHERE phone = '07709999999';
  ASSERT public.promote_abandoned_carts(5) >= 1, 'and becomes a card';
  ASSERT EXISTS (SELECT 1 FROM public.orders WHERE phone = '07709999999' AND status = 'pending_checkout'), 'its card is there';
  ASSERT public.abandoned_cart_order_items(_t, _lines)->0->>'name' = 'y', 'the lines are written as an order''s';
  ASSERT public.abandoned_cart_junk_reason('07709999999', NULL, NULL, NULL, 'storefront') IS NULL
     AND public.abandoned_cart_junk_reason('07709999999', NULL, NULL, NULL, 'manual') = 'junk_location', 'a phone from the store''s own form is kept without a place';
  PERFORM * FROM public.sweep_abandoned_carts();
END $$;
ROLLBACK;

-- A checkout left within a day of an order is that order's leftover, unless
-- the order was cancelled or refused: that shopper has none, and is a lead.
INSERT INTO public.orders (order_id, customer_name, phone, price, status, source, tenant_id)
SELECT s, 'x', '0770888000' || n, 1, s, 'storefront', '10000000-0000-4000-8000-00000000000a'
  FROM unnest(ARRAY['new', 'delivered', 'cancelled', 'rejected']) WITH ORDINALITY v(s, n);
INSERT INTO public.orders (order_id, customer_name, phone, price, status, source, tenant_id)
SELECT 'after ' || order_id, 'x', '+964' || substr(phone, 2), 1, 'pending_checkout', 'storefront', tenant_id FROM public.orders WHERE phone LIKE '0770888000%';
SELECT pg_temp.check((SELECT string_agg(order_id, ', ' ORDER BY order_id) = 'after cancelled, after rejected' FROM public.orders WHERE order_id LIKE 'after %' AND deleted_at IS NULL),
  'only the shopper whose order fell through is a lead');
SELECT pg_temp.check((SELECT bool_and(abandoned_cart_outcome = 'already_ordered') FROM public.orders WHERE order_id LIKE 'after %' AND deleted_at IS NOT NULL), 'the others are closed as ordered');

-- A card staff already called is never swept; the same order sent twice is one order.
INSERT INTO public.orders (order_id, customer_name, phone, price, status, source, tenant_id, created_at)
VALUES ('called', 'x', '07709999998', 1, 'pending_checkout', 'storefront', '10000000-0000-4000-8000-00000000000a', now() - interval '3 days');
UPDATE public.orders SET source = 'manual', contact_count = 1 WHERE order_id = 'called';
SELECT count(*) FROM public.sweep_abandoned_carts();
SELECT pg_temp.check((SELECT deleted_at IS NULL FROM public.orders WHERE order_id = 'called'), 'the sweep keeps a card staff already called');
DO $$
DECLARE
  a constant uuid := '10000000-0000-4000-8000-00000000000a';
  b constant uuid := '10000000-0000-4000-8000-00000000000b';
  d constant jsonb := '{"customer_name": "x", "phone": "07705550001", "price": 1000, "status": "new", "source": "storefront", "items": [], "idempotency_key": "k1"}';
  one jsonb; two jsonb; theirs jsonb;
BEGIN
  one := public.create_order_atomic(d, a);
  two := public.create_order_atomic(d, a);
  PERFORM pg_temp.check(one ->> 'id' = two ->> 'id' AND (two ->> 'idempotent_replay')::boolean, 'the same key twice is one order');
  theirs := public.create_order_atomic(d, b);
  PERFORM pg_temp.check(theirs ->> 'id' <> one ->> 'id', 'and another shop may use the same key');
  BEGIN
    PERFORM public.create_order_atomic(d - 'idempotency_key' || jsonb_build_object('original_order_id', theirs ->> 'id'), a);
    RAISE EXCEPTION 'FAIL another shop''s order was taken as the original';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
END $$;

-- ---------------------------------------------------------------------------
-- Round 3 L3 and L4: a corrected number, and the shop's basket offer.
-- ---------------------------------------------------------------------------
DELETE FROM public.abandoned_carts;
DELETE FROM public.orders;
CREATE FUNCTION pg_temp.visit(p_phone text, p_visitor text, p_discount int DEFAULT 0, p_tenant uuid DEFAULT '10000000-0000-4000-8000-00000000000a') RETURNS boolean LANGUAGE sql AS $$
  SELECT public.capture_storefront_cart(p_tenant, p_phone,
    '[{"product_id": "a0000000-0000-4000-8000-000000000002", "quantity": 1, "price": 50000}]', 50000 - p_discount, 3600,
    _discount_iqd => p_discount, _visitor_key => p_visitor)
$$;
GRANT EXECUTE ON FUNCTION pg_temp.visit(text, text, int, uuid) TO service_role;
DO $$ BEGIN EXECUTE format('GRANT USAGE ON SCHEMA %I TO service_role', (SELECT nspname FROM pg_namespace WHERE oid = pg_my_temp_schema())); END $$;

SELECT pg_temp.visit('07701000004', 'v1', 5000);
SELECT pg_temp.idle();
SELECT public.promote_abandoned_carts(5);
SELECT pg_temp.check((SELECT price = 45000 AND discount_amount = 5000 FROM public.orders WHERE phone = '07701000004'), 'L4: the card costs what the shopper saw');
ALTER TABLE public.orders DISABLE TRIGGER trg_orders_updated_at;
UPDATE public.orders SET updated_at = now() - interval '30 minutes';
ALTER TABLE public.orders ENABLE TRIGGER trg_orders_updated_at;
SELECT pg_temp.visit('07701000004', 'v1', 0);
SELECT pg_temp.idle();
SELECT public.promote_abandoned_carts(5);
SELECT pg_temp.check((SELECT price = 50000 AND discount_amount = 0 FROM public.orders WHERE phone = '07701000004'), 'L4: and follows an offer that ended');

-- Other shoppers, another shop, and the same browser hours ago are left alone.
SELECT pg_temp.visit('07701000007', 'v2');
SELECT pg_temp.visit('07701000008', NULL);
SELECT pg_temp.visit('07701000009', 'v1', 0, '10000000-0000-4000-8000-00000000000b');
SELECT pg_temp.visit('07701000010', 'v3');
UPDATE public.abandoned_carts SET updated_at = now() - interval '2 hours' WHERE phone = '07701000010';
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.visit('07701000005', 'v1');
SELECT pg_temp.visit('07701000011', 'v3');
SELECT public.drop_visit_carts('10000000-0000-4000-8000-00000000000a', NULL, '07701000005');
COMMIT;
SELECT pg_temp.check((SELECT string_agg(right(phone, 2), ' ' ORDER BY phone) = '05 07 08 09 10 11' FROM public.abandoned_carts), 'L3: only the first number of this visit is let go');
SELECT pg_temp.check((SELECT deleted_at IS NOT NULL AND abandoned_cart_outcome = 'junk_phone' FROM public.orders WHERE phone = '07701000004'), 'L3: and its card is trashed as a wrong number');

-- The order comes under a number that was never captured; the card staff called stays.
SELECT pg_temp.idle();
SELECT public.promote_abandoned_carts(5);
UPDATE public.orders SET contact_count = 1 WHERE phone = '07701000007';
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.drop_visit_carts('10000000-0000-4000-8000-00000000000a', 'v1', '07701000006');
SELECT public.drop_visit_carts('10000000-0000-4000-8000-00000000000a', 'v2', '07701000006');
SELECT public.drop_visit_carts('10000000-0000-4000-8000-00000000000a', 'v3', '+964 770 100 0011');
COMMIT;
SELECT pg_temp.check((SELECT deleted_at IS NOT NULL FROM public.orders WHERE phone = '07701000005'), 'L3: an order under a third number lets the lead go');
SELECT pg_temp.check((SELECT deleted_at IS NULL FROM public.orders WHERE phone = '07701000007'), 'L3: a card staff called is theirs');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.abandoned_carts WHERE phone = '07701000011'), 'L3: the same number in another spelling is kept');

-- ---- Every cart failing is a broken job, and the run says so ------------------
DELETE FROM public.abandoned_carts;
DELETE FROM public.orders;
SELECT pg_temp.visit('07701000021', 'w1');
SELECT pg_temp.visit('07701000022', 'w2');
SELECT pg_temp.idle();
CREATE FUNCTION public.break_it() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'broken trigger'; END $$;
CREATE TRIGGER trg_break_it BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.break_it();
DO $$
BEGIN
  BEGIN
    PERFORM public.promote_abandoned_carts(5);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'promote_abandoned_carts: all 2 carts failed, the last with: broken trigger' THEN RAISE; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'a run that did nothing passed as good';
END $$;
DROP TRIGGER trg_break_it ON public.orders;
SELECT public.promote_abandoned_carts(5);
SELECT pg_temp.check((SELECT count(*) = 2 FROM public.abandoned_carts WHERE order_id IS NOT NULL), 'mended: both become leads');
