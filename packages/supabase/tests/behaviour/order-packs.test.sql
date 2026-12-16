-- =============================================================================
-- save_order_pack / order_packs: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after 20261216013351_order_packs.sql)
--   * The service role (what the admin app calls as) can save a pack, and a
--     second save replaces the first (packed after "cannot").
--   * A row never sits under another shop's order (order_pack_wrong_shop).
--   * A member with orders.edit saves one; who packed it comes from the
--     session, never from the browser.
--   * A member without orders.edit cannot.
--   * anon cannot run it.
--
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or an error.
-- =============================================================================

BEGIN;

SET LOCAL ROLE service_role;

SELECT public.save_order_pack('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'cannot', NULL, 'out_of_stock', '  ', 3);
DO $$
DECLARE r public.order_packs;
BEGIN
    SELECT * INTO r FROM public.order_packs WHERE order_id = '00000000-0000-0000-0000-0000000000a1';
    IF r.state IS DISTINCT FROM 'cannot' OR r.reason IS DISTINCT FROM 'out_of_stock' OR r.note IS NOT NULL OR r.wrong_scans <> 3 OR r.packed_by IS NOT NULL THEN
        RAISE EXCEPTION 'service role save: got %', row_to_json(r);
    END IF;
END $$;

SELECT public.save_order_pack('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'packed', 'photo', NULL, NULL, 250);
DO $$
DECLARE r public.order_packs;
BEGIN
    SELECT * INTO r FROM public.order_packs WHERE order_id = '00000000-0000-0000-0000-0000000000a1';
    IF r.state IS DISTINCT FROM 'packed' OR r.verified IS DISTINCT FROM 'photo' OR r.reason IS NOT NULL OR r.wrong_scans <> 99 THEN
        RAISE EXCEPTION 'second save should replace the first: got %', row_to_json(r);
    END IF;
END $$;

DO $$
DECLARE saved boolean := false;
BEGIN
    BEGIN
        PERFORM public.save_order_pack('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000a', 'packed', 'barcode');
        saved := true;
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'order_pack_wrong_shop' THEN RAISE; END IF;
    END;
    IF saved THEN RAISE EXCEPTION 'a pack under another shop''s order was saved'; END IF;
END $$;

RESET ROLE;

-- A member with orders.edit in shop A.
SELECT set_config('test.uid', '00000000-0000-0000-0000-0000000000f1', true),
       set_config('test.tenant', '00000000-0000-0000-0000-00000000000a', true),
       set_config('test.perms', 'orders.view,orders.edit', true);
SET LOCAL ROLE authenticated;
SELECT public.save_order_pack('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'packed', 'barcode');
RESET ROLE;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.order_packs WHERE order_id = '00000000-0000-0000-0000-0000000000a2' AND packed_by = '00000000-0000-0000-0000-0000000000f1') THEN
        RAISE EXCEPTION 'member pack missing or not stamped with the member';
    END IF;
END $$;

-- Without orders.edit: refused by the row policy.
SELECT set_config('test.perms', 'orders.view', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
    PERFORM public.save_order_pack('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'cannot', NULL, 'damaged');
    IF EXISTS (SELECT 1 FROM public.order_packs WHERE order_id = '00000000-0000-0000-0000-0000000000a2' AND state = 'cannot') THEN
        RAISE EXCEPTION 'a member without orders.edit changed a pack';
    END IF;
EXCEPTION WHEN insufficient_privilege THEN
    NULL;
END $$;
RESET ROLE;

SET LOCAL ROLE anon;
DO $$
BEGIN
    PERFORM public.save_order_pack('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'cannot', NULL, 'damaged');
    RAISE EXCEPTION 'anon ran save_order_pack';
EXCEPTION WHEN insufficient_privilege THEN
    NULL;
END $$;
RESET ROLE;

SELECT 'ALL ASSERTIONS PASSED';
ROLLBACK;
