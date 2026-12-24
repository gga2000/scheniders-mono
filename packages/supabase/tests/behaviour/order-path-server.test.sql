-- The order path's functions called with the server's own rights (the service
-- role), order path audit round 1, 24 Dec 2026: refunds after a trashed one,
-- the stock counts, and the order tools the server runs. The rules themselves
-- are tried step by step in order-path.test.sql.
\set ON_ERROR_STOP 1

INSERT INTO public.tenants VALUES ('10000000-0000-4000-8000-000000000001', '{"after_sale": {"default_fee_kept": 5000}}');
INSERT INTO public.products (id, tenant_id, price, stock_quantity, open_box_quantity) VALUES
  ('c0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 20000, 10, 0),
  ('c0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 9000, 5, 2);
INSERT INTO public.orders (id, order_id, sequence_number, status, items, price, last_contacted_at, created_at, deleted_at, guide_practice) VALUES
  ('a0000000-0000-4000-8000-000000000001', '1', 1, 'completed', '[{"product_id":"c0000000-0000-4000-8000-000000000001","name":"p","quantity":2,"price":20000}]', 40000, NULL, now() - interval '9 days', NULL, false),
  ('a0000000-0000-4000-8000-000000000002', '2', 2, 'confirmed', '[{"product_id":"c0000000-0000-4000-8000-000000000001","quantity":3,"price":20000},{"product_id":"c0000000-0000-4000-8000-000000000002","quantity":1,"price":9000,"is_open_box":true}]', 69000, NULL, now(), NULL, false),
  ('a0000000-0000-4000-8000-000000000003', '3', 3, 'confirmed', '[{"product_id":"c0000000-0000-4000-8000-000000000001","quantity":4,"price":20000},{"product_id":"c0000000-0000-4000-8000-000000000002","quantity":1,"price":9000,"is_open_box":true}]', 89000, NULL, now(), now(), false),
  ('a0000000-0000-4000-8000-000000000004', '4', 4, 'confirmed', '[{"product_id":"c0000000-0000-4000-8000-000000000001","quantity":5,"price":20000},{"product_id":"c0000000-0000-4000-8000-000000000002","quantity":1,"price":9000,"is_open_box":true}]', 109000, NULL, now(), NULL, true),
  ('a0000000-0000-4000-8000-000000000005', '5', 5, 'new', '[]', 1000, NULL, now(), NULL, false),
  ('a0000000-0000-4000-8000-000000000006', '6', 6, 'new', '[]', 2000, NULL, now(), NULL, false),
  ('a0000000-0000-4000-8000-000000000007', '7', 7, 'contacted', '[]', 0, now() - interval '3 days', now() - interval '3 days', NULL, false),
  ('a0000000-0000-4000-8000-000000000008', '8', 8, 'delivered', '[]', 5, NULL, now() - interval '3 days', NULL, false),
  ('a0000000-0000-4000-8000-000000000009', '9', 9, 'rejected', '[]', 0, NULL, now() - interval '3 days', NULL, false);
UPDATE public.orders SET is_return = true WHERE order_id = '9';
INSERT INTO public.order_split_log (tenant_id, original_order_id, return_order_id, original_before)
VALUES ('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000009', '{"items":[],"price":5,"status":"in_transit"}');

BEGIN;
SET LOCAL ROLE service_role;

DO $$
DECLARE
  _t uuid := '10000000-0000-4000-8000-000000000001';
  _p1 uuid := 'c0000000-0000-4000-8000-000000000001';
  _p2 uuid := 'c0000000-0000-4000-8000-000000000002';
  _first jsonb; _second jsonb; _s record; _merge uuid;
BEGIN
  ASSERT current_user = 'service_role', 'runs as the server';

  -- C2/F9: a refund in the trash gave nothing back, so its pieces can be taken back again.
  _first := public.create_after_sale_order(_t, 'a0000000-0000-4000-8000-000000000001', 'refund', '[{"original_line":0,"qty":2}]');
  ASSERT (_first->'after_sale'->>'credit')::int = 40000 AND (_first->'after_sale'->>'fee_kept')::int = 5000, 'the refund counts both pieces: ' || _first;
  BEGIN
    PERFORM public.create_after_sale_order(_t, 'a0000000-0000-4000-8000-000000000001', 'refund', '[{"original_line":0,"qty":1}]');
    RAISE EXCEPTION 'FAIL a third piece was taken back';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  UPDATE public.orders SET deleted_at = now() WHERE id = (_first->>'id')::uuid;
  _second := public.create_after_sale_order(_t, 'a0000000-0000-4000-8000-000000000001', 'refund', '[{"original_line":0,"qty":2}]');
  ASSERT _second->>'order_id' = 'RTN-1-2' AND (_second->'after_sale'->>'credit')::int = 40000, 'after the trash both can come back: ' || _second;
  PERFORM public.refresh_original_refund_state('a0000000-0000-4000-8000-000000000001');
  ASSERT (SELECT refund_status = 'pending' FROM public.orders WHERE order_id = '1'), 'the open refund shows on the original';

  -- C6: orders in the trash and practice orders hold no stock, on every count.
  PERFORM public.recompute_inventory(_t);
  ASSERT (SELECT reserved_quantity = 3 FROM public.products WHERE id = _p1), 'only the live order holds pieces';
  SELECT * INTO _s FROM public.get_stock_today(_t) g WHERE g.product_id = _p1;
  ASSERT _s.on_hand = 10 AND _s.reserved = 3 AND _s.today_new = 3, format('today''s stock reads the live order alone: %s', _s);
  SELECT * INTO _s FROM public.get_stock_today(_t) g WHERE g.product_id = _p2;
  ASSERT _s.ob_reserved = 1, format('one open box held: %s', _s);
  ASSERT public.set_counted_open_box(_p2, 6) = 5, 'six counted, one of them held by the live order';

  -- The order tools.
  PERFORM public.merge_orders_atomic('a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000006', _t, 'staff');
  ASSERT (SELECT price = 3000 FROM public.orders WHERE order_id = '5'), 'merged';
  SELECT id INTO _merge FROM public.order_merge_log;
  PERFORM public.unmerge_orders_atomic(_merge, _t);
  ASSERT (SELECT price = 1000 FROM public.orders WHERE order_id = '5'), 'and apart again';
  PERFORM public.unsplit_order_atomic(id, tenant_id) FROM public.order_split_log;
  ASSERT (SELECT status = 'in_transit' FROM public.orders WHERE order_id = '8'), 'the split is undone';
  ASSERT public.auto_move_to_no_response(48) = 1, 'the quiet order moves';
  ASSERT public.check_order_sla() = 0, 'nothing has waited too long';
  ASSERT public.notification_kind('order.customer_reply', 'order') = 'attention', 'a customer''s late reply needs the team';
END $$;
ROLLBACK;
