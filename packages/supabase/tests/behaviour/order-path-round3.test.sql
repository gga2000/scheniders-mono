-- Order path, round 3 (25 Dec 2026): what an order may no longer do once pieces
-- or money moved, and what Prime and the timers must notice. See run.sh.
\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF; END $$;
CREATE FUNCTION pg_temp.refused(p_sql text, p_words text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF position(p_words IN SQLERRM) = 0 THEN RAISE EXCEPTION 'FAIL %: %', p_label, SQLERRM; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL % (went through)', p_label;
END $$;
CREATE FUNCTION pg_temp.oid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.pid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('c0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.line(p int, q int, more jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('product_id', pg_temp.pid(p), 'name', 'p' || p, 'quantity', q, 'price', 10000) || more $$;
CREATE FUNCTION pg_temp.shelf(n int) RETURNS int LANGUAGE sql AS $$ SELECT stock_quantity FROM public.products WHERE id = pg_temp.pid(n) $$;
-- Sets one thing on one order.
CREATE FUNCTION pg_temp.put(n int, p_set text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE format('UPDATE public.orders SET %s WHERE id = %L', p_set, pg_temp.oid(n)); END $$;
CREATE FUNCTION pg_temp.parcel(n int) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws(' ', CASE WHEN cancel_needed_at IS NOT NULL THEN 'cancel' END, CASE WHEN push_needed_at IS NOT NULL THEN 'push' END)
    FROM public.prime_shipments WHERE order_id = pg_temp.oid(n) $$;

CREATE TRIGGER orders_guard_exchanged_original_status BEFORE UPDATE OF status ON public.orders FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.orders_guard_exchanged_original_status();
CREATE TRIGGER trg_orders_abandoned_cart_before_update BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_abandoned_cart_before_update();
CREATE TRIGGER trg_inv_order_changed AFTER INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.inv_order_changed();

INSERT INTO public.tenants VALUES ('10000000-0000-4000-8000-000000000001', '{}');
INSERT INTO public.products (id, tenant_id, stock_quantity) SELECT pg_temp.pid(n), '10000000-0000-4000-8000-000000000001', 10 FROM generate_series(1, 9) n;

-- ---- A refund or swap whose piece is back cannot be called off -------------
INSERT INTO public.orders (id, order_id, status, items, price) VALUES
  (pg_temp.oid(1), '1', 'delivered', jsonb_build_array(pg_temp.line(1, 1), pg_temp.line(2, 2)), 30000);
INSERT INTO public.orders (id, order_id, status, is_return, original_order_id, price) VALUES
  (pg_temp.oid(2), 'RTN-1-1', 'in_transit', true, pg_temp.oid(1), -10000);
INSERT INTO public.after_sale_items (tenant_id, order_id, original_order_id, direction, original_line_index, product_id, name, unit_price, qty, amount, expects_back)
VALUES ('10000000-0000-4000-8000-000000000001', pg_temp.oid(2), pg_temp.oid(1), 'back', 1, pg_temp.pid(2), 'p2', 10000, 1, 10000, true);
DO $$ BEGIN
  -- Nothing is back yet: it can be called off, and brought back.
  PERFORM pg_temp.put(2, 'status = ''refund_failed'''), pg_temp.put(2, 'status = ''in_transit''');
  UPDATE public.after_sale_items SET received_at = now() WHERE order_id = pg_temp.oid(2);
  PERFORM pg_temp.refused(format('SELECT pg_temp.put(2, %L)', what), 'already taken in', what)
     FROM unnest(ARRAY['status = ''cancelled''', 'status = ''refund_failed''', 'status = ''rejected''', 'deleted_at = now()']) what;
  PERFORM pg_temp.refused('DELETE FROM public.orders WHERE id = pg_temp.oid(2)', 'already taken in', 'deleted for good');
  PERFORM pg_temp.put(2, 'status = ''refund_delivered'''), pg_temp.put(2, 'notes = ''x''');
END $$;

-- ---- The sale keeps what the refund points at ------------------------------
DO $$
DECLARE a jsonb := pg_temp.line(1, 1); b jsonb := pg_temp.line(2, 2);
BEGIN
  PERFORM pg_temp.refused(format('SELECT pg_temp.put(1, %L)', format('items = %L', items)), 'its line stays as it was sold', label)
     FROM (VALUES (jsonb_build_array(b, a), 'the lines change places'), (jsonb_build_array(b), 'the line before it goes'),
                  (jsonb_build_array(a), 'its own line goes'), ('[]', 'no lines'),
                  (jsonb_build_array(a, pg_temp.line(3, 2)), 'another product in its place'),
                  (jsonb_build_array(a, b || '{"variant_id": "c0000000-0000-4000-8000-000000000040"}'), 'another size'),
                  (jsonb_build_array(a, b || '{"quantity": 0}'), 'fewer pieces than went back')) v(items, label);
  -- What the refund does not point at is free.
  PERFORM pg_temp.put(1, format('items = %L', jsonb_build_array(pg_temp.line(3, 1), b || '{"quantity": 1, "note": "blue box"}', a)));
  PERFORM pg_temp.put(1, format('items = %L', jsonb_build_array(a, b)));

  PERFORM pg_temp.refused('SELECT pg_temp.put(1, ''price = 9999'')', 'already gave 10000 IQD back', 'below what went back');
  PERFORM pg_temp.put(1, 'price = 10000'), pg_temp.put(1, 'price = 30000');

  -- Out of "delivered" every piece would go back on the shelf, that one twice.
  PERFORM pg_temp.refused(format('SELECT pg_temp.put(1, %L)', 'status = ''' || s || ''''), 'has an exchange or return', 'delivered to ' || s)
     FROM unnest(ARRAY['in_transit', 'confirmed', 'new', 'return_pending', 'rejected']) s;
  PERFORM pg_temp.put(1, 'status = ''completed'''), pg_temp.put(1, 'status = ''delivered''');
END $$;
-- The intake undone, then the refund called off: the sale is an ordinary one.
UPDATE public.after_sale_items SET received_at = NULL WHERE order_id = pg_temp.oid(2);
SELECT pg_temp.put(1, 'status = ''in_transit'''), pg_temp.put(1, 'status = ''delivered''');
SELECT pg_temp.refused('SELECT pg_temp.put(1, ''items = ''''[]'''''')', 'its line stays as it was sold', 'an open refund already holds its line');
SELECT pg_temp.put(2, 'status = ''cancelled''');
SELECT pg_temp.put(1, 'items = ''[]'', price = 0');

-- A swap: 30,000 paid, 5,000 more for another piece, and that one came back.
INSERT INTO public.orders (id, order_id, status, items, price, is_replacement, original_order_id) VALUES
  (pg_temp.oid(3), '3', 'delivered', jsonb_build_array(pg_temp.line(4, 1)), 30000, false, NULL),
  (pg_temp.oid(4), 'RPL-3-1', 'delivered', jsonb_build_array(pg_temp.line(5, 1)), 5000, true, pg_temp.oid(3)),
  (pg_temp.oid(5), 'RTN-3-1', 'confirmed', '[]', -34000, false, pg_temp.oid(3));
UPDATE public.orders SET is_return = true WHERE id = pg_temp.oid(5);
INSERT INTO public.after_sale_items (tenant_id, order_id, original_order_id, direction, original_line_index, product_id, name, unit_price, qty, amount, expects_back) VALUES
  ('10000000-0000-4000-8000-000000000001', pg_temp.oid(4), pg_temp.oid(3), 'back', 0, pg_temp.pid(4), 'p4', 30000, 1, 30000, true),
  ('10000000-0000-4000-8000-000000000001', pg_temp.oid(5), pg_temp.oid(4), 'back', 0, pg_temp.pid(5), 'p5', 35000, 1, 34000, true);
SELECT pg_temp.put(4, 'price = 4000');
SELECT pg_temp.refused('SELECT pg_temp.put(4, ''price = 3999'')', 'already gave 34000 IQD back', 'a swap counts what was paid before it too');

-- The trash is emptied, and a whole shop goes, without asking.
UPDATE public.after_sale_items SET received_at = now() WHERE order_id = pg_temp.oid(5);
INSERT INTO public.orders (id, order_id, status, is_return, deleted_at) VALUES (pg_temp.oid(6), 'RTN-9', 'cancelled', true, now());
INSERT INTO public.after_sale_items (tenant_id, order_id, original_order_id, direction, qty, received_at) VALUES ('10000000-0000-4000-8000-000000000001', pg_temp.oid(6), pg_temp.oid(3), 'back', 1, now());
DELETE FROM public.orders WHERE id = pg_temp.oid(6);
BEGIN;
DELETE FROM public.tenants;
DELETE FROM public.orders WHERE id = pg_temp.oid(5);
ROLLBACK;

-- ---- Undo of a split after the desk wrote the returned half off -------------
INSERT INTO public.orders (id, order_id, status, items, price) VALUES
  (pg_temp.oid(10), '10', 'delivered', jsonb_build_array(pg_temp.line(6, 1)), 10000), (pg_temp.oid(11), '10-R', 'in_transit', jsonb_build_array(pg_temp.line(6, 1)), 10000);
UPDATE public.orders SET status = 'rejected' WHERE id = pg_temp.oid(11);
INSERT INTO public.order_split_log (tenant_id, original_order_id, return_order_id, original_before)
VALUES ('10000000-0000-4000-8000-000000000001', pg_temp.oid(10), pg_temp.oid(11), jsonb_build_object('items', jsonb_build_array(pg_temp.line(6, 2)), 'price', 20000, 'status', 'in_transit'));
CREATE FUNCTION pg_temp.take_in(n int, p int, dest text) RETURNS void LANGUAGE sql AS $$
  SELECT public.process_return(pg_temp.oid(n), '10000000-0000-4000-8000-000000000001', 'x', 'desk', NULL,
    jsonb_build_array(jsonb_build_object('product_id', pg_temp.pid(p), 'quantity', 1, 'dest', dest))) $$;
SELECT pg_temp.check(pg_temp.shelf(6) = 9, 'one bought, one back');
SELECT pg_temp.take_in(11, 6, 'write_off');
SELECT pg_temp.check(pg_temp.shelf(6) = 8, 'the broken one is off the shelf');
SELECT pg_temp.refused('SELECT public.unsplit_order_atomic(id, tenant_id) FROM public.order_split_log', 'undo that first', 'the split waits for the desk');
SELECT public.undo_return(pg_temp.oid(11), '10000000-0000-4000-8000-000000000001');
UPDATE public.orders SET status = 'rejected' WHERE id = pg_temp.oid(11);
SELECT public.unsplit_order_atomic(id, tenant_id) FROM public.order_split_log;
SELECT pg_temp.check(pg_temp.shelf(6) = 8 AND (SELECT status = 'in_transit' AND price = 20000 FROM public.orders WHERE id = pg_temp.oid(10)), 'both are with the courier again');

-- ---- What Prime hears about -------------------------------------------------
INSERT INTO public.orders (id, order_id, status) SELECT pg_temp.oid(20 + n), (20 + n)::text, 'in_transit' FROM generate_series(0, 9) n;
INSERT INTO public.prime_shipments (order_id, tenant_id) SELECT pg_temp.oid(20 + n), '10000000-0000-4000-8000-000000000001' FROM generate_series(0, 9) n;
SELECT pg_temp.check(pg_temp.parcel(20) = 'push', 'a new parcel is compared once with its order');
UPDATE public.prime_shipments SET push_needed_at = NULL;
DO $$
DECLARE s text; n int := 20;
BEGIN
  FOREACH s IN ARRAY ARRAY['rejected', 'refund_failed', 'new', 'suspended', 'cancelled'] LOOP
    PERFORM pg_temp.put(n, format('status = %L', s));
    PERFORM pg_temp.check(pg_temp.parcel(n) = 'cancel', 'in transit to ' || s || ': stop the parcel, not ' || pg_temp.parcel(n));
    n := n + 1;
  END LOOP;
  FOREACH s IN ARRAY ARRAY['parcel_count = 2', 'is_gift = true', 'payer = ''sender''', 'recipient_name = ''R''', 'recipient_phone = ''07700000000''', 'price = 5'] LOOP
    PERFORM pg_temp.put(25, s);
    PERFORM pg_temp.check(pg_temp.parcel(25) = 'push', s || ': Prime has the old one');
    UPDATE public.prime_shipments SET push_needed_at = NULL;
  END LOOP;
  PERFORM pg_temp.put(25, 'is_archived = true'), pg_temp.put(26, 'status = ''delivered'''), pg_temp.put(27, 'status = ''return_pending''');
  PERFORM pg_temp.check(pg_temp.parcel(25) = '' AND pg_temp.parcel(26) = '' AND pg_temp.parcel(27) = '', 'nothing for Prime in these');
END $$;
-- Changed while Prime was still making the parcel.
INSERT INTO public.orders (id, order_id, status, deleted_at) VALUES (pg_temp.oid(30), '30', 'cancelled', NULL), (pg_temp.oid(31), '31', 'confirmed', now()), (pg_temp.oid(32), '32', 'rejected', NULL), (pg_temp.oid(33), '33', 'confirmed', NULL);
INSERT INTO public.prime_shipments (order_id, tenant_id) SELECT pg_temp.oid(n), '10000000-0000-4000-8000-000000000001' FROM generate_series(30, 33) n;
SELECT pg_temp.check(pg_temp.parcel(n) = 'cancel', 'cancelled while the parcel was made: ' || n) FROM generate_series(30, 32) n;
SELECT pg_temp.check(pg_temp.parcel(33) = 'push', 'edited while the parcel was made');
-- The parcel is in the shop: nothing left to stop.
INSERT INTO public.orders (id, order_id, status, items) VALUES (pg_temp.oid(34), '34', 'in_transit', jsonb_build_array(pg_temp.line(7, 1)));
INSERT INTO public.prime_shipments (order_id, tenant_id) VALUES (pg_temp.oid(34), '10000000-0000-4000-8000-000000000001');
SELECT pg_temp.take_in(34, 7, 'restock');
SELECT pg_temp.check(pg_temp.parcel(34) = 'push' AND pg_temp.shelf(7) = 10, 'taken in at the desk: no cancel is sent');

-- ---- A real order never becomes an unfinished checkout ----------------------
INSERT INTO public.orders (id, order_id, status, abandoned_cart_at) VALUES (pg_temp.oid(40), '40', 'delivered', NULL), (pg_temp.oid(41), '41', 'pending_checkout', now());
SELECT pg_temp.refused('SELECT pg_temp.put(40, ''status = ''''pending_checkout'''''')', 'is a real order', 'a sale stays a sale');
SELECT pg_temp.put(41, 'status = ''contacted''');
SELECT pg_temp.check((SELECT abandoned_cart_outcome = 'contacted' FROM public.orders WHERE id = pg_temp.oid(41)), 'staff took the cart');
SELECT pg_temp.put(41, 'status = ''pending_checkout''');
SELECT pg_temp.check((SELECT abandoned_cart_at IS NOT NULL AND abandoned_cart_outcome IS NULL FROM public.orders WHERE id = pg_temp.oid(41)), 'and may put it back');

-- ---- Who wrote back is not "no answer" --------------------------------------
INSERT INTO public.orders (id, order_id, status, last_contacted_at) SELECT pg_temp.oid(n), n::text, 'contacted', now() - interval '3 days' FROM generate_series(50, 53) n;
INSERT INTO public.whatsapp_logs VALUES
  ('10000000-0000-4000-8000-000000000001', pg_temp.oid(50), 'inbound', now() - interval '2 days'),
  ('10000000-0000-4000-8000-000000000001', pg_temp.oid(51), 'inbound', now() - interval '4 days'),
  ('10000000-0000-4000-8000-000000000001', pg_temp.oid(52), 'outbound', now() - interval '2 days'),
  ('20000000-0000-4000-8000-000000000002', pg_temp.oid(53), 'inbound', now() - interval '2 days');
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.auto_move_to_no_response(48);
COMMIT;
SELECT pg_temp.check((SELECT string_agg(order_id, ' ' ORDER BY order_id) = '51 52 53' FROM public.orders WHERE status = 'no_response'), 'only the one who answered stays');

-- ---- The short number belongs to the server ---------------------------------
SET ROLE authenticated;
SELECT pg_temp.refused('SELECT pg_temp.put(1, ''sequence_number = 7'')', 'only be changed through the server', 'a dragged row');
SELECT pg_temp.refused('SELECT pg_temp.put(1, ''order_id = ''''7'''''')', 'only be changed through the server', 'the long number');
SELECT pg_temp.put(1, 'notes = ''x''');
RESET ROLE;
SELECT pg_temp.put(1, 'sequence_number = 7');

-- ---- "The customer wrote" is done once staff move the order -----------------
INSERT INTO public.orders (id, order_id, status, needs_attention, attention_reasons) VALUES
  (pg_temp.oid(60), '60', 'contacted', true, '{reply_wrote}'), (pg_temp.oid(61), '61', 'contacted', true, '{delivery_wrong_status,reply_wrote}'), (pg_temp.oid(62), '62', 'contacted', true, '{reply_wrote}');
SET ROLE authenticated;
SELECT pg_temp.put(60, 'status = ''confirmed''');
SELECT pg_temp.put(61, 'status = ''confirmed''');
RESET ROLE;
SELECT pg_temp.put(62, 'status = ''confirmed''');
SELECT pg_temp.check((SELECT NOT needs_attention AND attention_reasons = '{}' FROM public.orders WHERE id = pg_temp.oid(60)), 'read by staff: the note goes');
SELECT pg_temp.check((SELECT needs_attention AND attention_reasons = '{delivery_wrong_status}' FROM public.orders WHERE id = pg_temp.oid(61)), 'other reasons stay');
SELECT pg_temp.check((SELECT needs_attention AND attention_reasons = '{reply_wrote}' FROM public.orders WHERE id = pg_temp.oid(62)), 'moved by the bot: still unread');

-- ---- A pressed cancel or confirm comes off once it says nothing new -----------
INSERT INTO public.orders (id, order_id, status, needs_attention, attention_reasons) VALUES
  (pg_temp.oid(63), '63', 'confirmed', true, '{reply_wants_cancel}'), (pg_temp.oid(64), '64', 'no_response', true, '{duplicate_order,reply_wants_confirm}'), (pg_temp.oid(65), '65', 'confirmed', true, '{reply_wants_cancel}');
SELECT pg_temp.put(65, 'status = ''in_transit''');
SELECT pg_temp.check((SELECT attention_reasons = '{reply_wants_cancel}' FROM public.orders WHERE id = pg_temp.oid(65)), 'shipped with a cancel nobody answered: still said');
SELECT pg_temp.put(63, 'status = ''cancelled''');
SELECT pg_temp.put(63, 'status = ''confirmed''');
SELECT pg_temp.check((SELECT NOT needs_attention AND attention_reasons = '{}' FROM public.orders WHERE id = pg_temp.oid(63)), 'cancelled, then confirmed again: the old cancel does not come back');
SELECT pg_temp.put(64, 'status = ''confirmed''');
SELECT pg_temp.check((SELECT needs_attention AND attention_reasons = '{duplicate_order}' FROM public.orders WHERE id = pg_temp.oid(64)), 'confirmed: the wish to confirm is done, other reasons stay');

-- ---- The address a customer sends back marks the order and rings once --------
INSERT INTO public.orders (id, order_id, status, customer_name, attention_reasons) VALUES (pg_temp.oid(66), '66', 'in_transit', 'Ali', '{duplicate_order}'), (pg_temp.oid(67), '67', 'delivered', 'Sara', NULL);
INSERT INTO public.order_address_requests (order_id, tenant_id, token) SELECT id, tenant_id, 'link' || order_id FROM public.orders WHERE order_id IN ('66', '67');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notifications WHERE type = 'order.customer_reply'), 'asking says nothing yet');
SET ROLE service_role;
UPDATE public.order_address_requests SET address = 'Hilla', answered_at = now();
UPDATE public.order_address_requests SET address = 'Hilla, house 14', answered_at = now() + interval '1 minute';
RESET ROLE;
SELECT pg_temp.check((SELECT needs_attention AND attention_reasons = '{duplicate_order,reply_new_address}' FROM public.orders WHERE id = pg_temp.oid(66)), 'the order is marked, once');
SELECT pg_temp.check((SELECT count(*) = 1 AND min(entity_label) = '#66' AND min(payload ->> 'reason') = 'reply_new_address' AND min(payload ->> 'customer') = 'Ali'
    FROM public.notifications WHERE type = 'order.customer_reply'), 'one bell, and none for a parcel that arrived');

-- ---- An edit takes its pieces in one order, old and new lines together ------
-- Piece 5 is swapped for piece 4 while someone else holds 4: the edit waits
-- for 4 without holding 5 (it used to, and two edits could stop each other).
CREATE EXTENSION IF NOT EXISTS dblink;
CREATE FUNCTION pg_temp.wait_for(p_pid integer, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  FOR i IN 1..200 LOOP
    IF cardinality(pg_blocking_pids(p_pid)) > 0 THEN RETURN; END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
  RAISE EXCEPTION '%: the second move never had to wait', p_label;
END $$;
INSERT INTO public.orders (id, order_id, status, items, price) VALUES (pg_temp.oid(70), '70', 'confirmed', jsonb_build_array(pg_temp.line(5, 1)), 10000);
DO $$
DECLARE
  conn text := format('host=%s port=%s dbname=%s user=%s', split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_database(), current_user);
  b_pid integer; free integer; done text;
BEGIN
  PERFORM dblink_connect('a', conn), dblink_connect('b', conn);
  SELECT pid INTO b_pid FROM dblink('b', 'SELECT pg_backend_pid()') AS x(pid integer);
  PERFORM dblink_exec('a', 'BEGIN');
  PERFORM * FROM dblink('a', format('SELECT 1 FROM public.products WHERE id = %L FOR UPDATE', pg_temp.pid(4))) AS x(n integer);
  PERFORM dblink_send_query('b', format('UPDATE public.orders SET items = %L WHERE id = %L', jsonb_build_array(pg_temp.line(4, 1)), pg_temp.oid(70)));
  PERFORM pg_temp.wait_for(b_pid, 'edit');
  SELECT n INTO free FROM dblink('a', format('WITH p AS (SELECT 1 FROM public.products WHERE id = %L FOR UPDATE SKIP LOCKED) SELECT count(*) FROM p', pg_temp.pid(5))) AS x(n integer);
  PERFORM pg_temp.check(free = 1, 'the edit waits without holding its other piece');
  PERFORM dblink_exec('a', 'COMMIT');
  SELECT r INTO done FROM dblink_get_result('b') AS x(r text);
  PERFORM pg_temp.check(done = 'UPDATE 1', 'and then goes through');
  PERFORM dblink_disconnect('a'), dblink_disconnect('b');
END $$;
