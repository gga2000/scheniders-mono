-- Taking in a returned piece and undoing it (order path audit round 3, F7):
--   * an undo takes out of the stock exactly what the intake put in, and the
--     line waits again, so it can be taken in the right way;
--   * a piece marked "not returned" that turns up later can be undone too;
--   * a second undo changes nothing; another shop cannot undo;
--   * a refund or swap that was called off takes no piece in;
--   * a piece sold in between leaves the real shortage, below 0;
--   * both leave a line in the order's history, signed by who did it.
\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.refused(_sql text, _words text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE _sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%' || _words || '%' THEN RAISE EXCEPTION 'refused with other words: %', SQLERRM; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'not refused: %', _sql;
END $$;

INSERT INTO public.products (id, tenant_id, stock_quantity, open_box_quantity) VALUES
  ('c0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 10, 2);
INSERT INTO public.product_variants (id, tenant_id, stock_quantity, open_box_quantity) VALUES
  ('d0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 5, NULL);
INSERT INTO public.orders (id, tenant_id) VALUES ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
-- Line 1: two pieces of the product. Line 2: one of the size. Line 3: a product deleted since.
INSERT INTO public.after_sale_items (id, tenant_id, order_id, original_order_id, direction, original_line_index, product_id, variant_id, name, variant_name, qty, expects_back)
SELECT ('e0000000-0000-4000-8000-00000000000' || n)::uuid, '10000000-0000-4000-8000-000000000001',
       'a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'back', n - 1,
       CASE n WHEN 3 THEN 'c0000000-0000-4000-8000-000000000009' ELSE 'c0000000-0000-4000-8000-000000000001' END::uuid,
       CASE n WHEN 2 THEN 'd0000000-0000-4000-8000-000000000001' END::uuid,
       'Envoy', CASE n WHEN 2 THEN '100ml' END, CASE n WHEN 1 THEN 2 ELSE 1 END, true
  FROM generate_series(1, 3) n;

DO $$ BEGIN
  ASSERT (SELECT settled_at = received_at FROM public.after_sale_items WHERE name = 'old'), 'an old intake keeps its day';
  PERFORM pg_temp.refused($q$UPDATE public.after_sale_items SET settled_at = now() WHERE disposition IS NULL$q$, 'after_sale_items_settled_shape');
END $$;

BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE
  t uuid := '10000000-0000-4000-8000-000000000001';
  l1 uuid := 'e0000000-0000-4000-8000-000000000001'; l2 uuid := 'e0000000-0000-4000-8000-000000000002'; l3 uuid := 'e0000000-0000-4000-8000-000000000003';
  r jsonb;
BEGIN
  r := public.receive_after_sale_item(t, l1, 'sealed', 'box dented', 'Karrar');
  ASSERT r->>'disposition' = 'restock' AND r->>'settled_at' = r->>'received_at' AND r->>'received_by' = 'Karrar', 'taken in: ' || r;
  r := public.undo_receive_after_sale_item(t, l1, 'Ali');
  ASSERT r->>'disposition' IS NULL AND r->>'condition' IS NULL AND r->>'received_at' IS NULL AND r->>'settled_at' IS NULL
     AND r->>'received_by' IS NULL AND r->>'inspected_note' IS NULL, 'waiting again: ' || r;
  PERFORM pg_temp.refused(format('SELECT public.undo_receive_after_sale_item(%L, %L)', t, l1), 'is not received');
  -- The right answer now.
  PERFORM public.receive_after_sale_item(t, l1, 'opened_usable', NULL, 'Ali');
  PERFORM pg_temp.refused(format('SELECT public.receive_after_sale_item(%L, %L, %L)', t, l1, 'sealed'), 'already received');

  -- A size, and a pile that was never counted.
  PERFORM public.receive_after_sale_item(t, l2, 'opened_usable', NULL, 'Ali');
  PERFORM public.undo_receive_after_sale_item(t, l2, 'Ali');
  PERFORM public.receive_after_sale_item(t, l2, 'damaged', NULL, 'Ali');
  PERFORM public.undo_receive_after_sale_item(t, l2, 'Ali');
  -- Never came, then it turned up.
  r := public.receive_after_sale_item(t, l2, 'missing', NULL, 'Ali');
  ASSERT r->>'settled_at' IS NOT NULL AND r->>'received_at' IS NULL, 'closed without a piece: ' || r;
  PERFORM public.undo_receive_after_sale_item(t, l2, '  ');
  PERFORM public.receive_after_sale_item(t, l2, 'sealed', NULL, 'Ali');

  -- No stock to move, both ways.
  PERFORM public.receive_after_sale_item(t, l3, 'sealed', NULL, 'Ali');
  PERFORM public.undo_receive_after_sale_item(t, l3, 'Ali');

  PERFORM pg_temp.refused(format('SELECT public.undo_receive_after_sale_item(%L, %L)', '20000000-0000-4000-8000-000000000002', l1), 'not found');
  PERFORM pg_temp.refused(format('SELECT public.receive_after_sale_item(%L, %L, %L)', '20000000-0000-4000-8000-000000000002', l3, 'sealed'), 'not found');

  -- Called off, or in the trash: its piece belongs to the sale again.
  UPDATE public.orders SET status = 'cancelled';
  PERFORM pg_temp.refused(format('SELECT public.receive_after_sale_item(%L, %L, %L)', t, l3, 'sealed'), 'was called off');
  UPDATE public.orders SET status = 'refund_failed';
  PERFORM pg_temp.refused(format('SELECT public.receive_after_sale_item(%L, %L, %L)', t, l3, 'sealed'), 'was called off');
  UPDATE public.orders SET status = 'rejected';
  PERFORM pg_temp.refused(format('SELECT public.receive_after_sale_item(%L, %L, %L)', t, l3, 'sealed'), 'was called off');
  UPDATE public.orders SET status = 'refund_delivered', deleted_at = now();
  PERFORM pg_temp.refused(format('SELECT public.receive_after_sale_item(%L, %L, %L)', t, l3, 'sealed'), 'was called off');
  UPDATE public.orders SET deleted_at = NULL;
END $$;
COMMIT;

DO $$ BEGIN
  ASSERT (SELECT stock_quantity = 10 AND open_box_quantity = 4 FROM public.products), 'only the last answer counts';
  ASSERT (SELECT stock_quantity = 6 AND open_box_quantity = 0 FROM public.product_variants), 'the size too';
  ASSERT (SELECT sum(delta_stock) = 0 AND sum(delta_open_box) = 2 AND count(*) = 3 FROM public.inventory_ledger WHERE product_id IS NOT NULL), 'the ledger adds up';
  ASSERT (SELECT sum(delta_stock) = 1 AND sum(delta_open_box) = 0 AND count(*) = 3 FROM public.inventory_ledger WHERE variant_id IS NOT NULL), 'and for the size';
  ASSERT (SELECT count(*) = 1 FROM public.inventory_ledger WHERE reason = 'after_sale:undo_restock'), 'an undo names what it took back';
  -- The Stock tab (stock_exit_rows) counts what left the shelf by this start.
  ASSERT (SELECT bool_and(reason LIKE 'after_sale:%') FROM public.inventory_ledger), 'the Stock tab counts a take-back too';
  ASSERT (SELECT data = '{"name": "Envoy", "variant": null, "qty": 2, "condition": "sealed", "note": "box dented"}' AND actor_name = 'Karrar'
            FROM public.order_events WHERE kind = 'piece_received' AND actor_name <> 'Ali'), 'who took it in, and how';
  ASSERT (SELECT data->>'condition' = 'sealed' AND data->>'note' = 'box dented' FROM public.order_events
           WHERE kind = 'piece_undone' AND data->>'qty' = '2' AND actor_name = 'Ali'), 'who undid what';
  ASSERT (SELECT data->>'condition' = 'missing' FROM public.order_events WHERE actor_name = 'System'), 'nobody named';
END $$;

-- Sold in between: the undo shows the shortage.
UPDATE public.product_variants SET stock_quantity = 0;
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.undo_receive_after_sale_item('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'Ali');
COMMIT;
DO $$ BEGIN ASSERT (SELECT stock_quantity = -1 FROM public.product_variants), 'one short'; END $$;

-- A signed-in person signs as themselves, needs orders.edit, and undoes through the app only.
SELECT set_config('test.role', 'authenticated', false), set_config('test.uid', 'f0000000-0000-4000-8000-000000000001', false),
       set_config('test.tenants', '10000000-0000-4000-8000-000000000001', false);
SET ROLE authenticated;
SELECT pg_temp.refused($q$SELECT public.receive_after_sale_item('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'sealed')$q$, 'orders.edit');
SELECT set_config('test.can', 'orders.edit', false);
SELECT pg_temp.refused($q$SELECT public.receive_after_sale_item('20000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002', 'sealed')$q$, 'orders.edit');
SELECT public.receive_after_sale_item('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'sealed', NULL, 'Somebody else');
SELECT pg_temp.refused($q$SELECT public.undo_receive_after_sale_item('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'x')$q$, 'permission denied');
RESET ROLE;
DO $$ BEGIN
  ASSERT (SELECT received_by = 'Noor' FROM public.after_sale_items WHERE id = 'e0000000-0000-4000-8000-000000000002'), 'their own name';
  ASSERT (SELECT count(*) = 1 FROM public.order_events WHERE actor_name = 'Noor' AND actor_id = 'f0000000-0000-4000-8000-000000000001'), 'in the history too';
  ASSERT NOT EXISTS (SELECT 1 FROM public.order_events WHERE actor_name = 'Somebody else'), 'never a borrowed name';
END $$;
