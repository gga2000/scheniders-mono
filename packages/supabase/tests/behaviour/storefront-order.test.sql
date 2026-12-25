-- Behaviour test for create_storefront_order (order path audit round 1: A5, A6,
-- A7): the repeat guard, points taken with the order, and the follow-ups saved
-- in the order's own transaction. See run.sh.
\set ON_ERROR_STOP 1

INSERT INTO public.tenants (id, name) VALUES ('41000000-0000-4000-8000-00000000000a', 'Store A');

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF; END $$;
CREATE FUNCTION pg_temp.line(p_product int, p_qty int, p_variant text DEFAULT NULL, p_more jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('product_id', '60000000-0000-4000-8000-' || lpad(p_product::text, 12, '0'),
    'quantity', p_qty, 'variant_id', p_variant, 'price', 1000) || p_more $$;
CREATE FUNCTION pg_temp.place(p_phone text, p_gov text, p_items jsonb, p_more jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE _r jsonb;
BEGIN
  _r := public.create_storefront_order(
    jsonb_build_object('phone', p_phone, 'idempotency_key', gen_random_uuid()::text, 'items', p_items, 'governorate_code', p_gov) || p_more,
    '41000000-0000-4000-8000-00000000000a',
    ARRAY(SELECT DISTINCT (l->>'product_id')::uuid FROM jsonb_array_elements(p_items) l), 10);
  -- What the fixture's create_order_atomic does not save.
  IF NOT coalesce((_r->>'duplicate_guard')::boolean, false) THEN
    UPDATE public.orders SET governorate_code = p_gov, address_details = p_more->>'address_details', delivery_slot = p_more->>'delivery_slot',
           discount_amount = coalesce((p_more->>'discount_amount')::numeric, 0) WHERE id = (_r->>'id')::uuid;
  END IF;
  RETURN _r;
END $$;
CREATE FUNCTION pg_temp.dup(r jsonb) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce((r->>'duplicate_guard')::boolean, false) $$;

-- The duplicate guard.
DO $$
DECLARE
  _p text := '07711111111';
  _items jsonb := jsonb_build_array(pg_temp.line(1, 1, 'red'), pg_temp.line(2, 2));
  _first jsonb; _r jsonb;
BEGIN
  _first := pg_temp.place(_p, 'BAG', _items);
  PERFORM pg_temp.check(NOT pg_temp.dup(_first), 'first order placed');
  _r := pg_temp.place('+9647711111111', 'BAG', jsonb_build_array(pg_temp.line(2, 2), pg_temp.line(1, 1, 'red')));
  PERFORM pg_temp.check(pg_temp.dup(_r) AND _r->>'id' = _first->>'id', 'same lines in another order and phone spelling: the first order');
  -- What the server or a later offer added is not the shopper's form.
  UPDATE public.orders SET items = items || jsonb_build_array(
      pg_temp.line(9, 1, NULL, '{"price": 0, "is_free_gift": true}'),
      pg_temp.line(8, 1, NULL, '{"added_after_order": "post_purchase_deal"}')) WHERE id = (_first->>'id')::uuid;
  PERFORM pg_temp.check(pg_temp.dup(pg_temp.place(_p, 'BAG', _items)), 'a gift and an after-order add-on do not hide a repeat');
  PERFORM pg_temp.check(NOT pg_temp.dup(pg_temp.place(_p, 'BAG', jsonb_build_array(pg_temp.line(1, 1, 'blue'), pg_temp.line(2, 2)))), 'another variant is a new order');
  PERFORM pg_temp.check(NOT pg_temp.dup(pg_temp.place(_p, 'BAG', jsonb_build_array(pg_temp.line(1, 2, 'red'), pg_temp.line(2, 2)))), 'another quantity is a new order');
  PERFORM pg_temp.check(NOT pg_temp.dup(pg_temp.place(_p, 'BAG', jsonb_build_array(pg_temp.line(1, 1, 'red')))), 'fewer lines is a new order');
  PERFORM pg_temp.check(NOT pg_temp.dup(pg_temp.place(_p, 'BAS', _items)), 'another governorate is a new order');
  PERFORM pg_temp.check(NOT pg_temp.dup(pg_temp.place('07722222222', 'BAG', _items)), 'another phone is a new order');
  PERFORM pg_temp.check(NOT pg_temp.dup(pg_temp.place(_p, 'BAG', jsonb_build_array(pg_temp.line(5, 1, NULL, jsonb_build_object('box_pieces', jsonb_build_array(pg_temp.line(6, 1), pg_temp.line(7, 1)))))))
    AND pg_temp.dup(pg_temp.place(_p, 'BAG', jsonb_build_array(pg_temp.line(5, 1, NULL, jsonb_build_object('box_pieces', jsonb_build_array(pg_temp.line(7, 1), pg_temp.line(6, 1)))))))
    AND NOT pg_temp.dup(pg_temp.place(_p, 'BAG', jsonb_build_array(pg_temp.line(5, 1, NULL, jsonb_build_object('box_pieces', jsonb_build_array(pg_temp.line(6, 1), pg_temp.line(4, 1))))))),
    'a box is the same only with the same pieces');
  UPDATE public.orders SET status = 'cancelled' WHERE phone = _p;
  PERFORM pg_temp.check(NOT pg_temp.dup(pg_temp.place(_p, 'BAG', _items)), 'a cancelled order is no repeat');
  UPDATE public.orders SET created_at = now() - interval '11 minutes' WHERE phone = _p;
  PERFORM pg_temp.check(NOT pg_temp.dup(pg_temp.place(_p, 'BAG', _items)), 'after the window it is a new order');
END $$;

-- The same things for somebody else, or put right, are a new order; the same
-- order again never is (order path audit round 3).
DO $$
DECLARE
  _items jsonb := jsonb_build_array(pg_temp.line(1, 1));
  _gift jsonb := '{"address_details": "Street 1, house 2", "delivery_slot": "am", "discount_amount": 3000, "on_create": {"scheduled_date": "2026-12-30", "gift": {"recipient_name": "R", "recipient_phone": "07744444444", "gift_anonymous": false, "gift_surprise": false}}}';
  _p text; c record;
BEGIN
  FOR c IN SELECT * FROM (VALUES
      (1, 'the same gift again', true, _gift),
      (2, 'spaces and lines in the address', true, _gift || '{"address_details": " Street 1,\n house  2"}'),
      (3, 'the receiver''s number spelled another way', true, jsonb_set(_gift, '{on_create,gift,recipient_phone}', '"+964 774 444 4444"')),
      (4, 'the once-per-phone offer went to the first one', true, _gift || '{"discount_amount": 0}'),
      (5, 'another receiver', false, jsonb_set(_gift, '{on_create,gift,recipient_phone}', '"07745555555"')),
      (6, 'for themselves', false, _gift || '{"on_create": {"scheduled_date": "2026-12-30"}}'),
      (7, 'a corrected address', false, _gift || '{"address_details": "Street 1, house 3"}'),
      (8, 'another day', false, jsonb_set(_gift, '{on_create,scheduled_date}', '"2026-12-31"')),
      (9, 'another hour', false, _gift || '{"delivery_slot": "pm"}'),
      (10, 'a code added on the second try', false, _gift || '{"discount_amount": 5000}')) v(n, label, same, more) LOOP
    _p := '077121212' || lpad(c.n::text, 2, '0');
    PERFORM pg_temp.place(_p, 'BAG', _items, _gift);
    PERFORM pg_temp.check(pg_temp.dup(pg_temp.place(_p, 'BAG', _items, c.more)) = c.same, c.label);
  END LOOP;
END $$;

-- What is saved with the order.
DO $$
DECLARE
  _t uuid := '41000000-0000-4000-8000-00000000000a';
  _p text := '07733333333';
  _items jsonb := jsonb_build_array(pg_temp.line(1, 1));
  _more jsonb := '{"redeem_points": 300, "referral": {"code": "FRIEND", "discount_iqd": 5000},
    "on_create": {"scheduled_date": "2026-12-30", "gift": {"gift_message": "hi", "gift_anonymous": true, "gift_surprise": false,
      "recipient_name": "R", "recipient_phone": "07744444444", "payer": "sender"}}}';
  _r jsonb; _n bigint; _o public.orders%ROWTYPE;
BEGIN
  INSERT INTO public.referral_codes (tenant_id, phone, code) VALUES (_t, '07755555555', 'FRIEND');
  -- Too few points: nothing at all is kept.
  INSERT INTO public.customer_points VALUES (_t, _p, 299, now());
  BEGIN
    PERFORM pg_temp.place(_p, 'BAG', _items, _more);
    RAISE EXCEPTION 'FAIL short balance placed';
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.check(SQLERRM = 'insufficient_points', 'short balance refused: ' || SQLERRM);
  END;
  PERFORM pg_temp.check(NOT EXISTS (SELECT 1 FROM public.orders WHERE phone = _p)
    AND (SELECT balance FROM public.customer_points WHERE phone = _p) = 299, 'a refusal places nothing and takes nothing');

  UPDATE public.customer_points SET balance = 500 WHERE phone = _p;
  _r := pg_temp.place(_p, 'BAG', _items, _more || '{"idempotency_key": "k1"}');
  SELECT * INTO _o FROM public.orders WHERE id = (_r->>'id')::uuid;
  PERFORM pg_temp.check(_o.scheduled_date = '2026-12-30' AND _o.is_gift AND _o.gift_message = 'hi' AND _o.gift_anonymous
    AND NOT _o.gift_surprise AND _o.recipient_name = 'R' AND _o.recipient_phone = '07744444444' AND _o.payer = 'sender' AND NOT _o.is_test,
    'delivery day and gift are on the order');
  PERFORM pg_temp.check((SELECT balance FROM public.customer_points WHERE phone = _p) = 200
    AND (SELECT count(*) = 1 AND min(delta) = -300 AND min(reason) = 'redeem' FROM public.customer_points_ledger WHERE order_id = _o.id), 'points taken once, against the order');
  PERFORM pg_temp.check((SELECT count(*) = 1 AND min(referrer_phone) = '07755555555' AND min(referee_phone) = _p AND min(discount_iqd) = 5000
    FROM public.referrals WHERE order_id = _o.id), 'the referral is recorded');
  PERFORM pg_temp.check(NOT _o.received ?| ARRAY['redeem_points', 'on_create', 'referral'], 'create_order_atomic never sees them');

  _r := pg_temp.place(_p, 'BAG', _items, _more || '{"idempotency_key": "k1"}');
  PERFORM pg_temp.check((_r->>'idempotent_replay')::boolean AND (SELECT balance FROM public.customer_points WHERE phone = _p) = 200
    AND (SELECT count(*) FROM public.referrals) = 1, 'a resend repeats none of it');

  -- A half-filled checkout is not a first order; a real one is.
  INSERT INTO public.orders (tenant_id, order_id, status, phone, items) VALUES (_t, 'cart', 'pending_checkout', '07756565656', '[]');
  PERFORM pg_temp.check((SELECT ok FROM public.referral_check(_t, 'friend', '07756565656')), 'an unfinished checkout keeps the friend''s code');
  UPDATE public.orders SET status = 'new' WHERE order_id = 'cart';
  PERFORM pg_temp.check((SELECT reason = 'not_first_order' FROM public.referral_check(_t, 'friend', '07756565656')), 'the second order does not get it');

  -- The checkout deployed before this: writes the referral row itself.
  _r := pg_temp.place('07766666666', 'BAG', _items, '{"referral": {"code": "FRIEND"}}');
  PERFORM pg_temp.check(_r->>'id' IS NOT NULL AND (SELECT count(*) FROM public.referrals) = 1, 'the older checkout is served as before');
  _r := pg_temp.place('07777777777', 'BAG', _items, '{"on_create": {"is_test": true}}');
  PERFORM pg_temp.check((SELECT is_test AND NOT is_gift AND scheduled_date IS NULL FROM public.orders WHERE id = (_r->>'id')::uuid), 'a draft view order is a test');
END $$;

-- The same call with the server's own rights, as the store places it.
GRANT USAGE ON SCHEMA public, auth TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
BEGIN;
SET LOCAL ROLE service_role;
SELECT reason FROM public.referral_check('10000000-0000-4000-8000-000000000001', 'none', '07700000000');
DO $$
DECLARE
  _items jsonb := '[{"product_id":"60000000-0000-4000-8000-000000000001","quantity":1,"price":1000}]';
  _r jsonb;
BEGIN
  _r := public.create_storefront_order(jsonb_build_object('phone', '07788888888', 'idempotency_key', 'server-1', 'items', _items),
    '41000000-0000-4000-8000-00000000000a', ARRAY['60000000-0000-4000-8000-000000000001'::uuid], 10);
  ASSERT _r->>'id' IS NOT NULL, 'the server places an order: ' || _r;
  ASSERT public.storefront_order_lines_key(_items || _items) IS NOT NULL
     AND public.storefront_order_lines_key(_items) <> public.storefront_order_lines_key(jsonb_set(_items, '{0,quantity}', '2')), 'two pieces are not the same order as one';
END $$;
ROLLBACK;
