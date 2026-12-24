-- Behaviour test for public.undo_return (returns desk round 1, 18 Dec), with
-- public.process_return, run against their newest definitions in
-- packages/supabase/migrations (see run.sh). Every check raises on a wrong
-- result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test, called as the service role:
--   * undo puts the order back in the status it had before the return
--     (in transit, completed), not always 'confirmed';
--   * an order refused before the desk took it in stays refused and gets its
--     old reason back; a second undo cannot give the same stock back twice;
--   * an order with no history keeps the old answer, 'confirmed';
--   * a person from another shop cannot undo;
--   * the desk takes in only what the order holds, and undoing a write-off
--     never leaves more stock than before (security audit, 24 Dec 2026).
-- Each statement runs in its own transaction, as each desk click does, so
-- the history rows get their own times.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- Shop 1: one product with 10 on the shelf.
INSERT INTO public.products (id, tenant_id, stock_quantity) VALUES
  ('c0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 10);

INSERT INTO public.orders (id, tenant_id, order_id, status, rejection_reason) VALUES
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '1001', 'in_transit', NULL),
  ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '1002', 'in_transit', NULL),
  ('a0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '1003', 'completed',  NULL),
  ('a0000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '1004', 'rejected',   'قديم بلا سجل');

-- Every order holds two of the product.
UPDATE public.orders SET items = '[{"product_id":"c0000000-0000-4000-8000-000000000001","quantity":2}]'::jsonb;

-- 1002 was refused on a call before it reached the desk.
UPDATE public.orders SET status = 'rejected', rejection_reason = 'الزبون رفض بالتلفون' WHERE order_id = '1002';

-- 1. In transit -> desk (two pieces written off) -> undo = in transit, stock back.
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.process_return('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
  'رفض الطلب', 'desk', NULL,
  '[{"product_id":"c0000000-0000-4000-8000-000000000001","quantity":2,"dest":"write_off"}]'::jsonb);
COMMIT;
SELECT pg_temp.check((SELECT status = 'rejected' FROM public.orders WHERE order_id = '1001'), '1001 taken in');
SELECT pg_temp.check((SELECT stock_quantity = 8 FROM public.products), 'two pieces written off');

BEGIN;
SET LOCAL ROLE service_role;
SELECT public.undo_return('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001');
COMMIT;
SELECT pg_temp.check((SELECT status = 'in_transit' AND rejection_reason IS NULL FROM public.orders WHERE order_id = '1001'), '1001 back in transit, reason cleared');
SELECT pg_temp.check((SELECT stock_quantity = 10 FROM public.products), 'write-off given back');

-- Taken in again after the undo works.
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.process_return('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
  'رفض الطلب', 'desk', NULL,
  '[{"product_id":"c0000000-0000-4000-8000-000000000001","quantity":1,"dest":"restock"}]'::jsonb);
COMMIT;
SELECT pg_temp.check((SELECT status = 'rejected' FROM public.orders WHERE order_id = '1001'), '1001 taken in again');

-- 2. Refused before the desk -> desk -> undo = still refused, old reason back.
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.process_return('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
  'سبب الديسك', 'desk', NULL,
  '[{"product_id":"c0000000-0000-4000-8000-000000000001","quantity":1,"dest":"write_off"}]'::jsonb);
COMMIT;
SELECT pg_temp.check((SELECT stock_quantity = 9 FROM public.products), '1002 piece written off');

BEGIN;
SET LOCAL ROLE service_role;
SELECT public.undo_return('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
COMMIT;
SELECT pg_temp.check((SELECT status = 'rejected' AND rejection_reason = 'الزبون رفض بالتلفون' FROM public.orders WHERE order_id = '1002'), '1002 still refused, old reason back');
SELECT pg_temp.check((SELECT stock_quantity = 10 FROM public.products), '1002 write-off given back');

-- A second undo is refused: the same stock never comes back twice.
DO $$
BEGIN
  SET LOCAL ROLE service_role;
  PERFORM public.undo_return('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'FAIL second undo of 1002 went through';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE '%has no return to undo%' THEN RAISE; END IF;
END $$;
SELECT pg_temp.check((SELECT stock_quantity = 10 FROM public.products), 'second undo moved no stock');

-- 3. Completed (the customer sent it back) -> desk -> undo = completed.
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.process_return('a0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
  'منتج خاطئ', 'desk', NULL, '[]'::jsonb);
COMMIT;
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.undo_return('a0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001');
COMMIT;
SELECT pg_temp.check((SELECT status = 'completed' FROM public.orders WHERE order_id = '1003'), '1003 back to completed');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.order_status_history
                       WHERE order_id = 'a0000000-0000-4000-8000-000000000003' AND notes = 'undo_return' AND to_status = 'completed'),
                     '1003 undo written in the history');

-- 4. Old data with no history: the old answer, confirmed.
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.undo_return('a0000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001');
COMMIT;
SELECT pg_temp.check((SELECT status = 'confirmed' AND rejection_reason IS NULL FROM public.orders WHERE order_id = '1004'), '1004 with no history goes to confirmed');

-- 5. A signed-in person from another shop cannot undo.
DO $$
BEGIN
  PERFORM set_config('test.role', 'authenticated', true);
  PERFORM set_config('test.tenants', '20000000-0000-4000-8000-000000000002', true);
  PERFORM public.undo_return('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'FAIL another shop undid 1001';
EXCEPTION WHEN insufficient_privilege THEN
  NULL;
END $$;
SELECT pg_temp.check((SELECT status = 'rejected' FROM public.orders WHERE order_id = '1001'), '1001 untouched by another shop');

-- 6. More pieces than the order holds, over two lines, or a product that is not on it.
INSERT INTO public.products (id, tenant_id, stock_quantity) VALUES
  ('c0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 5);
INSERT INTO public.orders (id, tenant_id, order_id, status, items) VALUES
  ('a0000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', '1006', 'in_transit',
   '[{"product_id":"c0000000-0000-4000-8000-000000000002","quantity":8}]');
DO $$
DECLARE v_bad jsonb;
BEGIN
  FOR v_bad IN SELECT * FROM jsonb_array_elements('[
    [{"product_id":"c0000000-0000-4000-8000-000000000002","quantity":5,"dest":"write_off"},
     {"product_id":"c0000000-0000-4000-8000-000000000002","quantity":4,"dest":"restock"}],
    [{"product_id":"c0000000-0000-4000-8000-000000000001","quantity":1,"dest":"write_off"}]]'::jsonb) LOOP
    BEGIN
      PERFORM public.process_return('a0000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 'x', 'desk', NULL, v_bad);
      RAISE EXCEPTION 'FAIL the desk took in what is not on the order: %', v_bad;
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
  END LOOP;
END $$;
SELECT pg_temp.check((SELECT status = 'in_transit' FROM public.orders WHERE order_id = '1006'), '1006 not taken in');

-- 7. Eight written off with five on the shelf, then undone: five again, not eight.
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.process_return('a0000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 'x', 'desk', NULL,
  '[{"product_id":"c0000000-0000-4000-8000-000000000002","quantity":8,"dest":"write_off"}]'::jsonb);
COMMIT;
-- No stock trigger runs in this suite, so the eight never came back first: the
-- count says three short, and the ledger says the same eight.
SELECT pg_temp.check((SELECT stock_quantity = -3 FROM public.products WHERE id = 'c0000000-0000-4000-8000-000000000002'), 'the shortage stays visible');
SELECT pg_temp.check((SELECT delta_stock = -8 FROM public.inventory_ledger WHERE order_id = 'a0000000-0000-4000-8000-000000000006' AND reason = 'return:write_off'), 'the ledger says what moved');
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.undo_return('a0000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001');
COMMIT;
SELECT pg_temp.check((SELECT stock_quantity = 5 FROM public.products WHERE id = 'c0000000-0000-4000-8000-000000000002'), 'undo gives back only what was taken');
