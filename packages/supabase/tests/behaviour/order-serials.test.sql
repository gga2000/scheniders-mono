-- =============================================================================
-- order_serials / save_order_serials / search by serial: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after the order_serials migration)
--   * A member with orders.edit saves a line's numbers; who wrote each one
--     comes from the session and stays when the list is saved again.
--   * Saving a shorter list takes the missing numbers off, that line only.
--   * One number is on an order once, however it is typed.
--   * A row never sits under another shop's order.
--   * A member of the shop without orders.edit reads but cannot write; a
--     member of another shop sees nothing; anon cannot run it.
--   * Order search finds the order by the whole number (first) and by its
--     first characters, never another shop's order.
--
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or an error.
-- =============================================================================

BEGIN;

CREATE FUNCTION pg_temp.expect(got text, want text, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '%: got %, want %', what, got, want; END IF;
END $$;
CREATE FUNCTION pg_temp.serials(p_order uuid) RETURNS text LANGUAGE sql AS $$
    SELECT coalesce(string_agg(serial || ':' || right(added_by::text, 2), ' ' ORDER BY serial), '') FROM public.order_serials WHERE order_id = p_order
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO authenticated, anon, service_role;

SELECT set_config('test.uid', '00000000-0000-0000-0000-0000000000f1', true),
       set_config('test.tenant', '00000000-0000-0000-0000-00000000000a', true),
       set_config('test.perms', 'orders.edit', true);
SET LOCAL ROLE authenticated;

-- Two phones and a charger on order A1.
SELECT public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', NULL, ARRAY[' SN-7741-A ', 'sn 7741 b', '  ']);
SELECT public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c2', NULL, ARRAY['CH-1']);
SELECT pg_temp.expect(pg_temp.serials('00000000-0000-0000-0000-0000000000a1'), 'CH-1:f1 SN-7741-A:f1 sn 7741 b:f1', 'first save');

-- A second member swaps one phone: the other keeps who wrote it, the charger is untouched.
SELECT set_config('test.uid', '00000000-0000-0000-0000-0000000000f2', true);
SELECT public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', NULL, ARRAY['SN-7741-A', 'SN-9000-C']);
SELECT pg_temp.expect(pg_temp.serials('00000000-0000-0000-0000-0000000000a1'), 'CH-1:f1 SN-7741-A:f1 SN-9000-C:f2', 'swap one');

-- The same number again, typed another way, on another line of the order.
DO $$
BEGIN
    PERFORM public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c2', NULL, ARRAY['CH-1', 'sn7741a']);
    RAISE EXCEPTION 'a number was saved twice on one order';
EXCEPTION WHEN unique_violation THEN NULL;
END $$;

-- Only separators is no number.
DO $$
BEGIN
    PERFORM public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c2', NULL, ARRAY['---']);
    RAISE EXCEPTION 'an empty number was saved';
EXCEPTION WHEN check_violation THEN NULL;
END $$;

-- Another shop's order under this shop's id.
DO $$
DECLARE saved boolean := false;
BEGIN
    BEGIN
        PERFORM public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', NULL, ARRAY['X-1']);
        saved := true;
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'order_serial_wrong_shop' THEN RAISE; END IF;
    END;
    IF saved THEN RAISE EXCEPTION 'a number was saved under another shop''s order'; END IF;
END $$;

-- Another shop's id: not this member's shop.
DO $$
BEGIN
    PERFORM public.save_order_serials('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', NULL, ARRAY['X-1']);
    RAISE EXCEPTION 'a member wrote in another shop';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- The browser cannot say who wrote it.
DO $$
BEGIN
    INSERT INTO public.order_serials (tenant_id, order_id, product_id, serial, added_by)
    VALUES ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1', 'X-2', '00000000-0000-0000-0000-0000000000f1');
    RAISE EXCEPTION 'added_by was accepted from the caller';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- Sold again after it came back: the same number on a second order is fine.
SELECT public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1', NULL, ARRAY['350000000000017']);

-- Without orders.edit: reads, does not write, not even a removal.
SELECT set_config('test.perms', 'orders.view', true);
SELECT pg_temp.expect((SELECT count(*)::text FROM public.order_serials), '4', 'viewer reads');
DO $$
BEGIN
    PERFORM public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1', NULL, ARRAY[]::text[]);
    RAISE EXCEPTION 'a viewer changed a number';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- Search.
SELECT pg_temp.expect((SELECT string_agg(order_id, ',') FROM public.search_orders_v2('00000000-0000-0000-0000-00000000000a', 'sn 7741-a')), '4261200001', 'search whole number');
SELECT pg_temp.expect((SELECT string_agg(order_id, ',') FROM public.search_orders_v2('00000000-0000-0000-0000-00000000000a', '٣٥٠٠٠٠٠٠٠٠٠٠٠١٧')), '4261200002', 'search Arabic digits');
SELECT pg_temp.expect((SELECT string_agg(order_id, ',') FROM public.search_orders_v2('00000000-0000-0000-0000-00000000000a', '35000')), '4261200002', 'search first characters');
SELECT pg_temp.expect((SELECT string_agg(order_id, ',') FROM public.search_orders_v2('00000000-0000-0000-0000-00000000000a', '3500')), NULL, 'four characters are not a serial search');
SELECT pg_temp.expect((SELECT string_agg(order_id, ',') FROM public.search_orders_v2('00000000-0000-0000-0000-00000000000a', 'ahmed')), '4261200001', 'search by name still works');
SELECT pg_temp.expect((SELECT string_agg(order_id, ',' ORDER BY order_id) FROM public.search_orders_v2('00000000-0000-0000-0000-00000000000a', '42612')), '4261200001,4261200002', 'search by order number still works');

-- A member of the other shop sees none of it.
SELECT set_config('test.tenant', '00000000-0000-0000-0000-00000000000b', true);
SELECT pg_temp.expect((SELECT count(*)::text FROM public.order_serials), '0', 'other shop reads');
SELECT pg_temp.expect((SELECT count(*)::text FROM public.search_orders_v2('00000000-0000-0000-0000-00000000000a', 'sn7741a')), '0', 'other shop searches');
SELECT pg_temp.expect((SELECT count(*)::text FROM public.search_orders_v2('00000000-0000-0000-0000-00000000000b', 'sn7741a')), '0', 'search stays in the shop');
RESET ROLE;

-- The service role (the restore and MCP side) writes too.
SELECT set_config('test.uid', '', true);
SET LOCAL ROLE service_role;
SELECT public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1', NULL, ARRAY[]::text[]);
SELECT pg_temp.expect(pg_temp.serials('00000000-0000-0000-0000-0000000000a2'), '', 'empty list clears the line');
SELECT pg_temp.expect(public.serial_fold('sn-77 ٤١.a'), 'SN7741A', 'service role folds a number');
SELECT pg_temp.expect((SELECT string_agg(order_id, ',') FROM public.search_orders_v2('00000000-0000-0000-0000-00000000000a', 'sn7741a')), '4261200001', 'service role searches');
RESET ROLE;

SET LOCAL ROLE anon;
DO $$
BEGIN
    PERFORM public.save_order_serials('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', NULL, ARRAY['X']);
    RAISE EXCEPTION 'anon ran save_order_serials';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

SELECT 'ALL ASSERTIONS PASSED';
ROLLBACK;
