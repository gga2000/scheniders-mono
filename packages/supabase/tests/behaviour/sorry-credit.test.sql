-- Behaviour test for the sorry credit (20261225114011_sorry_credit).
--
-- Rules under test:
--   staff give up to the shop's limit, counted on what waits on the number, so
--   two credits cannot pass it; an admin has no limit; a viewer cannot give;
--   a press sent twice gives once; amounts go in steps of 250;
--   an order takes the credit in the same call, the one that ends first goes
--   first, and what is not used stays;
--   an order priced with more credit than is left is refused with hint
--   CREDIT_CHANGED and nothing is placed; a repeat of the same order takes
--   nothing more;
--   an order cancelled before delivery gives it back; a delivered one keeps it;
--   an order holds it only up to its own discount: a lower discount or a split
--   gives the rest back, and undoing takes it again; a merge carries it along;
--   an order brought back after another one took its credit pays the difference,
--   unless it is paid, with the courier or delivered;
--   an unfinished checkout takes what waits when staff make an order of it, not
--   at "no answer", and never more than it costs;
--   a credit past its last day or taken back is not offered or spent;
--   a link tells only its own number's credit, and only its own shop's;
--   another shop's people see and change nothing; the browser reads no table
--   but its own shop's uses.

\set ON_ERROR_STOP 1

INSERT INTO public.tenants (id, name) VALUES
  ('40000000-0000-4000-8000-00000000000a', 'Store A'),
  ('40000000-0000-4000-8000-00000000000b', 'Store B');
INSERT INTO public.user_profiles VALUES
  ('50000000-0000-4000-8000-000000000001', 'Noor', 'noor@example.com'),
  ('50000000-0000-4000-8000-000000000002', NULL, 'ali@example.com');

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- Who is calling: staff (Noor), admin (Ali), or the server.
CREATE FUNCTION pg_temp.act(p_who text, p_shop text DEFAULT 'a') RETURNS void LANGUAGE sql AS $$
  SELECT set_config('test.role', CASE WHEN p_who = 'server' THEN 'service_role' ELSE 'authenticated' END, false),
         set_config('test.uid', CASE p_who WHEN 'admin' THEN '50000000-0000-4000-8000-000000000002' WHEN 'server' THEN '' ELSE '50000000-0000-4000-8000-000000000001' END, false),
         set_config('test.admin', CASE WHEN p_who = 'admin' THEN 'yes' ELSE '' END, false),
         set_config('test.viewer', CASE WHEN p_who = 'viewer' THEN 'yes' ELSE '' END, false),
         set_config('test.member_of', CASE WHEN p_who = 'server' THEN '' ELSE '40000000-0000-4000-8000-00000000000' || p_shop END, false);
$$;
-- The hint or code a call is refused with, or 'ok'.
CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE _hint text;
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS _hint = PG_EXCEPTION_HINT;
  RETURN coalesce(nullif(_hint, ''), SQLSTATE);
END $$;
CREATE FUNCTION pg_temp.give(p_phone text, p_amount integer, p_id uuid DEFAULT gen_random_uuid(), p_reason text DEFAULT 'late') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.give_customer_credit('40000000-0000-4000-8000-00000000000a', p_id, p_phone, 'Sara', p_amount, p_reason)
$$;
CREATE FUNCTION pg_temp.left_of(p_phone text, p_shop text DEFAULT 'a') RETURNS integer LANGUAGE sql AS $$
  SELECT public.customer_credit_left(('40000000-0000-4000-8000-00000000000' || p_shop)::uuid, p_phone)
$$;
-- An order placed with credit, in the store or typed by staff.
CREATE FUNCTION pg_temp.shop_order(p_phone text, p_credit integer, p_key text DEFAULT gen_random_uuid()::text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.create_storefront_order_with_credit(jsonb_build_object('phone', p_phone, 'idempotency_key', p_key,
    'items', '[]'::jsonb, 'discount_amount', 9000, 'credit_iqd', p_credit), '40000000-0000-4000-8000-00000000000a', '{}'::uuid[], 10)
$$;
CREATE FUNCTION pg_temp.typed_order(p_phone text, p_credit integer) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.create_order_with_credit(jsonb_build_object('phone', p_phone, 'idempotency_key', gen_random_uuid()::text,
    'items', '[]'::jsonb, 'discount_amount', 9000, 'credit_iqd', p_credit), '40000000-0000-4000-8000-00000000000a')
$$;
CREATE TEMP TABLE kept (name text PRIMARY KEY, v jsonb);

-- 1. Who may give, and how much.
SELECT pg_temp.act('staff');
SELECT pg_temp.check((SELECT (c->>'room_iqd')::int = 10000 AND (c->>'days')::int = 60 FROM public.customer_credit_card('40000000-0000-4000-8000-00000000000a', '07701110001') c), '1 staff start with 10,000 and 60 days');
SELECT pg_temp.check((pg_temp.give('+964 770 111 0001', 3000)->>'left_iqd')::int = 3000, '1a staff give 3,000, any spelling of the number');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.give('07701110001', 7250)$$) = 'CREDIT_OVER_LIMIT', '1b a second credit cannot pass the limit');
SELECT pg_temp.check((pg_temp.give('07701110001', 2000)->>'left_iqd')::int = 5000, '1c up to the limit');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.give('07701110001', 300)$$) = 'CREDIT_BAD_AMOUNT', '1d steps of 250');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.give('1234', 1000)$$) = 'CREDIT_NEEDS_PHONE', '1e a real mobile number');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.give('07701110002', 1000, gen_random_uuid(), 'because')$$) = '23514', '1f a known reason');
SELECT pg_temp.act('viewer');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.give('07701110002', 1000)$$) = '42501', '1g a viewer cannot give');
SELECT pg_temp.act('admin');
SELECT pg_temp.check((pg_temp.give('07701110002', 20000, '60000000-0000-4000-8000-000000000001')->>'left_iqd')::int = 20000, '1h an admin has no limit');
SELECT pg_temp.check((pg_temp.give('07701110002', 20000, '60000000-0000-4000-8000-000000000001')->>'left_iqd')::int = 20000, '1i the same press twice gives once');
SELECT pg_temp.act('staff', 'b');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.give('07701110002', 1000)$$) = '42501', '1j not another shop');

-- 2. The rules are the admin's.
SELECT pg_temp.act('staff');
SELECT pg_temp.check(pg_temp.try($$SELECT public.set_customer_credit_rules('40000000-0000-4000-8000-00000000000a', 90000, 60)$$) = '42501', '2a staff cannot lift their limit');
SELECT pg_temp.act('admin');
SELECT public.set_customer_credit_rules('40000000-0000-4000-8000-00000000000a', 2000, 30);
SELECT pg_temp.act('staff');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.give('07701110003', 2250)$$) = 'CREDIT_OVER_LIMIT', '2b the new limit holds');
INSERT INTO kept SELECT 'c3', pg_temp.give('07701110003', 2000);
SELECT pg_temp.check((SELECT (v->>'last_day')::date FROM kept WHERE name = 'c3') = (now() AT TIME ZONE 'Asia/Baghdad')::date + 30, '2c and the new last day');
SELECT pg_temp.check((SELECT (c->>'room_iqd')::int = 0 AND (c->>'can_give')::boolean FROM public.customer_credit_card('40000000-0000-4000-8000-00000000000a', '07701110003') c), '2d the card says nothing more may be given');
SELECT pg_temp.act('admin');
SELECT public.set_customer_credit_rules('40000000-0000-4000-8000-00000000000a', 10000, 60);

-- 3. An order takes it. Credits of 3,000 and 2,000 wait on 0001; make the
--    2,000 end first.
UPDATE public.customer_credits SET last_day = last_day - 10 WHERE phone_key = '07701110001' AND amount_iqd = 2000;
SELECT pg_temp.act('server');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.shop_order('07701110001', 5250)$$) = 'CREDIT_CHANGED', '3a more than is left is refused');
SELECT pg_temp.check((SELECT count(*) FROM public.orders) = 0, '3b and nothing is placed');
INSERT INTO kept SELECT 'o1', pg_temp.shop_order('0770 111 0001', 2500, 'key-1');
SELECT pg_temp.check(pg_temp.left_of('07701110001') = 2500, '3c the rest stays');
SELECT pg_temp.check((SELECT array_agg(u.amount_iqd ORDER BY c.amount_iqd) FROM public.customer_credit_uses u JOIN public.customer_credits c ON c.id = u.credit_id) = ARRAY[2000, 500], '3d the one that ends first went first');
SELECT pg_temp.check((pg_temp.shop_order('07701110001', 2500, 'key-1')->>'idempotent_replay')::boolean, '3e a repeat is the same order');
SELECT pg_temp.check(pg_temp.left_of('07701110001') = 2500, '3f and takes nothing more');
SELECT pg_temp.check((SELECT NOT (received ? 'credit_iqd') FROM public.orders WHERE idempotency_key = 'key-1'), '3g the order function never sees the key');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.shop_order('07701110001', 9001)$$) = '22023', '3h credit is part of the discount');
INSERT INTO kept SELECT 'o2', pg_temp.typed_order('07701110001', 2500);
SELECT pg_temp.check(pg_temp.left_of('07701110001') = 0, '3i an order staff typed takes it too');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.typed_order('07701110001', 250)$$) = 'CREDIT_CHANGED', '3j and no more than there is');
SELECT pg_temp.act('staff');
SELECT pg_temp.check(pg_temp.try($$SELECT pg_temp.typed_order('07701110002', 250)$$) = '42501', '3k the browser cannot place one itself');

-- 4. An order that dies gives it back; a delivered one does not.
UPDATE public.orders SET status = 'cancelled' WHERE idempotency_key = 'key-1';
SELECT pg_temp.check(pg_temp.left_of('07701110001') = 2500, '4a cancelled: back on the number');
UPDATE public.orders SET status = 'delivered', delivered_at = now() WHERE idempotency_key = 'key-1';
SELECT pg_temp.check(pg_temp.left_of('07701110001') = 0, '4b alive again: used again');
UPDATE public.orders SET status = 'rejected' WHERE idempotency_key = 'key-1';
SELECT pg_temp.check(pg_temp.left_of('07701110001') = 0, '4c delivered, then sent back: stays used');

-- 5. Its last day, and taking it back.
SELECT pg_temp.act('server');
UPDATE public.customer_credits SET last_day = (now() AT TIME ZONE 'Asia/Baghdad')::date WHERE phone_key = '07701110003';
SELECT pg_temp.check(pg_temp.left_of('07701110003') = 2000, '5a the last day still counts');
UPDATE public.customer_credits SET last_day = last_day - 1 WHERE phone_key = '07701110003';
SELECT pg_temp.check(pg_temp.left_of('07701110003') = 0, '5b the day after does not');
SELECT pg_temp.act('staff');
SELECT pg_temp.check(NOT public.take_back_customer_credit('40000000-0000-4000-8000-00000000000a', '60000000-0000-4000-8000-000000000001'), '5c staff cannot take back what the admin gave');
SELECT pg_temp.act('admin');
SELECT pg_temp.check(public.take_back_customer_credit('40000000-0000-4000-8000-00000000000a', '60000000-0000-4000-8000-000000000001'), '5d the admin can');
SELECT pg_temp.check(pg_temp.left_of('07701110002') = 0, '5e and nothing waits');

-- 6. The link.
SELECT pg_temp.act('staff');
INSERT INTO kept SELECT 'c4', pg_temp.give('07701110004', 4000);
SELECT pg_temp.act('server');
SELECT pg_temp.check((SELECT l.left_iqd = 4000 AND l.same_phone FROM kept k, public.customer_credit_by_link('40000000-0000-4000-8000-00000000000a', k.v->>'link_code', '+9647701110004') l WHERE k.name = 'c4'), '6a its own number');
SELECT pg_temp.check((SELECT l.left_iqd = 4000 AND NOT l.same_phone FROM kept k, public.customer_credit_by_link('40000000-0000-4000-8000-00000000000a', k.v->>'link_code', '07709999999') l WHERE k.name = 'c4'), '6b another number');
SELECT pg_temp.check((SELECT count(*) = 0 FROM kept k, public.customer_credit_by_link('40000000-0000-4000-8000-00000000000b', k.v->>'link_code', '07701110004') l WHERE k.name = 'c4'), '6c another shop');
SELECT pg_temp.check(pg_temp.left_of('07701110004', 'b') = 0, '6d nor on its number there');

-- 7. The book, and who reads what.
SELECT pg_temp.act('admin');
SELECT pg_temp.check((SELECT (b->>'given_month_iqd')::int = 11000 AND (b->>'used_month_iqd')::int = 5000 AND (b->>'waiting_iqd')::int = 4000 AND jsonb_array_length(b->'credits') = 5
                        FROM public.customer_credit_book('40000000-0000-4000-8000-00000000000a') b), '7a the month and what waits');
SELECT pg_temp.act('staff');
SELECT pg_temp.check(pg_temp.try($$SELECT public.customer_credit_book('40000000-0000-4000-8000-00000000000a')$$) = '42501', '7b the book is the admin''s');
SELECT pg_temp.act('staff', 'b');
SELECT pg_temp.check(pg_temp.try($$SELECT public.customer_credit_card('40000000-0000-4000-8000-00000000000a', '07701110004')$$) = '42501', '7c another shop sees no card');
SET ROLE authenticated;
SELECT pg_temp.check((SELECT count(*) FROM public.customer_credit_uses) = 0, '7d nor a use');
SELECT pg_temp.check(pg_temp.try('SELECT * FROM public.customer_credits') = '42501', '7e the browser reads no credit');
SELECT pg_temp.check(pg_temp.try($$SELECT public.customer_credit_left('40000000-0000-4000-8000-00000000000a', '07701110004')$$) = '42501', '7f and cannot ask by number');
RESET ROLE;
SELECT pg_temp.act('staff');
SET ROLE authenticated;
SELECT pg_temp.check((SELECT count(*) FROM public.customer_credit_uses) = 3, '7g its own shop''s uses it does');
RESET ROLE;
SET ROLE service_role;
SELECT pg_temp.check(public.customer_credit_left('40000000-0000-4000-8000-00000000000a', '07701110004') = 4000, '7h the store''s server asks');
RESET ROLE;

-- 8. An order holds credit only up to its own discount.
CREATE FUNCTION pg_temp.lines(p_pieces integer) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_array(jsonb_build_object('product_id', 'p1', 'name', 'Envoy', 'price', 10000, 'quantity', p_pieces))
$$;
-- A shop order of 10,000 a piece; _off is the whole discount, credit included.
CREATE FUNCTION pg_temp.sale(p_phone text, p_pieces integer, p_off integer, p_credit integer) RETURNS uuid LANGUAGE sql AS $$
  SELECT (public.create_order_with_credit(jsonb_build_object('phone', p_phone, 'idempotency_key', gen_random_uuid()::text, 'status', 'confirmed',
    'items', pg_temp.lines(p_pieces), 'price', p_pieces * 10000 - p_off, 'discount_amount', p_off, 'credit_iqd', p_credit),
    '40000000-0000-4000-8000-00000000000a')->>'id')::uuid
$$;
CREATE FUNCTION pg_temp.money(p_order uuid) RETURNS integer[] LANGUAGE sql AS $$
  SELECT ARRAY[price::int, discount_amount::int] FROM public.orders WHERE id = p_order
$$;
CREATE TEMP TABLE o (name text PRIMARY KEY, id uuid);
SELECT pg_temp.act('admin');
SELECT pg_temp.give('0770111000' || n, 5000) FROM generate_series(5, 9) n;
SELECT pg_temp.act('server');
INSERT INTO o SELECT 'split', pg_temp.sale('07701110005', 3, 7000, 5000);
UPDATE public.orders SET price = 27000, discount_amount = 3000 WHERE id = (SELECT id FROM o WHERE name = 'split');
SELECT pg_temp.check(pg_temp.left_of('07701110005') = 2000, '8a a lower discount gives the rest back');
UPDATE public.orders SET price = 23000, discount_amount = 7000 WHERE id = (SELECT id FROM o WHERE name = 'split');
SELECT pg_temp.check(pg_temp.left_of('07701110005') = 0, '8b put back, it is used again');
INSERT INTO kept SELECT 'split', public.split_order_atomic((SELECT id FROM o WHERE name = 'split'), pg_temp.lines(1), pg_temp.lines(2), '40000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(pg_temp.money((SELECT id FROM o WHERE name = 'split')) = ARRAY[7667, 2333] AND pg_temp.left_of('07701110005') = 2667, '8c a split gives back what the kept part does not hold');
SELECT public.unsplit_order_atomic((SELECT (v->>'split_log_id')::uuid FROM kept WHERE name = 'split'), '40000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(pg_temp.money((SELECT id FROM o WHERE name = 'split')) = ARRAY[23000, 7000] AND pg_temp.left_of('07701110005') = 0, '8d undoing the split takes it again');

-- Two orders that each hold part of one credit, merged.
INSERT INTO o SELECT 'keep', pg_temp.sale('07701110006', 1, 2000, 2000);
INSERT INTO o SELECT 'away', pg_temp.sale('07701110006', 1, 3000, 3000);
INSERT INTO kept SELECT 'merge', public.merge_orders_atomic((SELECT id FROM o WHERE name = 'keep'), (SELECT id FROM o WHERE name = 'away'), '40000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check((SELECT sum(u.amount_iqd) FROM public.customer_credit_uses u WHERE u.order_id = (SELECT id FROM o WHERE name = 'keep')) = 5000 AND pg_temp.left_of('07701110006') = 0, '8e the kept order holds both parts');
UPDATE public.orders SET price = 19000, discount_amount = 1000 WHERE id = (SELECT id FROM o WHERE name = 'keep');
SELECT pg_temp.check(pg_temp.left_of('07701110006') = 4000, '8f and gives back what its discount lost');
UPDATE public.orders SET price = 15000, discount_amount = 5000 WHERE id = (SELECT id FROM o WHERE name = 'keep');
SELECT public.unmerge_orders_atomic((SELECT (v->>'merge_log_id')::uuid FROM kept WHERE name = 'merge'), '40000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check((SELECT array_agg(u.amount_iqd ORDER BY o.name) FROM public.customer_credit_uses u JOIN o ON o.id = u.order_id WHERE o.name IN ('keep', 'away')) = ARRAY[3000, 2000], '8g undoing the merge puts each part back');
UPDATE public.orders SET status = 'cancelled' WHERE id = (SELECT id FROM o WHERE name = 'away');
SELECT pg_temp.check(pg_temp.left_of('07701110006') = 3000, '8h and each order answers for its own');

-- 9. Brought back after another order took it. A member does it, not the server.
INSERT INTO o SELECT 'first', pg_temp.sale('07701110007', 3, 6000, 5000);
SELECT pg_temp.act('staff');
SET ROLE authenticated;
UPDATE public.orders SET status = 'cancelled' WHERE phone = '07701110007';
UPDATE public.orders SET status = 'no_response' WHERE phone = '07701110007';
UPDATE public.orders SET status = 'confirmed' WHERE phone = '07701110007';
RESET ROLE;
SELECT pg_temp.act('server');
SELECT pg_temp.check(pg_temp.money((SELECT id FROM o WHERE name = 'first')) = ARRAY[24000, 6000] AND pg_temp.left_of('07701110007') = 0, '9a nobody else took it: the order is as it was');
UPDATE public.orders SET status = 'cancelled' WHERE id = (SELECT id FROM o WHERE name = 'first');
INSERT INTO o SELECT 'second', pg_temp.sale('07701110007', 1, 2000, 2000);
SELECT pg_temp.act('staff');
SET ROLE authenticated;
UPDATE public.orders SET status = 'confirmed' WHERE price = 24000 AND phone = '07701110007';
RESET ROLE;
SELECT pg_temp.act('server');
SELECT pg_temp.check(pg_temp.money((SELECT id FROM o WHERE name = 'first')) = ARRAY[26000, 4000] AND pg_temp.left_of('07701110007') = 0, '9b it keeps what is left of it and pays the rest');
UPDATE public.orders SET deleted_at = now() WHERE id = (SELECT id FROM o WHERE name = 'first');
UPDATE public.orders SET status = 'cancelled' WHERE id = (SELECT id FROM o WHERE name = 'second');
INSERT INTO o SELECT 'third', pg_temp.sale('07701110007', 1, 5000, 5000);
UPDATE public.orders SET deleted_at = NULL WHERE id = (SELECT id FROM o WHERE name = 'first');
SELECT pg_temp.check(pg_temp.money((SELECT id FROM o WHERE name = 'first')) = ARRAY[29000, 1000]
  AND NOT EXISTS (SELECT 1 FROM public.customer_credit_uses u WHERE u.order_id = (SELECT id FROM o WHERE name = 'first')), '9c from the trash, with nothing left: only the shop''s own discount stays');
UPDATE public.orders SET status = 'delivered', delivered_at = now() WHERE id = (SELECT id FROM o WHERE name = 'second');
SELECT pg_temp.check(pg_temp.money((SELECT id FROM o WHERE name = 'second')) = ARRAY[8000, 2000] AND pg_temp.left_of('07701110007') = 0, '9d a delivered one keeps the price it was paid');
INSERT INTO o SELECT 'paid', pg_temp.sale('07701110008', 1, 5000, 5000);
UPDATE public.orders SET status = 'cancelled', payment_status = 'prepaid' WHERE id = (SELECT id FROM o WHERE name = 'paid');
INSERT INTO o SELECT 'after paid', pg_temp.sale('07701110008', 1, 5000, 5000);
UPDATE public.orders SET status = 'confirmed' WHERE id = (SELECT id FROM o WHERE name = 'paid');
SELECT pg_temp.check(pg_temp.money((SELECT id FROM o WHERE name = 'paid')) = ARRAY[5000, 5000], '9e and so does a paid one');

-- 10. An unfinished checkout.
INSERT INTO public.orders (tenant_id, phone, status, price, items, abandoned_cart_at)
VALUES ('40000000-0000-4000-8000-00000000000a', '0770 111 0009', 'pending_checkout', 12000, '[]', now()),
       ('40000000-0000-4000-8000-00000000000a', '07701110009', 'no_response', 12000, '[]', NULL);
SELECT pg_temp.act('staff');
SET ROLE authenticated;
UPDATE public.orders SET status = 'confirmed' WHERE phone = '07701110009';
UPDATE public.orders SET status = 'no_response' WHERE phone = '0770 111 0009';
RESET ROLE;
SELECT pg_temp.act('server');
SELECT pg_temp.check(pg_temp.left_of('07701110009') = 5000, '10a no answer is not an order yet, and an order placed without credit takes none');
SELECT pg_temp.act('staff');
SET ROLE authenticated;
UPDATE public.orders SET status = 'confirmed' WHERE phone = '0770 111 0009';
RESET ROLE;
SELECT pg_temp.act('server');
SELECT pg_temp.check((SELECT price = 7000 AND discount_amount = 5000 FROM public.orders WHERE phone = '0770 111 0009') AND pg_temp.left_of('07701110009') = 0, '10b staff make an order of it: the credit comes off');
UPDATE public.orders SET status = 'cancelled' WHERE phone = '0770 111 0009';
UPDATE public.orders SET status = 'contacted' WHERE phone = '0770 111 0009';
SELECT pg_temp.check((SELECT price = 7000 AND discount_amount = 5000 FROM public.orders WHERE phone = '0770 111 0009') AND pg_temp.left_of('07701110009') = 0, '10c once');
SELECT pg_temp.act('admin');
SELECT pg_temp.give('07701110010', 5000);
INSERT INTO public.orders (tenant_id, phone, status, price, items, abandoned_cart_at)
VALUES ('40000000-0000-4000-8000-00000000000a', '07701110010', 'pending_checkout', 3000, '[]', now());
UPDATE public.orders SET status = 'new' WHERE phone = '07701110010';
SELECT pg_temp.act('server');
SELECT pg_temp.check((SELECT price = 0 AND discount_amount = 3000 FROM public.orders WHERE phone = '07701110010') AND pg_temp.left_of('07701110010') = 2000, '10d never more than it costs');

-- 11. The server, with its own rights and nothing more.
SELECT pg_temp.act('staff');
SELECT pg_temp.give('07701110011', 5000)->>'link_code' AS link \gset
SELECT pg_temp.act('server');
\set shop '''40000000-0000-4000-8000-00000000000a'''
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.check((SELECT l.left_iqd = 5000 AND l.same_phone FROM public.customer_credit_by_link(:shop, :'link', '07701110011') l), '11a reads the credit behind a link');
SELECT public.create_storefront_order_with_credit('{"phone":"07701110011","idempotency_key":"k11a","items":[],"discount_amount":2000,"credit_iqd":2000}', :shop, '{}', 10),
       public.create_order_with_credit('{"phone":"07701110011","idempotency_key":"k11b","items":[],"discount_amount":1000,"credit_iqd":1000}', :shop);
SELECT pg_temp.check((SELECT o.left_iqd = 2000 AND public.customer_credit_used(o.credit_id) = 3000 FROM public.customer_credit_open(:shop, '07701110011') o)
  AND public.customer_credit_left(:shop, '07701110011') = 2000
  AND (SELECT sum(public.customer_credit_held(u)) = 3000 FROM public.customer_credit_uses u JOIN public.customer_credits c ON c.id = u.credit_id WHERE c.link_code = :'link'), '11b and a store order and a typed one both take from it');
COMMIT;
