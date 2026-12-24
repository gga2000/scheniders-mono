-- Behaviour test for orders_guard_client_columns (security audit, 24 Dec 2026,
-- S-4 and C-03): a browser cannot turn a sale into a return, move an order to
-- another shop or send a staff take out, each a way around the delivery fee.
-- The server still can, and ordinary edits pass.
\set ON_ERROR_STOP 1

CREATE TRIGGER trg_orders_guard_client_columns BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.orders_guard_client_columns();
INSERT INTO public.orders (id, tenant_id, status, price, take_kind) VALUES
  (1, '10000000-0000-4000-8000-00000000000a', 'confirmed', 25000, NULL),
  (2, '10000000-0000-4000-8000-00000000000a', 'completed', 0, 'other');

CREATE FUNCTION pg_temp.expect(p_role text, p_sql text, p_state text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    got text;
BEGIN
    BEGIN
        EXECUTE format('SET LOCAL ROLE %I', p_role);
        EXECUTE p_sql;
        -- Undo the change: each case starts from the same rows.
        RAISE EXCEPTION USING ERRCODE = 'P0099';
    EXCEPTION WHEN OTHERS THEN
        got := SQLSTATE;
    END;
    IF got IS DISTINCT FROM p_state THEN
        RAISE EXCEPTION 'FAIL % as %: %, expected %', p_sql, p_role, got, p_state;
    END IF;
END $$;

SELECT pg_temp.expect('authenticated', s, '42501') FROM unnest(ARRAY[
  'UPDATE public.orders SET is_return = true WHERE id = 1',
  'UPDATE public.orders SET original_order_id = gen_random_uuid() WHERE id = 1',
  'UPDATE public.orders SET tenant_id = gen_random_uuid() WHERE id = 1',
  'UPDATE public.orders SET is_test = true WHERE id = 1',
  'UPDATE public.orders SET status = ''confirmed'' WHERE id = 2',
  'UPDATE public.orders SET status = ''delivered'' WHERE id = 2'
]) s;
SELECT pg_temp.expect('authenticated', s, 'P0099') FROM unnest(ARRAY[
  'UPDATE public.orders SET status = ''delivered'', price = 20000 WHERE id = 1',
  'UPDATE public.orders SET status = ''cancelled'' WHERE id = 2',
  'UPDATE public.orders SET is_return = false, tenant_id = tenant_id WHERE id = 1'
]) s;
SELECT pg_temp.expect('service_role', 'UPDATE public.orders SET is_return = true, original_order_id = gen_random_uuid() WHERE id = 1', 'P0099');
