-- Returns desk round 1 (17 Dec): undo puts the order back where it was.
--
-- undo_return always set the order to 'confirmed', so undoing a parcel the
-- desk took in from «قيد التوصيل» (or a delivered one the customer sent back)
-- dropped it into the wrong list, and the courier sync stopped following it.
-- process_return writes a history row (from the old status to 'rejected')
-- every time it runs, so the newest such row says where the order was:
--   * a status other than 'rejected': the order goes back to it, reason cleared;
--   * 'rejected' (refused before the desk took it in): it stays rejected and
--     gets back the reason it had before the desk's;
--   * no row (older data): 'confirmed', as before.
-- The stock part, the shop check, the row lock and the grants are unchanged;
-- a return with no stock rows now writes its history row too, and an order
-- that stays rejected cannot be undone twice (judged by the ledger).

CREATE OR REPLACE FUNCTION public.undo_return(_order_id uuid, _tenant_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_prev_status text;
    v_order_tenant uuid;
    v_cutoff timestamptz;
    v_back_to text;
    v_desk_at timestamptz;
    v_prev_reason text;
    r RECORD;
BEGIN
    -- >>> SEC-4 GUARD
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    -- <<< SEC-4 GUARD

    SELECT status, tenant_id INTO v_prev_status, v_order_tenant
      FROM public.orders WHERE id = _order_id AND tenant_id = _tenant_id
       FOR UPDATE;

    IF v_prev_status IS NULL THEN
        RAISE EXCEPTION 'order % not found', _order_id;
    END IF;

    IF v_order_tenant IS DISTINCT FROM _tenant_id THEN
        RAISE EXCEPTION 'order not found in this store' USING ERRCODE = 'P0002';
    END IF;

    IF v_prev_status <> 'rejected' THEN
        RAISE EXCEPTION 'undo_return: order % is not in rejected state (status=%)', _order_id, v_prev_status;
    END IF;

    -- Where the order was before the return: the newest move into 'rejected'.
    SELECT h.from_status, h.changed_at INTO v_back_to, v_desk_at
      FROM public.order_status_history h
     WHERE h.order_id = _order_id
       AND h.tenant_id = _tenant_id
       AND h.to_status = 'rejected'
       AND h.notes IS DISTINCT FROM 'undo_return'
     ORDER BY h.changed_at DESC
     LIMIT 1;
    v_back_to := coalesce(nullif(btrim(v_back_to), ''), 'confirmed');

    IF v_back_to = 'rejected' THEN
        SELECT h.notes INTO v_prev_reason
          FROM public.order_status_history h
         WHERE h.order_id = _order_id
           AND h.tenant_id = _tenant_id
           AND h.to_status = 'rejected'
           AND h.changed_at < v_desk_at
           AND nullif(btrim(h.notes), '') IS NOT NULL
           AND h.notes <> 'undo_return'
         ORDER BY h.changed_at DESC
         LIMIT 1;
    END IF;

    SELECT MAX(created_at) INTO v_cutoff
      FROM public.inventory_ledger
     WHERE order_id = _order_id
       AND tenant_id = _tenant_id
       AND reason LIKE 'return:%';

    -- An order that stays rejected passes the status check again, so a second
    -- undo must not give the same stock back twice: judged by the ledger, as
    -- process_return judges «already processed».
    IF v_cutoff IS NOT NULL AND coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'undo_return:%'),
           '-infinity'::timestamptz
       ) >= v_cutoff THEN
        RAISE EXCEPTION 'undo_return: order % has no return to undo', _order_id
            USING ERRCODE = 'P0001';
    END IF;

    IF v_cutoff IS NOT NULL THEN
        FOR r IN
            SELECT product_id, variant_id, delta_stock, delta_open_box, reason
              FROM public.inventory_ledger
             WHERE order_id = _order_id
               AND tenant_id = _tenant_id
               AND reason LIKE 'return:%'
               AND created_at >= v_cutoff - INTERVAL '1 second'
        LOOP
            -- F-001: a ledger row written before this fix may name another
            -- tenant's product; never move it, and record nothing for it.
            IF r.variant_id IS NOT NULL THEN
                PERFORM 1 FROM public.product_variants WHERE id = r.variant_id AND tenant_id = _tenant_id;
                IF NOT FOUND THEN CONTINUE; END IF;
            ELSIF r.product_id IS NOT NULL THEN
                PERFORM 1 FROM public.products WHERE id = r.product_id AND tenant_id = _tenant_id;
                IF NOT FOUND THEN CONTINUE; END IF;
            END IF;

            IF r.reason = 'return:write_off' THEN
                IF r.variant_id IS NOT NULL THEN
                    UPDATE public.product_variants SET stock_quantity = stock_quantity + (-r.delta_stock)
                     WHERE id = r.variant_id AND tenant_id = _tenant_id;
                ELSIF r.product_id IS NOT NULL THEN
                    UPDATE public.products         SET stock_quantity = stock_quantity + (-r.delta_stock)
                     WHERE id = r.product_id AND tenant_id = _tenant_id;
                END IF;
            ELSIF r.reason = 'return:open_box' THEN
                IF r.variant_id IS NOT NULL THEN
                    UPDATE public.product_variants
                       SET stock_quantity    = stock_quantity + (-r.delta_stock),
                           open_box_quantity = GREATEST(0, open_box_quantity - r.delta_open_box)
                     WHERE id = r.variant_id AND tenant_id = _tenant_id;
                ELSIF r.product_id IS NOT NULL THEN
                    UPDATE public.products
                       SET stock_quantity    = stock_quantity + (-r.delta_stock),
                           open_box_quantity = GREATEST(0, open_box_quantity - r.delta_open_box)
                     WHERE id = r.product_id AND tenant_id = _tenant_id;
                END IF;
            END IF;

            INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
            VALUES (_tenant_id, r.product_id, r.variant_id, _order_id, 0, -r.delta_stock, -r.delta_open_box, 'undo_return:' || r.reason);
        END LOOP;
    END IF;

    IF v_back_to = 'rejected' THEN
        UPDATE public.orders
           SET rejection_reason = coalesce(v_prev_reason, rejection_reason),
               updated_at = now()
         WHERE id = _order_id;
    ELSE
        UPDATE public.orders
           SET status = v_back_to,
               rejection_reason = NULL,
               updated_at = now()
         WHERE id = _order_id;
    END IF;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, 'rejected', v_back_to, now(), 'undo_return', NULL, _tenant_id);
END;
$function$;
