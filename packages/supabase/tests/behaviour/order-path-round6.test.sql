-- A size or product that an open or shipped order names cannot be deleted by
-- staff (20261225124500): its line would move no stock and nobody is told.
-- And a job in which every row failed says so.
\set ON_ERROR_STOP 1
CREATE TRIGGER trg_variant_delete_reserved BEFORE DELETE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.guard_variant_delete_reserved();
CREATE TRIGGER trg_product_delete_reserved BEFORE DELETE ON public.products FOR EACH ROW EXECUTE FUNCTION public.guard_product_delete_reserved();

CREATE FUNCTION pg_temp.pid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('c0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.vid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
INSERT INTO public.products (id, tenant_id) SELECT pg_temp.pid(n), '10000000-0000-4000-8000-000000000001' FROM generate_series(1, 4) n;
INSERT INTO public.product_variants (id, tenant_id, product_id) SELECT pg_temp.vid(n), '10000000-0000-4000-8000-000000000001', pg_temp.pid(1) FROM generate_series(1, 4) n;
INSERT INTO public.orders (order_id, tenant_id, status, deleted_at, items) VALUES
  ('open',      '10000000-0000-4000-8000-000000000001', 'new',        NULL,  jsonb_build_array(jsonb_build_object('product_id', pg_temp.pid(1), 'variant_id', pg_temp.vid(1), 'quantity', 1))),
  ('shipped',   '10000000-0000-4000-8000-000000000001', 'in_transit', NULL,  jsonb_build_array(jsonb_build_object('product_id', pg_temp.pid(2), 'quantity', 1))),
  ('trashed',   '10000000-0000-4000-8000-000000000001', 'new',        now(), jsonb_build_array(jsonb_build_object('product_id', pg_temp.pid(3), 'variant_id', pg_temp.vid(2), 'quantity', 1))),
  ('done',      '10000000-0000-4000-8000-000000000001', 'completed',  NULL,  jsonb_build_array(jsonb_build_object('product_id', pg_temp.pid(3), 'variant_id', pg_temp.vid(2), 'quantity', 1))),
  ('other shop','10000000-0000-4000-8000-000000000002', 'new',        NULL,  jsonb_build_array(jsonb_build_object('product_id', pg_temp.pid(3), 'variant_id', pg_temp.vid(2), 'quantity', 1)));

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
DO $$ BEGIN EXECUTE format('GRANT USAGE ON SCHEMA %I TO authenticated, service_role', (SELECT nspname FROM pg_namespace WHERE oid = pg_my_temp_schema())); END $$;

SET ROLE authenticated;
SELECT pg_temp.refused(format('DELETE FROM public.product_variants WHERE id = %L', pg_temp.vid(1)), 'is named by open orders');
SELECT pg_temp.refused(format('DELETE FROM public.products WHERE id = %L', pg_temp.pid(2)), 'is named by open orders');
-- A finished order, one in the trash and another shop's hold nothing back.
DELETE FROM public.product_variants WHERE id = pg_temp.vid(2);
DELETE FROM public.products WHERE id IN (pg_temp.pid(3), pg_temp.pid(4));
RESET ROLE;
DO $$ BEGIN
  ASSERT (SELECT array_agg(id ORDER BY id) = ARRAY[pg_temp.pid(1), pg_temp.pid(2)] FROM public.products), 'only the named ones stay';
  ASSERT (SELECT count(*) = 3 FROM public.product_variants), 'the free size is gone';
END $$;
-- The server still can: closing a shop deletes everything it has.
SET ROLE service_role;
DELETE FROM public.product_variants WHERE id = pg_temp.vid(1);
RESET ROLE;

-- ---- A job in which every row failed is a failed job --------------------------
DELETE FROM public.orders;
INSERT INTO public.orders (order_id, tenant_id, status, last_contacted_at)
SELECT 'late ' || n, '10000000-0000-4000-8000-000000000001', 'contacted', now() - interval '3 days' FROM generate_series(1, 2) n;
CREATE FUNCTION public.break_it() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'broken trigger'; END $$;
CREATE TRIGGER trg_break_it BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.break_it();
SET ROLE service_role;
SELECT pg_temp.refused('SELECT public.auto_move_to_no_response(48)', 'all 2 orders failed, the last with: broken trigger');
RESET ROLE;
-- One bad order does not stop the others, nor fail the run.
DROP TRIGGER trg_break_it ON public.orders;
CREATE TRIGGER trg_break_it BEFORE UPDATE ON public.orders FOR EACH ROW WHEN (OLD.order_id = 'late 1') EXECUTE FUNCTION public.break_it();
SET ROLE service_role;
DO $$ BEGIN ASSERT public.auto_move_to_no_response(48) = 1, 'the good one moves'; END $$;
RESET ROLE;

-- ---- A piece is on one order at a time ----------------------------------------
DROP TRIGGER trg_break_it ON public.orders;
DELETE FROM public.orders;
CREATE TRIGGER trg_orders_pieces_moved_on BEFORE UPDATE OF status, deleted_at ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_pieces_moved_on();
CREATE TRIGGER orders_guard_exchanged_original_status BEFORE UPDATE OF status ON public.orders FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.orders_guard_exchanged_original_status();
CREATE FUNCTION pg_temp.oid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
INSERT INTO public.orders (id, order_id, tenant_id, status, deleted_at, is_return, items) VALUES
  (pg_temp.oid(1), 'kept',         '10000000-0000-4000-8000-000000000001', 'new',            NULL,  false, '[]'),
  (pg_temp.oid(2), 'merged away',  '10000000-0000-4000-8000-000000000001', 'rejected',       NULL,  false, '[]'),
  (pg_temp.oid(3), 'undone split', '10000000-0000-4000-8000-000000000001', 'rejected',       now(), true,  '[]'),
  (pg_temp.oid(4), 'sale',         '10000000-0000-4000-8000-000000000001', 'delivered',      NULL,  false, '[]'),
  (pg_temp.oid(5), 'its refund',   '10000000-0000-4000-8000-000000000001', 'return_pending', NULL,  true,  '[]'),
  (pg_temp.oid(6), 'just refused', '10000000-0000-4000-8000-000000000001', 'rejected',       now(), false, '[]');
INSERT INTO public.order_merge_log (id, tenant_id, keep_order_id, archive_order_id, keep_before, archive_before)
VALUES ('b0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', pg_temp.oid(1), pg_temp.oid(2), '{"items": [], "price": 0, "delivery_fee": 0, "discount_amount": 0}', '{"status": "contacted"}');
INSERT INTO public.order_split_log (tenant_id, original_order_id, return_order_id, undone_at) VALUES ('10000000-0000-4000-8000-000000000001', pg_temp.oid(1), pg_temp.oid(3), now());
INSERT INTO public.after_sale_items (id, tenant_id, order_id, original_order_id, original_line_index, direction, qty, expects_back)
VALUES ('e0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', pg_temp.oid(5), pg_temp.oid(4), 0, 'back', 1, true);

SET ROLE service_role;
SELECT pg_temp.refused(format('UPDATE public.orders SET status = ''new'' WHERE id = %L', pg_temp.oid(2)), 'are on another order now');
SELECT pg_temp.refused(format('UPDATE public.orders SET deleted_at = NULL WHERE id = %L', pg_temp.oid(3)), 'are on another order now');
SELECT pg_temp.refused(format('SELECT public.process_return(%L, ''10000000-0000-4000-8000-000000000001'', ''x'', ''x'', NULL, ''[]'')', pg_temp.oid(2)), 'are on another order now');
UPDATE public.orders SET deleted_at = NULL WHERE id = pg_temp.oid(6);
UPDATE public.orders SET status = 'new' WHERE id = pg_temp.oid(6);
SELECT public.unmerge_orders_atomic('b0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001');
DO $$ BEGIN ASSERT (SELECT status = 'contacted' FROM public.orders WHERE id = pg_temp.oid(2)), 'undoing the merge opens it again'; END $$;

-- The refund waits for its piece: the sale stays sold, though a slip of the
-- hand (delivered instead of on its way) can still be put right.
SELECT pg_temp.refused(format('UPDATE public.orders SET status = ''return_pending'' WHERE id = %L', pg_temp.oid(4)), 'has an exchange or return');
UPDATE public.orders SET status = 'in_transit' WHERE id = pg_temp.oid(4);
SELECT pg_temp.refused(format('UPDATE public.orders SET status = ''return_pending'' WHERE id = %L', pg_temp.oid(4)), 'has an exchange or return');
-- Its refund called off, the sale comes back whole; the refund opened again has no piece to take in.
UPDATE public.orders SET status = 'cancelled' WHERE id = pg_temp.oid(5);
UPDATE public.orders SET status = 'return_pending' WHERE id = pg_temp.oid(4);
UPDATE public.orders SET status = 'return_pending' WHERE id = pg_temp.oid(5);
SELECT pg_temp.refused('SELECT public.receive_after_sale_item(''10000000-0000-4000-8000-000000000001'', ''e0000000-0000-4000-8000-000000000001'', ''sealed'')', 'already came back to the shelf');
RESET ROLE;
