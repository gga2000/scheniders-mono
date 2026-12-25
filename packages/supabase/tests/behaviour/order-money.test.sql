-- The money and the days of one order (money audit round 1, orders lane).
CREATE TRIGGER a_stamp_delivered BEFORE INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_stamp_delivered_at();
CREATE TRIGGER b_stamp_refund BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_stamp_refund_paid_at();
CREATE TRIGGER c_completed BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_order_completed_at();
CREATE TRIGGER d_costs BEFORE INSERT OR UPDATE OF status, items, is_return, product_cost, item_unit_costs ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_snapshot_item_costs();
CREATE TRIGGER e_trash BEFORE UPDATE OF deleted_at ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_refuse_shipped_trash();

CREATE FUNCTION pg_temp.eq(label text, got anyelement, want anyelement) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '%: got %, want %', label, got, want; END IF;
END $$;

INSERT INTO public.tenants VALUES ('00000000-0000-0000-0000-00000000000a', '{}');
INSERT INTO public.products (id, tenant_id, name, price, cost) VALUES
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Shirt', 30000, 10000),
    ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'Cap', 8000, 3000);
INSERT INTO public.products (id, tenant_id, name, price, cost, sell_unit, unit_step) VALUES
    ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', 'Coffee', 5000, 2000, 'kg', 0.25);

-- OR-9: the sale day ---------------------------------------------------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000a'; o uuid; d timestamptz; old timestamptz := now() - interval '20 days';
BEGIN
    INSERT INTO orders (tenant_id, status, items, price, delivered_at) VALUES (t, 'completed', '[]', 1, old) RETURNING id INTO o;
    -- completed by mistake, back to delivered; an old client still sends now().
    UPDATE orders SET status = 'delivered', delivered_at = now() WHERE id = o RETURNING delivered_at INTO d;
    PERFORM pg_temp.eq('completed -> delivered keeps the sale day', d, old);
    UPDATE orders SET status = 'completed' WHERE id = o RETURNING delivered_at INTO d;
    PERFORM pg_temp.eq('delivered -> completed keeps the sale day', d, old);
    UPDATE orders SET status = 'in_transit' WHERE id = o RETURNING delivered_at INTO d;
    PERFORM pg_temp.eq('taken out of completed loses the day', d, NULL::timestamptz);
    UPDATE order_last_sale SET left_at = now() - interval '1 day' WHERE order_id = o; -- not an undo
    UPDATE orders SET status = 'completed' WHERE id = o RETURNING delivered_at INTO d;
    PERFORM pg_temp.eq('really delivered later counts then', d, now());
    -- A day the server names on the way in is kept.
    UPDATE orders SET status = 'in_transit' WHERE id = o;
    UPDATE orders SET status = 'delivered', delivered_at = old WHERE id = o RETURNING delivered_at INTO d;
    PERFORM pg_temp.eq('named day kept', d, old);
    -- A row that already carries a stale day while on the road (4261102012).
    INSERT INTO orders (tenant_id, status, items, price, delivered_at) VALUES (t, 'in_transit', '[]', 1, old) RETURNING id INTO o;
    UPDATE orders SET status = 'completed' WHERE id = o RETURNING delivered_at INTO d;
    PERFORM pg_temp.eq('stale day replaced', d, now());
END $$;

-- OR-9: a wrong return undone gives the sale its own day back -----------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000a'; o uuid; d timestamptz; old timestamptz := now() - interval '9 days';
BEGIN
    INSERT INTO orders (tenant_id, status, items, price, delivered_at) VALUES (t, 'delivered', '[]', 1, old) RETURNING id INTO o;
    INSERT INTO order_status_history (order_id, tenant_id, from_status, to_status, changed_at) VALUES
        (o, t, 'in_transit', 'delivered', old), (o, t, 'delivered', 'rejected', now() - interval '1 day');
    UPDATE orders SET status = 'rejected' WHERE id = o;
    PERFORM undo_return(o, t);
    SELECT delivered_at INTO d FROM orders WHERE id = o;
    PERFORM pg_temp.eq('undone return keeps the sale day', d, old);
END $$;

-- OR-2: the refund day -------------------------------------------------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000a'; o uuid; d timestamptz; fin timestamptz := now() - interval '30 days';
BEGIN
    INSERT INTO orders (tenant_id, status, items, price, is_return) VALUES (t, 'in_transit', '[]', -30000, true) RETURNING id INTO o;
    UPDATE orders SET status = 'refund_delivered', refund_paid_at = fin WHERE id = o RETURNING refund_paid_at INTO d;
    PERFORM pg_temp.eq('server names the refund day', d, fin);
    UPDATE orders SET notes = 'x', refund_paid_at = now() WHERE id = o RETURNING refund_paid_at INTO d;
    PERFORM pg_temp.eq('later edits never move it', d, fin);
    UPDATE orders SET status = 'in_transit' WHERE id = o;
    UPDATE order_last_sale SET left_at = now() - interval '1 day' WHERE order_id = o; -- not an undo
    UPDATE orders SET status = 'refund_delivered', refund_paid_at = now() + interval '5 days' WHERE id = o RETURNING refund_paid_at INTO d;
    PERFORM pg_temp.eq('never in the future', d, now());
    UPDATE orders SET status = 'in_transit' WHERE id = o;
    SET LOCAL ROLE authenticated;
    UPDATE orders SET status = 'refund_delivered', refund_paid_at = fin WHERE id = o RETURNING refund_paid_at INTO d;
    RESET ROLE;
    PERFORM pg_temp.eq('a store login cannot name it', d, now());
END $$;

-- R2-1: an undo gives the old day and cost back --------------------------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000a'; o uuid; k record; r jsonb;
    old timestamptz := now() - interval '20 days'; paid timestamptz := now() - interval '18 days';
    shirt jsonb := '[{"product_id":"00000000-0000-0000-0000-0000000000a1","name":"Shirt","price":30000,"quantity":1}]';
    pair jsonb := '[{"product_id":"00000000-0000-0000-0000-0000000000a1","name":"Shirt","price":30000,"quantity":1},{"product_id":"00000000-0000-0000-0000-0000000000a2","name":"Cap","price":8000,"quantity":1}]';
BEGIN
    INSERT INTO orders (tenant_id, status, items, price, delivered_at) VALUES (t, 'delivered', shirt, 30000, old) RETURNING id INTO o;
    UPDATE orders SET status = 'completed' WHERE id = o;
    UPDATE orders SET completed_at = paid WHERE id = o;
    UPDATE products SET cost = 14000 WHERE id = '00000000-0000-0000-0000-0000000000a1';
    UPDATE orders SET status = 'rejected' WHERE id = o RETURNING * INTO k;
    PERFORM pg_temp.eq('a real return loses the cost', k.product_cost, NULL::numeric);
    UPDATE orders SET status = 'completed' WHERE id = o RETURNING * INTO k;
    PERFORM pg_temp.eq('undo: sale day', k.delivered_at, old);
    PERFORM pg_temp.eq('undo: completion day', k.completed_at, paid);
    PERFORM pg_temp.eq('undo: frozen cost', k.product_cost, 10000::numeric);
    -- The same parcel delivered again a day later is a new sale.
    UPDATE orders SET status = 'rejected' WHERE id = o;
    UPDATE order_last_sale SET left_at = now() - interval '1 day' WHERE order_id = o;
    UPDATE orders SET status = 'delivered' WHERE id = o RETURNING * INTO k;
    PERFORM pg_temp.eq('a new delivery counts now', k.delivered_at, now());
    PERFORM pg_temp.eq('a new delivery costs today', k.product_cost, 14000::numeric);
    -- The desk's undo names the old day, however late: the cost comes back too.
    UPDATE order_last_sale SET delivered_at = old, item_unit_costs = '{10000}', left_at = now() - interval '2 days' WHERE order_id = o;
    UPDATE orders SET status = 'rejected' WHERE id = o;
    UPDATE order_last_sale SET delivered_at = old, item_unit_costs = '{10000}', left_at = now() - interval '2 days' WHERE order_id = o;
    UPDATE orders SET status = 'delivered', delivered_at = old WHERE id = o RETURNING * INTO k;
    PERFORM pg_temp.eq('named old day: cost', k.product_cost, 10000::numeric);

    -- A refund taken back and paid again by the undo button.
    INSERT INTO orders (tenant_id, status, items, price, is_return) VALUES (t, 'in_transit', '[]', -30000, true) RETURNING id INTO o;
    UPDATE orders SET status = 'refund_delivered', refund_paid_at = paid WHERE id = o;
    UPDATE orders SET status = 'refund_failed' WHERE id = o;
    UPDATE orders SET status = 'refund_delivered' WHERE id = o RETURNING * INTO k;
    PERFORM pg_temp.eq('undo: refund day', k.refund_paid_at, paid);

    -- A split undone puts the taken line's frozen cost back.
    INSERT INTO orders (tenant_id, order_id, status, items, price, delivered_at) VALUES (t, 'U1', 'delivered', pair, 38000, old) RETURNING id INTO o;
    UPDATE products SET cost = 5000 WHERE id = '00000000-0000-0000-0000-0000000000a2';
    r := split_order_atomic(o, jsonb_build_array(pair->0), jsonb_build_array(pair->1), t);
    PERFORM unsplit_order_atomic((r->>'split_log_id')::uuid, t);
    SELECT * INTO k FROM orders WHERE id = o;
    PERFORM pg_temp.eq('unsplit: cost', k.product_cost, 17000::numeric);
    PERFORM pg_temp.eq('unsplit: day', k.delivered_at, old);
    UPDATE products SET cost = 10000 WHERE id = '00000000-0000-0000-0000-0000000000a1';
    UPDATE products SET cost = 3000 WHERE id = '00000000-0000-0000-0000-0000000000a2';
END $$;

-- OR-10: the frozen cost -----------------------------------------------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000a'; o uuid; c numeric[]; p numeric;
    shirt jsonb := '{"product_id":"00000000-0000-0000-0000-0000000000a1","name":"Shirt","price":30000,"quantity":1}';
    cap   jsonb := '{"product_id":"00000000-0000-0000-0000-0000000000a2","name":"Cap","price":8000,"quantity":1}';
BEGIN
    INSERT INTO orders (tenant_id, status, items, price) VALUES (t, 'delivered', jsonb_build_array(shirt), 30000) RETURNING id, item_unit_costs INTO o, c;
    PERFORM pg_temp.eq('cost at delivery', c, '{10000}'::numeric[]);
    UPDATE products SET cost = 14000 WHERE name = 'Shirt';
    UPDATE orders SET items = jsonb_build_array(shirt || '{"note":"gift wrap"}') WHERE id = o RETURNING item_unit_costs INTO c;
    PERFORM pg_temp.eq('a note does not re-cost', c, '{10000}'::numeric[]);
    UPDATE orders SET items = jsonb_build_array(cap, shirt || '{"quantity":2}') WHERE id = o RETURNING item_unit_costs, product_cost INTO c, p;
    PERFORM pg_temp.eq('only the new line is costed today', c, '{3000,10000}'::numeric[]);
    PERFORM pg_temp.eq('total follows', p, 23000::numeric);
    UPDATE orders SET items = '[]' WHERE id = o RETURNING item_unit_costs INTO c;
    PERFORM pg_temp.eq('no lines', c, '{}'::numeric[]);
    UPDATE products SET cost = 10000 WHERE name = 'Shirt';
END $$;

-- OR-4: merge ----------------------------------------------------------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000a'; a uuid; b uuid; r jsonb;
    m  jsonb := '{"product_id":"00000000-0000-0000-0000-0000000000a1","variant_name":"M","name":"Shirt","price":30000,"quantity":1,"sku":null}';
    xl jsonb := '{"product_id":"00000000-0000-0000-0000-0000000000a1","variant_name":"XL","name":"Shirt","price":35000,"quantity":1}';
BEGIN
    INSERT INTO orders (tenant_id, order_id, status, items, price, payment_status) VALUES (t, 'A1', 'confirmed', jsonb_build_array(m), 30000, 'cod') RETURNING id INTO a;
    INSERT INTO orders (tenant_id, order_id, status, items, price, payment_status) VALUES (t, 'B1', 'confirmed', jsonb_build_array(xl, m - 'sku'), 65000, 'cod') RETURNING id INTO b;
    r := merge_orders_atomic(a, b, t, 'x');
    PERFORM pg_temp.eq('two sizes stay two lines, the same one adds up',
        (SELECT string_agg((i->>'variant_name') || (i->>'quantity'), ',') FROM jsonb_array_elements(r->'items') i), 'M2,XL1');
    PERFORM pg_temp.eq('lines equal the price',
        (SELECT sum((i->>'price')::numeric * (i->>'quantity')::numeric) FROM jsonb_array_elements(r->'items') i), (r->>'price')::numeric);

    INSERT INTO orders (tenant_id, order_id, status, items, price, payment_status) VALUES (t, 'B2', 'confirmed', jsonb_build_array(xl), 35000, 'prepaid') RETURNING id INTO b;
    BEGIN
        PERFORM merge_orders_atomic(a, b, t, 'x');
        RAISE EXCEPTION 'a prepaid order merged into a cash one';
    EXCEPTION WHEN sqlstate '22023' THEN
        PERFORM pg_temp.eq('refusal is named', SQLERRM LIKE 'merge_paid_mismatch%', true);
    END;
    UPDATE orders SET payment_status = 'cod', is_gift = true, payer = 'sender' WHERE id = b;
    BEGIN
        PERFORM merge_orders_atomic(a, b, t, 'x');
        RAISE EXCEPTION 'a gift paid by the sender merged into a cash order';
    EXCEPTION WHEN sqlstate '22023' THEN NULL;
    END;
END $$;

-- OR-8: a courier's accepted price survives a split --------------------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000a'; o uuid; r jsonb; k record;
    two jsonb := '{"product_id":"00000000-0000-0000-0000-0000000000a1","name":"Shirt","price":30000,"quantity":2}';
    one jsonb := '{"product_id":"00000000-0000-0000-0000-0000000000a1","name":"Shirt","price":30000,"quantity":1}';
BEGIN
    INSERT INTO orders (tenant_id, order_id, status, items, price, discount_amount) VALUES (t, 'S1', 'delivered', jsonb_build_array(two), 50000, 0) RETURNING id INTO o;
    r := split_order_atomic(o, jsonb_build_array(one), jsonb_build_array(one), t);
    SELECT price, discount_amount INTO k FROM orders WHERE id = o;
    PERFORM pg_temp.eq('kept half', k.price, 25000::numeric);
    PERFORM pg_temp.eq('kept discount', k.discount_amount, 5000::numeric);
    PERFORM pg_temp.eq('returned half', (r->>'price')::numeric, 25000::numeric);
    -- Two shirts can never become three.
    INSERT INTO orders (tenant_id, order_id, status, items, price, discount_amount) VALUES (t, 'S0', 'delivered', jsonb_build_array(two), 60000, 0) RETURNING id INTO o;
    BEGIN
        PERFORM split_order_atomic(o, jsonb_build_array(one), jsonb_build_array(two), t);
        RAISE EXCEPTION 'two shirts were split into three';
    EXCEPTION WHEN sqlstate '22023' THEN
        PERFORM pg_temp.eq('refused for its pieces', SQLERRM LIKE 'Kept and returned items do not match%', true);
    END;

    INSERT INTO orders (tenant_id, order_id, status, items, price, discount_amount) VALUES (t, 'S2', 'delivered', jsonb_build_array(two), 57000, 3000) RETURNING id INTO o;
    r := split_order_atomic(o, jsonb_build_array(one), jsonb_build_array(one), t);
    PERFORM pg_temp.eq('a normal discount splits as before', (SELECT price FROM orders WHERE id = o), 28500::numeric);

    -- R2-5: sold above its lines: both halves keep the rise, no discount appears.
    INSERT INTO orders (tenant_id, order_id, status, items, price, discount_amount) VALUES (t, 'S3', 'in_transit', jsonb_build_array(two), 64000, 0) RETURNING id INTO o;
    -- R2-3: Prime finished it four days before the shop wrote the split.
    INSERT INTO prime_shipments (tenant_id, order_id, shipment_status, status_changed_at) VALUES (t, o, 'PART_DELIVERED', now() - interval '4 days');
    r := split_order_atomic(o, jsonb_build_array(one), jsonb_build_array(one), t);
    SELECT price, discount_amount, delivered_at INTO k FROM orders WHERE id = o;
    PERFORM pg_temp.eq('kept half of a raised price', k.price, 32000::numeric);
    PERFORM pg_temp.eq('no discount', k.discount_amount, 0::numeric);
    PERFORM pg_temp.eq('returned half of a raised price', (r->>'price')::numeric, 32000::numeric);
    PERFORM pg_temp.eq('late split takes the courier''s day', k.delivered_at, now() - interval '4 days');
END $$;

-- OR-11, OR-17: refunds and the trash, goods by the kilo ----------------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000a'; o uuid; r jsonb; c uuid;
    kilo jsonb := '{"product_id":"00000000-0000-0000-0000-0000000000a3","name":"Coffee","price":5000,"quantity":3,"unit":"kg","unit_step":0.25}';
BEGIN
    INSERT INTO orders (tenant_id, order_id, sequence_number, status, items, price, delivery_fee)
    VALUES (t, 'C1', 501, 'completed', jsonb_build_array(kilo), 15000, 0) RETURNING id INTO o;
    SET LOCAL ROLE service_role;
    r := create_after_sale_order(t, o, 'refund', '[{"original_line":0,"qty":3}]');
    RESET ROLE;
    c := (r->>'id')::uuid;
    PERFORM pg_temp.eq('refund line keeps its unit', r->'items'->0->>'unit', 'kg');
    PERFORM pg_temp.eq('refund line keeps its step', (r->'items'->0->>'unit_step')::numeric, 0.25);
    -- wrong refund goes to the trash; the right one can be made.
    UPDATE orders SET deleted_at = now() WHERE id = c;
    r := create_after_sale_order(t, o, 'replacement', '[{"original_line":0,"qty":3}]', '[{"product_id":"00000000-0000-0000-0000-0000000000a3","qty":2}]');
    PERFORM pg_temp.eq('new item carries the unit', r->'items'->0->>'unit', 'kg');
    PERFORM pg_temp.eq('replacement money', (r->>'price')::numeric, -5000::numeric);
    -- R2-2: the first refund cannot come back: all three kilos went with the replacement.
    BEGIN
        UPDATE orders SET deleted_at = NULL WHERE id = c;
        RAISE EXCEPTION 'restored a refund of goods already taken back';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    UPDATE orders SET status = 'cancelled' WHERE id = (r->>'id')::uuid;
    UPDATE orders SET deleted_at = NULL WHERE id = c;
    BEGIN
        UPDATE orders SET status = 'confirmed' WHERE id = (r->>'id')::uuid;
        RAISE EXCEPTION 'reopened a replacement of goods already taken back';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    UPDATE orders SET deleted_at = now() WHERE id = c;
    UPDATE orders SET status = 'confirmed' WHERE id = (r->>'id')::uuid;
    -- Children from before after_sale_items, in the trash.
    DELETE FROM after_sale_items;
    UPDATE orders SET deleted_at = now() WHERE original_order_id = o AND deleted_at IS NULL;
    r := create_after_sale_order(t, o, 'refund', '[{"original_line":0,"qty":3}]');
    c := (r->>'id')::uuid;
    PERFORM pg_temp.eq('a piece line has no unit',
        (create_after_sale_order(t, (SELECT id FROM orders WHERE order_id = 'S1'), 'refund', '[{"original_line":0,"qty":1}]')->'items'->0) ? 'unit', false);
    UPDATE orders SET status = 'refund_delivered' WHERE id = c;
    BEGIN
        UPDATE orders SET deleted_at = now() WHERE id = c;
        RAISE EXCEPTION 'a paid refund went to the trash';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END $$;

-- OR-13: a gift paid by the sender is no cash on the road ----------------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000b';
BEGIN
    INSERT INTO orders (tenant_id, status, items, price, payment_status, is_gift, payer) VALUES
        (t, 'in_transit', '[]', 40000, 'cod', true, 'sender'), (t, 'in_transit', '[]', 7000, 'cod', true, 'receiver'), (t, 'in_transit', '[]', 1000, 'cod', NULL, NULL);
    PERFORM pg_temp.eq('cash on the road', (SELECT sum(amount) FROM cash_on_the_road_core(t)), 8000::numeric);
END $$;

-- OR-2: approving a Prime payment ---------------------------------------------
DO $$
DECLARE t uuid := '00000000-0000-0000-0000-00000000000a'; ref uuid; sale uuid; late uuid; r jsonb; rows jsonb; k record; imp uuid;
    fin timestamptz := now() - interval '33 days'; seen timestamptz := now() - interval '32 days';
BEGIN
    INSERT INTO orders (tenant_id, order_id, status, items, price, is_return) VALUES (t, 'RTN-1-1', 'in_transit', '[]', -30000, true) RETURNING id INTO ref;
    INSERT INTO orders (tenant_id, order_id, status, items, price, is_return) VALUES (t, 'RTN-2-1', 'in_transit', '[]', -20000, true) RETURNING id INTO late;
    INSERT INTO orders (tenant_id, order_id, status, items, price) VALUES (t, 'P1', 'in_transit', '[]', 40000) RETURNING id INTO sale;
    INSERT INTO prime_shipments (tenant_id, order_id, shipment_status, status_changed_at) VALUES
        (t, sale, 'DELIVERED_CHANGE_PRICE', seen), (t, late, 'PART_DELIVERED', seen);
    rows := jsonb_build_array(
        jsonb_build_object('order_id', ref, 'kind', 'match', 'status', 'in_transit', 'finished_at', fin),
        jsonb_build_object('order_id', sale, 'kind', 'match', 'status', 'in_transit'),
        jsonb_build_object('order_id', late, 'kind', 'different', 'status', 'in_transit'),
        jsonb_build_object('order_id', NULL, 'kind', 'unknown'));
    SET LOCAL ROLE service_role;
    r := prime_approve_payment(t, 77, NULL, 'Ali', 1000, now(), rows);
    RESET ROLE;
    PERFORM pg_temp.eq('first approval closes two', (r->>'completed')::integer, 2);
    PERFORM pg_temp.eq('refund counts on Prime''s finish day', (SELECT refund_paid_at FROM orders WHERE id = ref), fin);
    PERFORM pg_temp.eq('sale counts on the day the link saw it finish', (SELECT delivered_at FROM orders WHERE id = sale), seen);
    PERFORM pg_temp.eq('the different one stays open', (SELECT status FROM orders WHERE id = late), 'in_transit');

    -- It matches now: approving again closes only it, on the same record.
    rows := jsonb_set(rows, '{2,kind}', '"match"');
    r := prime_approve_payment(t, 77, NULL, 'Ali', 1000, now(), rows);
    PERFORM pg_temp.eq('second approval closes the rest', (r->>'completed')::integer, 1);
    PERFORM pg_temp.eq('refund day', (SELECT refund_paid_at FROM orders WHERE id = late), seen);
    PERFORM pg_temp.eq('first day untouched', (SELECT refund_paid_at FROM orders WHERE id = ref), fin);
    SELECT count(*) AS n, max(processed_count) AS done, max(skipped_count) AS skipped INTO k FROM delivery_imports WHERE tenant_id = t AND receipt_number = '77';
    PERFORM pg_temp.eq('one history record', k.n, 1::bigint);
    PERFORM pg_temp.eq('closed', k.done, 3);
    PERFORM pg_temp.eq('left alone', k.skipped, 1);
    PERFORM pg_temp.eq('one line a parcel', (SELECT count(*) FROM delivery_import_items), 4::bigint);

    -- And the undo still opens all three again.
    SELECT id INTO ref FROM delivery_imports WHERE receipt_number = '77';
    SET LOCAL ROLE service_role;
    r := rollback_delivery_import(t, ref);
    RESET ROLE;
    PERFORM pg_temp.eq('undo', (r->>'restored')::integer, 3);
    PERFORM pg_temp.eq('undo clears the sale day', (SELECT delivered_at FROM orders WHERE id = sale), NULL::timestamptz);

    -- R2-5: an import that raised the lines gives them back.
    UPDATE delivery_imports SET status = 'confirmed' WHERE id = ref;
    DELETE FROM delivery_import_items;
    UPDATE orders SET status = 'delivered', price = 9000, items = '[{"price":9000,"quantity":1}]' WHERE id = sale;
    INSERT INTO delivery_import_items (tenant_id, import_id, order_id, action, previous_status, new_status, previous_values)
    VALUES (t, ref, sale, 'confirmed', 'in_transit', 'delivered', '{"status":"in_transit","price":8000,"items":[{"price":8000,"quantity":1}]}');
    PERFORM rollback_delivery_import(t, ref);
    PERFORM pg_temp.eq('undo gives the lines back', (SELECT items->0->>'price' FROM orders WHERE id = sale), '8000');
END $$;

-- A split and a refund wait for the shop's order-number lock with empty hands:
-- a new order holds it and then needs the same order's pieces (round 7).
CREATE EXTENSION IF NOT EXISTS dblink;
CREATE FUNCTION pg_temp.wait_for(p_pid integer, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  FOR i IN 1..200 LOOP
    IF cardinality(pg_blocking_pids(p_pid)) > 0 THEN RETURN; END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
  RAISE EXCEPTION '%: the second move never had to wait', p_label;
END $$;
INSERT INTO orders (id, tenant_id, order_id, status, items, price) VALUES
    ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000a', 'L1', 'delivered',
     '[{"product_id":"00000000-0000-0000-0000-0000000000a1","name":"Shirt","price":30000,"quantity":1},{"product_id":"00000000-0000-0000-0000-0000000000a2","name":"Cap","price":8000,"quantity":1}]', 38000);
DO $$
DECLARE
    conn text := format('host=%s port=%s dbname=%s user=%s', split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_database(), current_user);
    b_pid integer; free integer; moved text; what text;
BEGIN
    PERFORM dblink_connect('a', conn), dblink_connect('b', conn);
    SELECT pid INTO b_pid FROM dblink('b', 'SELECT pg_backend_pid()') AS x(pid integer);
    FOREACH what IN ARRAY ARRAY[
        $q$SELECT create_after_sale_order('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000e1', 'refund', '[{"original_line":1,"qty":1}]')::text$q$,
        $q$SELECT split_order_atomic(id, jsonb_build_array(items->0), jsonb_build_array(items->1), tenant_id)::text FROM orders WHERE id = '00000000-0000-0000-0000-0000000000e1'$q$
    ] LOOP
        PERFORM dblink_exec('a', 'BEGIN');
        PERFORM * FROM dblink('a', $q$SELECT pg_advisory_xact_lock(hashtextextended('create_order_atomic:00000000-0000-0000-0000-00000000000a', 0))::text$q$) AS x(r text);
        PERFORM dblink_exec('b', 'BEGIN');
        PERFORM dblink_send_query('b', what);
        PERFORM pg_temp.wait_for(b_pid, what);
        SELECT n INTO free FROM dblink('a', $q$WITH o AS (SELECT 1 FROM orders WHERE id = '00000000-0000-0000-0000-0000000000e1' FOR UPDATE SKIP LOCKED),
            p AS (SELECT 1 FROM products WHERE id IN ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2') FOR UPDATE SKIP LOCKED)
            SELECT (SELECT count(*) FROM o) + (SELECT count(*) FROM p)$q$) AS x(n integer);
        PERFORM pg_temp.eq('waits holding nothing: ' || what, free, 3);
        PERFORM dblink_exec('a', 'COMMIT');
        SELECT r INTO moved FROM dblink_get_result('b') AS x(r text);
        PERFORM * FROM dblink_get_result('b') AS x(r text);
        PERFORM pg_temp.eq('then goes through: ' || what, moved IS NOT NULL, true);
        PERFORM dblink_exec('b', 'ROLLBACK');
    END LOOP;
    PERFORM dblink_disconnect('a'), dblink_disconnect('b');
END $$;
