-- Behaviour test for the order path audit, round 1 (24 Dec 2026), against the
-- newest definitions in packages/supabase/migrations (see run.sh). Finding ids
-- (B2, C3 ...) are the audit's. Every check raises on a wrong result. Each
-- step is its own transaction, as each click is, so rows get their own times.
\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF; END $$;
-- Runs a statement that must be refused with a message like p_like.
CREATE FUNCTION pg_temp.refused(p_sql text, p_like text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE p_like THEN RAISE EXCEPTION 'FAIL %: %', p_label, SQLERRM; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL % (went through)', p_label;
END $$;
CREATE FUNCTION pg_temp.oid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.pid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('c0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.line(p int, q int, more jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('product_id', pg_temp.pid(p), 'name', 'p' || p, 'quantity', q, 'price', 1000) || more $$;
CREATE FUNCTION pg_temp.take_in(n int, dests jsonb, reason text DEFAULT 'رفض') RETURNS void LANGUAGE sql AS $$
  SELECT public.process_return(pg_temp.oid(n), '10000000-0000-4000-8000-000000000001', reason, 'desk', NULL, dests) $$;
CREATE FUNCTION pg_temp.undo(n int) RETURNS void LANGUAGE sql AS $$
  SELECT public.undo_return(pg_temp.oid(n), '10000000-0000-4000-8000-000000000001') $$;
CREATE FUNCTION pg_temp.o(n int) RETURNS public.orders LANGUAGE sql AS $$ SELECT * FROM public.orders WHERE id = pg_temp.oid(n) $$;
CREATE FUNCTION pg_temp.merge(a int, b int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.merge_orders_atomic(pg_temp.oid(a), pg_temp.oid(b), '10000000-0000-4000-8000-000000000001', 'staff') $$;

-- The live triggers.
CREATE FUNCTION public.log_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public.order_status_history (order_id, from_status, to_status, tenant_id) VALUES (NEW.id, OLD.status, NEW.status, NEW.tenant_id);
  RETURN NEW;
END $$;
CREATE TRIGGER trg_log AFTER UPDATE OF status ON public.orders FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.log_status();
CREATE TRIGGER aa_orders_refund_closes_as_refund BEFORE INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW WHEN (NEW.is_return AND NEW.status IN ('delivered', 'completed')) EXECUTE FUNCTION public.orders_refund_closes_as_refund();
CREATE TRIGGER orders_stamp_delivered_at BEFORE INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_stamp_delivered_at();
CREATE TRIGGER trg_orders_stamp_refund_paid_at BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_stamp_refund_paid_at();
CREATE TRIGGER trg_orders_refund_state_guard BEFORE UPDATE OF refund_status, refunded_at, refunded_amount ON public.orders FOR EACH ROW EXECUTE FUNCTION public.tg_orders_refund_state_guard();
CREATE TRIGGER trg_orders_refund_state_sync AFTER INSERT OR UPDATE OF status, price, items, deleted_at ON public.orders FOR EACH ROW EXECUTE FUNCTION public.tg_orders_refund_state_sync();
CREATE TRIGGER trg_orders_refuse_shipped_trash BEFORE UPDATE OF deleted_at ON public.orders FOR EACH ROW
  WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION public.orders_refuse_shipped_trash();
CREATE TRIGGER trg_inv_order_changed AFTER INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.inv_order_changed();
CREATE TRIGGER trg_prime AFTER UPDATE OF status ON public.orders FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.prime_queue_order_change();

INSERT INTO public.products (id, tenant_id, stock_quantity)
SELECT pg_temp.pid(n), '10000000-0000-4000-8000-000000000001', 0 FROM generate_series(1, 9) n;
INSERT INTO public.products (id, tenant_id) VALUES (pg_temp.pid(99), '20000000-0000-4000-8000-000000000002');

-- ---- B2: the database owns the delivery day -------------------------------
INSERT INTO public.orders (id, order_id, status) VALUES (pg_temp.oid(1), '1', 'in_transit');
UPDATE public.orders SET status = 'delivered' WHERE id = pg_temp.oid(1);
SELECT pg_temp.check((pg_temp.o(1)).delivered_at IS NOT NULL, 'B2: stamped on delivery');
UPDATE public.orders SET status = 'in_transit' WHERE id = pg_temp.oid(1);
SELECT pg_temp.check((pg_temp.o(1)).delivered_at IS NULL, 'B2: cleared when it goes back on the road');
UPDATE public.orders SET status = 'delivered', delivered_at = '2026-12-01' WHERE id = pg_temp.oid(1);
UPDATE public.orders SET status = 'completed' WHERE id = pg_temp.oid(1);
SELECT pg_temp.check((pg_temp.o(1)).delivered_at = '2026-12-01', 'B2: a date sent with the move wins and completing keeps it');
-- undo_return reads the sale day from the order's history.
UPDATE public.order_status_history SET changed_at = changed_at - (
   SELECT max(changed_at) - '2026-12-01' FROM public.order_status_history WHERE order_id = pg_temp.oid(1) AND to_status = 'delivered')
 WHERE order_id = pg_temp.oid(1);
SELECT pg_temp.take_in(1, '[]');
SELECT pg_temp.undo(1);
SELECT pg_temp.check((pg_temp.o(1)).status = 'completed' AND (pg_temp.o(1)).delivered_at = '2026-12-01', 'B2: a return and its undo keep the day');

-- ---- F1, F6, F9, F11: refunds ---------------------------------------------
UPDATE public.orders SET items = jsonb_build_array(pg_temp.line(1, 1)), price = 36750 WHERE id = pg_temp.oid(1);
INSERT INTO public.orders (id, order_id, status, is_return, original_order_id, items, price)
VALUES (pg_temp.oid(2), 'RTN-1-1', 'in_transit', true, pg_temp.oid(1), jsonb_build_array(pg_temp.line(1, 1)), -10000);
INSERT INTO public.after_sale_items VALUES (pg_temp.oid(2), '10000000-0000-4000-8000-000000000001', 'back', 1, 36750);
SELECT pg_temp.check((pg_temp.o(1)).refund_status = 'pending', 'an open refund is pending on the original');
UPDATE public.orders SET status = 'completed', refund_paid_at = '2026-11-20' WHERE id = pg_temp.oid(2);
SELECT pg_temp.check((pg_temp.o(2)).status = 'refund_delivered', 'F6: a refund closes as refund_delivered');
SELECT pg_temp.check((pg_temp.o(2)).refund_paid_at = '2026-11-20', 'F1: the server may give the day it was paid');
SELECT pg_temp.check((pg_temp.o(1)).refund_status = 'refunded' AND (pg_temp.o(1)).refunded_at = '2026-11-20', 'F1: the original carries that day');
SELECT pg_temp.check((pg_temp.o(1)).refunded_amount = 10000, 'F11: the original counts what was paid back');
UPDATE public.orders SET refund_paid_at = '2026-01-01' WHERE id = pg_temp.oid(2);
SELECT pg_temp.check((pg_temp.o(2)).refund_paid_at = '2026-11-20', 'the day does not move afterwards');
SELECT pg_temp.refused(format('UPDATE public.orders SET deleted_at = now() WHERE id = %L', pg_temp.oid(2)), '%has shipped%', 'F9: a paid refund cannot be trashed');
UPDATE public.orders SET status = 'in_transit' WHERE id = pg_temp.oid(2);
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, UPDATE ON public.orders TO authenticated;
GRANT INSERT ON public.order_status_history TO authenticated;
SET ROLE authenticated;
UPDATE public.orders SET status = 'refund_delivered', refund_paid_at = '2026-01-01' WHERE id = 'a0000000-0000-4000-8000-000000000002';
RESET ROLE;
SELECT pg_temp.check((pg_temp.o(2)).refund_paid_at > now() - interval '1 minute', 'F1: a signed-in user gets now()');
UPDATE public.orders SET status = 'in_transit' WHERE id = pg_temp.oid(2);
UPDATE public.orders SET status = 'refund_delivered', refund_paid_at = now() + interval '1 year' WHERE id = pg_temp.oid(2);
SELECT pg_temp.check((pg_temp.o(2)).refund_paid_at <= now(), 'F1: never a future day');

-- ---- C2: after-sale orders are not taken in as parcels ---------------------
UPDATE public.orders SET status = 'in_transit' WHERE id = pg_temp.oid(2);
SELECT pg_temp.refused(format('SELECT pg_temp.take_in(2, %L)', '[]'), 'process_return: after-sale order%', 'C2: a refund order is refused');
SELECT pg_temp.check((pg_temp.o(2)).status = 'in_transit', 'C2: and it stays on its way');
INSERT INTO public.orders (id, order_id, status, is_return) VALUES (pg_temp.oid(3), 'split', 'in_transit', true);
SELECT pg_temp.take_in(3, '[]');
SELECT pg_temp.check((pg_temp.o(3)).status = 'rejected', 'C2: the returned half of a split still goes in');
INSERT INTO public.orders (id, order_id, status, is_replacement) VALUES (pg_temp.oid(4), 'RPL-1', 'delivered', true), (pg_temp.oid(5), 'RPL-2', 'in_transit', true);
INSERT INTO public.after_sale_items VALUES (pg_temp.oid(4)), (pg_temp.oid(5));
SELECT pg_temp.refused(format('SELECT pg_temp.take_in(4, %L)', '[]'), 'process_return: after-sale order%', 'C2: a delivered replacement is refused');
SELECT pg_temp.take_in(5, '[]');
SELECT pg_temp.check((pg_temp.o(5)).status = 'rejected', 'C2: a replacement refused at the door comes back whole');

-- ---- C3: a shortage survives a damaged or open-box take-in -----------------
UPDATE public.products SET stock_quantity = -6 WHERE id = pg_temp.pid(2);
INSERT INTO public.orders (id, order_id, status, items) SELECT pg_temp.oid(n), n::text, 'in_transit', jsonb_build_array(pg_temp.line(2, 1)) FROM generate_series(10, 11) n;
SELECT pg_temp.check((SELECT stock_quantity = -8 FROM public.products WHERE id = pg_temp.pid(2)), 'two pieces left');
SELECT pg_temp.take_in(10, jsonb_build_array(pg_temp.line(2, 1, '{"dest":"write_off"}')));
SELECT pg_temp.check((SELECT stock_quantity = -8 FROM public.products WHERE id = pg_temp.pid(2)), 'C3: damaged: the piece is gone, the shortage stays');
SELECT pg_temp.take_in(11, jsonb_build_array(pg_temp.line(2, 1, '{"dest":"open_box"}')));
SELECT pg_temp.check((SELECT stock_quantity = -8 AND open_box_quantity = 1 FROM public.products WHERE id = pg_temp.pid(2)), 'C3: open box: one on that pile, the shortage stays');
SELECT pg_temp.undo(10);
SELECT pg_temp.undo(11);
SELECT pg_temp.check((SELECT stock_quantity = -8 AND open_box_quantity = 0 FROM public.products WHERE id = pg_temp.pid(2)), 'C3: undo mirrors it');
SELECT pg_temp.check((SELECT sum(delta_stock) = -2 AND sum(delta_open_box) = 0 FROM public.inventory_ledger WHERE product_id = pg_temp.pid(2)), 'C3: the ledger explains every move');

-- ---- C4: an open-box line comes back to the open-box pile once --------------
UPDATE public.products SET open_box_quantity = 5 WHERE id = pg_temp.pid(3);
INSERT INTO public.orders (id, order_id, status, items) SELECT pg_temp.oid(n), n::text, 'in_transit', jsonb_build_array(pg_temp.line(3, 1, '{"is_open_box":true}')) FROM generate_series(12, 14) n;
SELECT pg_temp.take_in(12, jsonb_build_array(pg_temp.line(3, 1, '{"is_open_box":true,"dest":"open_box"}')));
SELECT pg_temp.take_in(13, jsonb_build_array(pg_temp.line(3, 1, '{"is_open_box":true,"dest":"restock"}')));
SELECT pg_temp.take_in(14, jsonb_build_array(pg_temp.line(3, 1, '{"is_open_box":true,"dest":"write_off"}')));
SELECT pg_temp.check((SELECT stock_quantity = 0 AND open_box_quantity = 4 FROM public.products WHERE id = pg_temp.pid(3)), 'C4: two back, one damaged, new stock untouched');
SELECT pg_temp.undo(14);
SELECT pg_temp.check((SELECT stock_quantity = 0 AND open_box_quantity = 4 FROM public.products WHERE id = pg_temp.pid(3)), 'C4: undo of the damaged one: out with the customer again');

-- ---- C8, C9, F8 ------------------------------------------------------------
INSERT INTO public.order_reasons (id, tenant_id, kind, label_ar, label_en) VALUES
  ('d0000000-0000-4000-8000-000000000001', NULL, 'reject', 'رفض', 'Refused'), ('d0000000-0000-4000-8000-000000000002', NULL, 'cancel', 'لغاه', 'Cancelled');
INSERT INTO public.orders (id, order_id, status, items, reason_id)
VALUES (pg_temp.oid(15), '15', 'in_transit', jsonb_build_array(pg_temp.line(77, 1), pg_temp.line(4, 1)), 'd0000000-0000-4000-8000-000000000002');
SELECT pg_temp.take_in(15, jsonb_build_array(pg_temp.line(77, 1, '{"dest":"write_off"}'), pg_temp.line(4, 1, '{"dest":"restock"}')));
SELECT pg_temp.check((pg_temp.o(15)).status = 'rejected', 'C8: a deleted product does not block the return');
SELECT pg_temp.check((pg_temp.o(15)).reason_id = 'd0000000-0000-4000-8000-000000000001', 'F8: the reason id follows the desk''s reason');
SELECT pg_temp.refused(format('SELECT pg_temp.take_in(15, %L)', '[]'), '%already processed%', 'the same parcel is taken in once');
UPDATE public.orders SET status = 'in_transit' WHERE id = pg_temp.oid(15);
SELECT pg_temp.take_in(15, jsonb_build_array(pg_temp.line(4, 1, '{"dest":"restock"}')), 'كلام حر');
SELECT pg_temp.check((pg_temp.o(15)).status = 'rejected' AND (pg_temp.o(15)).reason_id IS NULL, 'C9: sent again, taken in again; F8: free text clears the id');
SELECT pg_temp.check((SELECT stock_quantity = 0 FROM public.products WHERE id = pg_temp.pid(4)), 'C9: and the piece is on the shelf once');
INSERT INTO public.orders (id, order_id, status) VALUES (pg_temp.oid(16), '16', 'in_transit');
SELECT pg_temp.refused(format('SELECT pg_temp.take_in(16, %L)', jsonb_build_array(pg_temp.line(99, 1, '{"dest":"restock"}'))), '%does not belong%', 'C8: another shop''s product is still refused');

-- ---- C6: a trashed confirmed order holds nothing ---------------------------
INSERT INTO public.orders (id, order_id, status, items) VALUES
  (pg_temp.oid(17), '17', 'confirmed', jsonb_build_array(pg_temp.line(5, 1))), (pg_temp.oid(18), '18', 'confirmed', jsonb_build_array(pg_temp.line(5, 1)));
UPDATE public.orders SET deleted_at = now() WHERE id = pg_temp.oid(17);
SELECT public.recompute_inventory('10000000-0000-4000-8000-000000000001');
SELECT pg_temp.check((SELECT reserved_quantity = 1 FROM public.products WHERE id = pg_temp.pid(5)), 'C6: recalculate counts only the live order');

-- ---- C5/B5: merge ----------------------------------------------------------
INSERT INTO public.product_variants (id, tenant_id) SELECT pg_temp.pid(n), '10000000-0000-4000-8000-000000000001' FROM generate_series(40, 42) n;
INSERT INTO public.orders (id, order_id, status, items, price) VALUES
  (pg_temp.oid(20), '20', 'new', jsonb_build_array(pg_temp.line(6, 1, jsonb_build_object('variant_id', pg_temp.pid(40))), pg_temp.line(7, 1), pg_temp.line(8, 1)), 3000),
  (pg_temp.oid(21), '21', 'contacted', jsonb_build_array(pg_temp.line(6, 1, jsonb_build_object('variant_id', pg_temp.pid(42))), pg_temp.line(7, 2), pg_temp.line(8, 1, '{"is_open_box":true}')), 4000);
SELECT pg_temp.merge(20, 21);
SELECT pg_temp.check(jsonb_array_length((pg_temp.o(20)).items) = 5, 'C5: two sizes and an open box stay apart, the same thing joins');
SELECT pg_temp.check((pg_temp.o(20)).items @> jsonb_build_array(pg_temp.line(7, 3)), 'C5: the joined line counts three');
SELECT pg_temp.check((pg_temp.o(20)).price = 7000 AND (pg_temp.o(21)).is_archived, 'the merge itself');
SELECT public.unmerge_orders_atomic(id, tenant_id) FROM public.order_merge_log;
SELECT pg_temp.check(jsonb_array_length((pg_temp.o(20)).items) = 3 AND (pg_temp.o(21)).status = 'contacted', 'unmerge puts both back');
SELECT pg_temp.merge(20, 21);
UPDATE public.orders SET price = 6500 WHERE id = pg_temp.oid(20);
SELECT pg_temp.refused('SELECT public.unmerge_orders_atomic(id, tenant_id) FROM public.order_merge_log WHERE undone_at IS NULL', '%edited after the merge%', 'B5: undo never writes over an edit');
INSERT INTO public.orders (id, order_id, status, is_return, deleted_at) VALUES
  (pg_temp.oid(22), '22', 'in_transit', false, NULL), (pg_temp.oid(23), '23', 'confirmed', true, NULL),
  (pg_temp.oid(24), '24', 'new', false, now()), (pg_temp.oid(25), '25', 'confirmed', false, NULL), (pg_temp.oid(26), '26', 'new', false, NULL);
INSERT INTO public.prime_shipments (order_id, tenant_id) VALUES (pg_temp.oid(25), '10000000-0000-4000-8000-000000000001');
SELECT pg_temp.refused('SELECT pg_temp.merge(26, 22)', '%still in the shop%', 'C5: shipped');
SELECT pg_temp.refused('SELECT pg_temp.merge(26, 23)', '%refund or replacement%', 'C5: refund');
SELECT pg_temp.refused('SELECT pg_temp.merge(26, 24)', '%trash%', 'C5: trashed');
SELECT pg_temp.refused('SELECT pg_temp.merge(26, 25)', '%sent to the courier%', 'C5: live parcel');

-- ---- Undo of a split never writes over a later edit -------------------------
INSERT INTO public.orders (id, order_id, status, is_return) VALUES (pg_temp.oid(30), '30', 'delivered', false), (pg_temp.oid(31), '31', 'rejected', true);
INSERT INTO public.order_split_log (tenant_id, original_order_id, return_order_id, original_before)
VALUES ('10000000-0000-4000-8000-000000000001', pg_temp.oid(30), pg_temp.oid(31), '{"items":[],"price":5,"status":"in_transit"}');
INSERT INTO public.order_events (order_id, kind, data) VALUES (pg_temp.oid(30), 'edit', '{"fields":[{"f":"price"}]}');
SELECT pg_temp.refused('SELECT public.unsplit_order_atomic(id, tenant_id) FROM public.order_split_log', '%edited after the split%', 'B7: refused after an edit');
UPDATE public.order_events SET data = '{"fields":[{"f":"notes"}]}';
SELECT public.unsplit_order_atomic(id, tenant_id) FROM public.order_split_log;
SELECT pg_temp.check((pg_temp.o(30)).status = 'in_transit' AND (pg_temp.o(30)).delivered_at IS NULL, 'B7: a note does not stop it');

-- ---- E4: a parcel whose order moved back is cancelled at Prime ---------------
UPDATE public.orders SET status = 'suspended' WHERE id = pg_temp.oid(25);
SELECT pg_temp.check((SELECT cancel_needed_at IS NOT NULL AND push_needed_at IS NULL FROM public.prime_shipments), 'E4: moved back asks for the cancel');
UPDATE public.orders SET status = 'confirmed' WHERE id = pg_temp.oid(25);
SELECT pg_temp.check((SELECT push_needed_at IS NOT NULL FROM public.prime_shipments), 'E4: coming back asks for a push');

-- ---- B8: 48 quiet hours from the later of contact and move ------------------
INSERT INTO public.orders (id, order_id, status, last_contacted_at, scheduled_date) VALUES
  (pg_temp.oid(50), '50', 'contacted', now() - interval '3 days', NULL),
  (pg_temp.oid(51), '51', 'new', now() - interval '3 days', NULL),
  (pg_temp.oid(52), '52', 'contacted', now() - interval '3 days', current_date + 5);
UPDATE public.orders SET status = 'contacted' WHERE id = pg_temp.oid(51);
SELECT pg_temp.check(public.auto_move_to_no_response(48) = 1, 'B8: one order moves');
SELECT pg_temp.check((pg_temp.o(50)).status = 'no_response' AND (pg_temp.o(51)).status = 'contacted' AND (pg_temp.o(52)).status = 'contacted',
  'B8: not one just moved to contacted, not one with a delivery day ahead');

-- ---- D7: the waiting alert counts real open orders ---------------------------
DELETE FROM public.orders WHERE status = 'new';
INSERT INTO public.orders (id, order_id, status, created_at, deleted_at, guide_practice, is_test) VALUES
  (pg_temp.oid(60), '60', 'new', now() - interval '4 hours', now(), false, false), (pg_temp.oid(61), '61', 'new', now() - interval '4 hours', NULL, true, false),
  (pg_temp.oid(62), '62', 'new', now() - interval '4 hours', NULL, false, true);
SELECT pg_temp.check(public.check_order_sla() = 0, 'D7: trashed, practice and test orders are not waiting');

-- ---- The plain way through, with and without a size -------------------------
INSERT INTO public.products (id, tenant_id, stock_quantity) SELECT pg_temp.pid(n), '10000000-0000-4000-8000-000000000001', 10 FROM generate_series(70, 72) n;
INSERT INTO public.product_variants (id, tenant_id, stock_quantity) VALUES (pg_temp.pid(80), '10000000-0000-4000-8000-000000000001', 10);
CREATE FUNCTION pg_temp.shelf(n int) RETURNS text LANGUAGE sql AS $$
  SELECT stock_quantity || ' in stock, ' || reserved_quantity || ' held'
    FROM (SELECT id, stock_quantity, reserved_quantity FROM public.products
          UNION ALL SELECT id, stock_quantity, reserved_quantity FROM public.product_variants) s
   WHERE id = pg_temp.pid(n) $$;
INSERT INTO public.orders (id, order_id, status, items) VALUES
  (pg_temp.oid(70), '70', 'new', jsonb_build_array(pg_temp.line(70, 2))),
  (pg_temp.oid(71), '71', 'new', jsonb_build_array(pg_temp.line(71, 2, jsonb_build_object('variant_id', pg_temp.pid(80)))));
SELECT pg_temp.check(pg_temp.shelf(70) = '10 in stock, 0 held' AND pg_temp.shelf(80) = '10 in stock, 0 held', 'a new order holds nothing');
UPDATE public.orders SET status = 'confirmed' WHERE id IN (pg_temp.oid(70), pg_temp.oid(71));
SELECT pg_temp.check(pg_temp.shelf(70) = '10 in stock, 2 held', 'confirmed: the pieces are held');
SELECT pg_temp.check(pg_temp.shelf(80) = '10 in stock, 2 held' AND pg_temp.shelf(71) = '10 in stock, 0 held', 'confirmed: the size is held, not its product');
UPDATE public.orders SET status = 'in_transit' WHERE id IN (pg_temp.oid(70), pg_temp.oid(71));
SELECT pg_temp.check(pg_temp.shelf(70) = '8 in stock, 0 held', 'shipped: the pieces are gone');
SELECT pg_temp.check(pg_temp.shelf(80) = '8 in stock, 0 held', 'shipped: the size is gone');
INSERT INTO public.orders (id, order_id, status, items) VALUES (pg_temp.oid(72), '72', 'confirmed', jsonb_build_array(pg_temp.line(72, 3)));
UPDATE public.orders SET deleted_at = now() WHERE id = pg_temp.oid(72);
SELECT pg_temp.check(pg_temp.shelf(72) = '10 in stock, 0 held', 'the trash lets go of the pieces');
INSERT INTO public.orders (id, order_id, status, is_return, items) VALUES (pg_temp.oid(73), '73', 'confirmed', true, jsonb_build_array(pg_temp.line(72, 1)));
SELECT public.recompute_inventory('10000000-0000-4000-8000-000000000001');
SELECT pg_temp.check(pg_temp.shelf(72) = '10 in stock, 0 held', 'recalculate: a refund holds nothing');

-- ---- An order that waits rings, one just contacted stays --------------------
INSERT INTO public.orders (id, order_id, status, created_at) VALUES
  (pg_temp.oid(74), '74', 'new', now() - interval '3 hours'), (pg_temp.oid(75), '75', 'confirmed', now() - interval '3 hours');
SELECT pg_temp.check(public.check_order_sla() = 1, 'a waiting order rings');
SELECT pg_temp.check((SELECT payload ->> 'count' FROM public.notifications WHERE type = 'order.sla_breached') = '1', 'and only the order that waits is counted');
SELECT pg_temp.check(public.check_order_sla() = 0, 'and not again within the quiet hours');
INSERT INTO public.orders (id, order_id, status, last_contacted_at) VALUES (pg_temp.oid(76), '76', 'contacted', now() - interval '1 minute');
SELECT pg_temp.check(public.auto_move_to_no_response(48) = 0, 'contacted a minute ago: not "no answer" yet');
