-- Refund or swap a piece that was itself a swap (Ali, 24 Dec 2026). The most
-- the customer gets back is all they paid: the first price plus the differences.
\set ON_ERROR_STOP 1
CREATE FUNCTION public.order_was_delivered(_id uuid, _at timestamptz) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT _at IS NOT NULL $$;
CREATE TRIGGER trg_orders_refuse_second_refund BEFORE UPDATE OF status, deleted_at ON public.orders FOR EACH ROW
    WHEN (NEW.original_order_id IS NOT NULL AND (NEW.is_return OR NEW.is_replacement)
          AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at))
    EXECUTE FUNCTION public.orders_refuse_second_refund();
CREATE TRIGGER orders_guard_exchanged_original_status BEFORE UPDATE OF status ON public.orders FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.orders_guard_exchanged_original_status();

INSERT INTO public.tenants VALUES ('10000000-0000-4000-8000-000000000001', '{"after_sale": {"default_fee_kept": 5000}}');
INSERT INTO public.products (id, tenant_id, price, stock_quantity) VALUES
  ('c0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 25000, 50),
  ('c0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 30000, 50),
  ('c0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 10000, 50);
INSERT INTO public.orders (id, order_id, sequence_number, status, items, price) 
SELECT ('a0000000-0000-4000-8000-00000000000' || n)::uuid, 'S-' || n, n, 'completed',
       '[{"product_id":"c0000000-0000-4000-8000-000000000001","name":"first","quantity":1,"price":25000}]', 25000
  FROM generate_series(1, 6) n;

-- Swaps the only line of _src for _qty of a product and delivers it.
CREATE FUNCTION pg_temp.swap(_src uuid, _product int, _qty int DEFAULT 1, _set int DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN
  r := public.create_after_sale_order('10000000-0000-4000-8000-000000000001', _src, 'replacement', '[{"original_line":0,"qty":1}]',
         jsonb_build_array(jsonb_build_object('product_id', 'c0000000-0000-4000-8000-00000000000' || _product, 'qty', _qty)), _set_amount => _set);
  UPDATE public.orders SET status = 'delivered' WHERE id = (r->>'id')::uuid;
  RETURN (r->>'id')::uuid;
END $$;
CREATE FUNCTION pg_temp.refund(_src uuid, _qty int DEFAULT 1, _set int DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.create_after_sale_order('10000000-0000-4000-8000-000000000001', _src, 'refund',
         jsonb_build_array(jsonb_build_object('original_line', 0, 'qty', _qty)), _set_amount => _set)
$$;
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

DO $$
DECLARE
  o1 uuid := 'a0000000-0000-4000-8000-000000000001'; o2 uuid := 'a0000000-0000-4000-8000-000000000002';
  o3 uuid := 'a0000000-0000-4000-8000-000000000003'; o4 uuid := 'a0000000-0000-4000-8000-000000000004';
  o5 uuid := 'a0000000-0000-4000-8000-000000000005'; o6 uuid := 'a0000000-0000-4000-8000-000000000006';
  s uuid; s2 uuid; r jsonb; r2 jsonb; row public.orders%ROWTYPE;
BEGIN
  -- 25,000 swapped for 30,000 (5,000 more): 30,000 can come back, no more.
  s := pg_temp.swap(o1, 2);
  PERFORM pg_temp.refused(format('SELECT pg_temp.refund(%L, 1, 25001)', s), 'between 0 and 25000');
  r := pg_temp.refund(s);
  ASSERT (r->'after_sale'->>'credit')::int = 30000, 'first price plus the difference: ' || r;
  ASSERT r->>'order_id' = 'RTN-1-1', 'the number of the first sale: ' || r;
  SELECT * INTO row FROM public.orders WHERE id = (r->>'id')::uuid;
  ASSERT row.price = -30000 AND row.original_order_id = o1, 'belongs to the first sale';
  ASSERT (SELECT original_order_id = s FROM public.after_sale_items WHERE order_id = row.id), 'its line names the swap';
  PERFORM pg_temp.refused(format('SELECT pg_temp.refund(%L)', s), '0 left to take back');
  PERFORM pg_temp.refused(format('SELECT pg_temp.refund(%L)', o1), '0 left to take back');
  -- The first sale follows the refund.
  PERFORM public.refresh_original_refund_state(o1);
  ASSERT (SELECT refund_status = 'pending' FROM public.orders WHERE id = o1), 'open';
  UPDATE public.orders SET status = 'refund_delivered' WHERE id = row.id;
  PERFORM public.refresh_original_refund_state(o1);
  ASSERT (SELECT refund_status = 'refunded' AND refunded_amount = 30000 FROM public.orders WHERE id = o1), 'all back';
  -- The refunded swap stays delivered.
  UPDATE public.orders SET delivered_at = now() WHERE id = s;
  PERFORM pg_temp.refused(format('UPDATE public.orders SET status = ''rejected'' WHERE id = %L', s), 'has an exchange or return');

  -- A refused refund made again, then the first one brought back: refused.
  s := pg_temp.swap(o2, 2);
  r := pg_temp.refund(s);
  UPDATE public.orders SET status = 'refund_failed' WHERE id = (r->>'id')::uuid;
  r2 := pg_temp.refund(s);
  ASSERT r2->>'order_id' = 'RTN-2-2', 'the next number: ' || r2;
  BEGIN
    UPDATE public.orders SET status = 'in_transit' WHERE id = (r->>'id')::uuid;
    RAISE EXCEPTION 'FAIL paid back twice';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF;
  END;
  UPDATE public.orders SET status = 'refund_failed' WHERE id = (r2->>'id')::uuid;
  UPDATE public.orders SET status = 'in_transit' WHERE id = (r->>'id')::uuid;

  -- Swapped twice, the second time for a cheaper one (20,000 handed back).
  s := pg_temp.swap(o3, 2);
  s2 := pg_temp.swap(s, 3);
  SELECT * INTO row FROM public.orders WHERE id = s2;
  ASSERT row.order_id = 'RPL-3-2' AND row.price = -20000 AND row.original_order_id = o3, 'second swap: ' || to_jsonb(row);
  r := pg_temp.refund(s2);
  ASSERT (r->'after_sale'->>'credit')::int = 10000, '25,000 + 5,000 - 20,000 is left: ' || r;

  -- A free swap (0 collected) gives back only what was paid.
  s := pg_temp.swap(o4, 2, 1, 5000);
  r := pg_temp.refund(s);
  ASSERT (r->'after_sale'->>'credit')::int = 25000, 'nothing but the first price: ' || r;

  -- One piece swapped for two, one of them refunded: part of the sale.
  s := pg_temp.swap(o5, 3, 2);
  r := pg_temp.refund(s);
  ASSERT (r->'after_sale'->>'credit')::int = 10000, 'half of the 20,000: ' || r;
  UPDATE public.orders SET status = 'refund_delivered' WHERE id = (r->>'id')::uuid;
  PERFORM public.refresh_original_refund_state(o5);
  ASSERT (SELECT refund_status = 'partial' FROM public.orders WHERE id = o5), 'one of two';

  -- A split swap, and one made before the lines were kept: no safe amount.
  INSERT INTO public.order_split_log (tenant_id, original_order_id) VALUES ('10000000-0000-4000-8000-000000000001', s);
  PERFORM pg_temp.refused(format('SELECT pg_temp.refund(%L)', s), 'undo the split of this replacement first');
  s := pg_temp.swap(o6, 2);
  DELETE FROM public.after_sale_items WHERE order_id = s;
  PERFORM pg_temp.refused(format('SELECT pg_temp.refund(%L)', s), 'no record of what was paid');
  -- A refund is still never a source.
  PERFORM pg_temp.refused(format('SELECT pg_temp.refund(%L)', r->>'id'), 'only a delivered order');
END $$;

-- A free gift as the last line: three shares of 11,667 round up to more than
-- the 35,000 paid, and the gift must stay at 0 for the refund to be made.
DO $$
DECLARE r jsonb;
BEGIN
  INSERT INTO public.orders (id, order_id, sequence_number, status, items, price) VALUES
    ('a0000000-0000-4000-8000-000000000099', 'S-99', 99, 'completed',
     '[{"product_id":"c0000000-0000-4000-8000-000000000001","name":"a","quantity":1,"price":15000},
       {"product_id":"c0000000-0000-4000-8000-000000000002","name":"b","quantity":1,"price":15000},
       {"product_id":"c0000000-0000-4000-8000-000000000003","name":"c","quantity":1,"price":15000},
       {"product_id":"c0000000-0000-4000-8000-000000000003","name":"gift","quantity":1,"price":0}]', 35000);
  r := public.create_after_sale_order('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000099', 'refund',
         '[{"original_line":0,"qty":1},{"original_line":1,"qty":1},{"original_line":2,"qty":1},{"original_line":3,"qty":1}]');
  ASSERT (r->'after_sale'->>'credit')::int = 35000, 'all that was paid comes back: ' || r;
  ASSERT (SELECT array_agg(amount ORDER BY original_line_index) = '{11667,11667,11666,0}' FROM public.after_sale_items WHERE order_id = (r->>'id')::uuid), 'the gift is worth 0';
END $$;
