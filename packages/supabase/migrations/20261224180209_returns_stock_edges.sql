-- Returns desk: stock stays right at the edges (order path audit round 1).
--
-- C2. A refund order scanned at the desk was rejected: its piece never reached
--     the shelf and the refund was forgotten. Orders with after-sale lines are
--     refused here; their pieces come in through receive_after_sale_item. A
--     replacement still on its way may come back whole, like any parcel.
-- C3. Damaged and open-box pieces were taken off with GREATEST(0, ...), which
--     wiped a shortage (stock can be below 0) and broke the ledger's sum.
-- C4. A line sold as open box counts against the open-box pile, not new stock.
-- C8. A product deleted since the sale has no stock to move: its line is
--     skipped instead of blocking the whole return.
-- C9. An order sent again after a take-in can be taken in again.
-- F8. reason_id follows the reason the desk saved; an old one stayed before.

CREATE OR REPLACE FUNCTION public.process_return(_order_id uuid, _tenant_id uuid, _reason_label text, _changed_by_name text, _changed_by_avatar text, _destinations jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_prev_status text;
    v_order_tenant uuid;
    d    jsonb;
    pid  uuid;
    vid  uuid;
    qty  integer;
    dest text;
    is_ob boolean;
    d_stock integer;
    d_open_box integer;
    owner_tenant uuid;
    v_order public.orders%ROWTYPE;
    v_key text;
    v_ordered integer;
    v_routed jsonb := '{}'::jsonb;
BEGIN

    -- >>> SEC-4 GUARD
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    -- <<< SEC-4 GUARD
    SELECT * INTO v_order
      FROM public.orders WHERE id = _order_id AND tenant_id = _tenant_id
       FOR UPDATE;
    v_prev_status := v_order.status;
    v_order_tenant := v_order.tenant_id;

    IF v_prev_status IS NULL THEN
        RAISE EXCEPTION 'order % not found', _order_id;
    END IF;

    IF v_order_tenant IS DISTINCT FROM _tenant_id THEN
        RAISE EXCEPTION 'order not found in this store' USING ERRCODE = 'P0002';
    END IF;

    IF (v_order.is_return OR (v_order.is_replacement AND v_prev_status IN ('delivered', 'completed')))
       AND EXISTS (SELECT 1 FROM public.after_sale_items a WHERE a.order_id = _order_id) THEN
        RAISE EXCEPTION 'process_return: after-sale order %, take its pieces in on their after-sale lines', _order_id
            USING ERRCODE = 'P0001';
    END IF;

    -- Already processed? The order row is locked above, so a concurrent second call
    -- waits here and then sees the first call's ledger rows. Judged by the ledger, not
    -- by status: an order can be 'rejected' for other reasons, and undo_return leaves
    -- the original return:% rows in place and adds undo_return:% rows after them.
    -- Goods that left the shop again after the take-in can come back again.
    IF coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'return:%'),
           '-infinity'::timestamptz
       ) > coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id
               AND (reason LIKE 'undo_return:%' OR reason = 'trigger:FULFILLED:apply')),
           '-infinity'::timestamptz
       ) THEN
        RAISE EXCEPTION 'process_return: order % already processed', _order_id
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.orders
       SET status = 'rejected',
           rejection_reason = _reason_label,
           reason_id = (
               SELECT r.id FROM public.order_reasons r
                WHERE r.kind NOT IN ('refund', 'replacement')
                  AND (r.tenant_id = _tenant_id OR r.tenant_id IS NULL)
                  AND nullif(btrim(_reason_label), '') IN (r.label_ar, r.label_en)
                ORDER BY r.tenant_id NULLS LAST, r.is_active DESC, r.sort_order
                LIMIT 1),
           last_status_changed_by_name = _changed_by_name,
           last_status_changed_by_avatar = _changed_by_avatar,
           updated_at = now()
     WHERE id = _order_id;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, v_prev_status, 'rejected', now(), _reason_label, _changed_by_name, _tenant_id);

    IF _destinations IS NOT NULL AND jsonb_typeof(_destinations) = 'array' THEN
        FOR d IN SELECT value FROM jsonb_array_elements(_destinations)
        LOOP
            qty  := COALESCE(round((d->>'quantity')::numeric)::integer, 0);
            dest := d->>'dest';
            IF qty <= 0 THEN CONTINUE; END IF;

            vid := NULL; pid := NULL;
            IF nullif(d->>'variant_id','') IS NOT NULL
               AND (d->>'variant_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
                vid := (d->>'variant_id')::uuid;
            ELSIF nullif(d->>'product_id','') IS NOT NULL
                  AND (d->>'product_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
                pid := (d->>'product_id')::uuid;
            ELSE
                CONTINUE;
            END IF;

            -- F-001: the goods being routed must be this tenant's. Raising
            -- rolls back the whole return, status change included. A product
            -- deleted since the sale has no stock left to move.
            owner_tenant := NULL;
            IF vid IS NOT NULL THEN
                SELECT tenant_id INTO owner_tenant FROM public.product_variants WHERE id = vid;
            ELSE
                SELECT tenant_id INTO owner_tenant FROM public.products WHERE id = pid;
            END IF;
            IF NOT FOUND THEN CONTINUE; END IF;
            IF owner_tenant IS DISTINCT FROM _tenant_id THEN
                RAISE EXCEPTION 'process_return: % % does not belong to tenant %',
                    CASE WHEN vid IS NOT NULL THEN 'variant' ELSE 'product' END,
                    coalesce(vid, pid), _tenant_id
                    USING ERRCODE = '42501';
            END IF;

            -- No more pieces than the order holds of it, all lines together.
            -- A line with a variant counts for the variant, as in inv_apply.
            v_key := coalesce(vid, pid)::text;
            SELECT coalesce(sum(round((it->>'quantity')::numeric)), 0)::integer INTO v_ordered
              FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_order.items) = 'array' THEN v_order.items ELSE '[]'::jsonb END) it
             WHERE lower(coalesce(nullif(it->>'variant_id', ''), it->>'product_id')) = v_key;
            v_routed := jsonb_set(v_routed, ARRAY[v_key], to_jsonb(coalesce((v_routed->>v_key)::integer, 0) + qty));
            IF (v_routed->>v_key)::integer > v_ordered THEN
                RAISE EXCEPTION 'process_return: more pieces came back than order % holds', _order_id
                    USING ERRCODE = '22023';
            END IF;

            -- The status change above already put the piece back where it was
            -- sold from: new stock, or the open-box pile for an open-box line.
            is_ob := coalesce((d->>'is_open_box')::boolean, false);
            d_stock := 0;
            d_open_box := 0;
            IF dest = 'write_off' THEN
                IF is_ob THEN d_open_box := -qty; ELSE d_stock := -qty; END IF;
            ELSIF dest = 'open_box' AND NOT is_ob THEN
                d_stock := -qty;
                d_open_box := qty;
            END IF;

            IF d_stock <> 0 OR d_open_box <> 0 THEN
                IF vid IS NOT NULL THEN
                    UPDATE public.product_variants
                       SET stock_quantity    = coalesce(stock_quantity, 0) + d_stock,
                           open_box_quantity = coalesce(open_box_quantity, 0) + d_open_box
                     WHERE id = vid AND tenant_id = _tenant_id;
                ELSE
                    UPDATE public.products
                       SET stock_quantity    = coalesce(stock_quantity, 0) + d_stock,
                           open_box_quantity = coalesce(open_box_quantity, 0) + d_open_box
                     WHERE id = pid AND tenant_id = _tenant_id;
                END IF;
            END IF;
            INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
            VALUES (_tenant_id, pid, vid, _order_id, 0, d_stock, d_open_box,
                    'return:' || CASE WHEN dest IN ('write_off', 'open_box') THEN dest ELSE 'restock' END);
        END LOOP;
    END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.process_return(uuid, uuid, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_return(uuid, uuid, text, text, text, jsonb) TO authenticated, service_role;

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
    v_sold_at timestamptz;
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

            IF r.delta_stock <> 0 OR r.delta_open_box <> 0 THEN
                IF r.variant_id IS NOT NULL THEN
                    UPDATE public.product_variants
                       SET stock_quantity    = coalesce(stock_quantity, 0) - r.delta_stock,
                           open_box_quantity = coalesce(open_box_quantity, 0) - r.delta_open_box
                     WHERE id = r.variant_id AND tenant_id = _tenant_id;
                ELSIF r.product_id IS NOT NULL THEN
                    UPDATE public.products
                       SET stock_quantity    = coalesce(stock_quantity, 0) - r.delta_stock,
                           open_box_quantity = coalesce(open_box_quantity, 0) - r.delta_open_box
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
               reason_id = CASE WHEN v_prev_reason IS NULL OR v_prev_reason = rejection_reason THEN reason_id END,
               updated_at = now()
         WHERE id = _order_id;
    ELSE
        -- Leaving delivered cleared the sale day (orders_stamp_delivered_at);
        -- the return was a mistake, so the sale goes back to its own day: the
        -- last move into delivered/completed before the desk took it in.
        IF v_back_to IN ('delivered', 'completed') THEN
            SELECT max(h.changed_at) INTO v_sold_at
              FROM public.order_status_history h
             WHERE h.order_id = _order_id
               AND h.tenant_id = _tenant_id
               AND h.changed_at < v_desk_at
               AND h.to_status IN ('delivered', 'completed')
               AND coalesce(h.from_status, '') NOT IN ('delivered', 'completed');
        END IF;
        UPDATE public.orders
           SET status = v_back_to,
               delivered_at = coalesce(v_sold_at, delivered_at),
               rejection_reason = NULL,
               reason_id = NULL,
               updated_at = now()
         WHERE id = _order_id;
    END IF;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, 'rejected', v_back_to, now(), 'undo_return', NULL, _tenant_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.undo_return(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.undo_return(uuid, uuid) TO authenticated, service_role;

-- C6. Trashed and practice orders hold nothing (the trigger already knows).
CREATE OR REPLACE FUNCTION public.recompute_inventory(p_tenant_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF coalesce(auth.role(), '') IN ('authenticated', 'anon')
       AND (p_tenant_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'products.manage')) THEN
        RAISE EXCEPTION 'not allowed to manage this tenant''s inventory' USING ERRCODE = '42501';
    END IF;

    IF p_tenant_id IS NULL THEN
        UPDATE public.products         SET reserved_quantity = 0;
        UPDATE public.product_variants SET reserved_quantity = 0;
    ELSE
        UPDATE public.products         SET reserved_quantity = 0 WHERE tenant_id = p_tenant_id;
        UPDATE public.product_variants SET reserved_quantity = 0 WHERE tenant_id = p_tenant_id;
    END IF;

    UPDATE public.products p SET reserved_quantity = sub.qty
      FROM (
        SELECT pid, SUM(qty) AS qty FROM (
            SELECT (e->>'product_id')::uuid AS pid,
                   round((e->>'quantity')::numeric)::integer AS qty
              FROM public.orders o CROSS JOIN LATERAL jsonb_array_elements(o.items) e
             WHERE o.status = 'confirmed'
               AND NOT COALESCE(o.is_return, false)
               AND o.deleted_at IS NULL
               AND NOT COALESCE(o.guide_practice, false)
               AND (p_tenant_id IS NULL OR o.tenant_id = p_tenant_id)
               AND nullif(e->>'variant_id','') IS NULL
               AND COALESCE((e->>'is_open_box')::boolean, false) = false
               AND nullif(e->>'product_id','') IS NOT NULL
               AND (e->>'product_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
            UNION ALL
            SELECT h.product_id, h.quantity
              FROM public.till_holds h
             WHERE h.ended_at IS NULL AND h.variant_id IS NULL
               AND (p_tenant_id IS NULL OR h.tenant_id = p_tenant_id)
        ) x GROUP BY pid
      ) sub
     WHERE p.id = sub.pid AND (p_tenant_id IS NULL OR p.tenant_id = p_tenant_id);

    UPDATE public.product_variants pv SET reserved_quantity = sub.qty
      FROM (
        SELECT vid, SUM(qty) AS qty FROM (
            SELECT (e->>'variant_id')::uuid AS vid,
                   round((e->>'quantity')::numeric)::integer AS qty
              FROM public.orders o CROSS JOIN LATERAL jsonb_array_elements(o.items) e
             WHERE o.status = 'confirmed'
               AND NOT COALESCE(o.is_return, false)
               AND o.deleted_at IS NULL
               AND NOT COALESCE(o.guide_practice, false)
               AND (p_tenant_id IS NULL OR o.tenant_id = p_tenant_id)
               AND COALESCE((e->>'is_open_box')::boolean, false) = false
               AND nullif(e->>'variant_id','') IS NOT NULL
               AND (e->>'variant_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
            UNION ALL
            SELECT h.variant_id, h.quantity
              FROM public.till_holds h
             WHERE h.ended_at IS NULL AND h.variant_id IS NOT NULL
               AND (p_tenant_id IS NULL OR h.tenant_id = p_tenant_id)
        ) x GROUP BY vid
      ) sub
     WHERE pv.id = sub.vid AND (p_tenant_id IS NULL OR pv.tenant_id = p_tenant_id);

    INSERT INTO public.inventory_ledger(tenant_id, product_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
    VALUES (p_tenant_id, NULL, NULL, 0, 0, 0, 'recompute:reserved');
END;
$function$;
REVOKE ALL ON FUNCTION public.recompute_inventory(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recompute_inventory(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_counted_open_box(
    p_product_id uuid,
    p_counted integer,
    p_variant_id uuid DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_tenant uuid;
    v_before integer;
    v_held   integer;
    v_after  integer;
BEGIN
    IF p_counted IS NULL OR p_counted < 0 THEN
        RAISE EXCEPTION 'counted stock must be zero or more' USING ERRCODE = '22023';
    END IF;

    SELECT tenant_id INTO v_tenant FROM public.products WHERE id = p_product_id;
    IF v_tenant IS NULL OR NOT public.has_tenant_permission(v_tenant, 'products.edit') THEN
        RAISE EXCEPTION 'not allowed to change this product''s stock' USING ERRCODE = '42501';
    END IF;

    -- Lock the row first so no confirmation moves the pile between the
    -- held-units read and the write.
    IF p_variant_id IS NULL THEN
        SELECT COALESCE(open_box_quantity, 0) INTO v_before
          FROM public.products WHERE id = p_product_id FOR UPDATE;
    ELSE
        SELECT COALESCE(open_box_quantity, 0) INTO v_before
          FROM public.product_variants
         WHERE id = p_variant_id AND product_id = p_product_id AND tenant_id = v_tenant
           FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'variant not found on this product' USING ERRCODE = 'P0002';
        END IF;
    END IF;

    SELECT COALESCE(sum(GREATEST(COALESCE(round((e->>'quantity')::numeric)::integer, 0), 0)), 0)
      INTO v_held
      FROM public.orders o
     CROSS JOIN LATERAL jsonb_array_elements(o.items) e
     WHERE o.tenant_id = v_tenant
       AND o.status = 'confirmed'
       AND NOT COALESCE(o.is_return, false)
       AND o.deleted_at IS NULL
       AND NOT COALESCE(o.guide_practice, false)
       AND jsonb_typeof(o.items) = 'array'
       AND jsonb_typeof(e) = 'object'
       AND COALESCE((e->>'is_open_box')::boolean, false)
       AND CASE
               WHEN p_variant_id IS NOT NULL THEN e->>'variant_id' = p_variant_id::text
               ELSE NULLIF(e->>'variant_id', '') IS NULL AND e->>'product_id' = p_product_id::text
           END;

    v_after := p_counted - v_held;
    IF v_after = v_before THEN RETURN v_after; END IF;

    IF p_variant_id IS NULL THEN
        UPDATE public.products SET open_box_quantity = v_after WHERE id = p_product_id;
    ELSE
        UPDATE public.product_variants SET open_box_quantity = v_after WHERE id = p_variant_id;
    END IF;

    INSERT INTO public.inventory_history (product_id, tenant_id, change_type, quantity_change, quantity_before, quantity_after, notes, changed_by)
    VALUES (p_product_id, v_tenant, 'open_box_count', v_after - v_before, v_before, v_after, p_notes, auth.uid()::text);

    INSERT INTO public.inventory_ledger (tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
    VALUES (v_tenant, p_product_id, p_variant_id, NULL, 0, 0, v_after - v_before, 'manual:open_box_count');

    RETURN v_after;
END;
$function$;
REVOKE ALL ON FUNCTION public.set_counted_open_box(uuid, integer, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_counted_open_box(uuid, integer, uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_stock_today(p_tenant_id uuid)
RETURNS TABLE (
    product_id          uuid,
    variant_id          uuid,
    name                text,
    short_name          text,
    variant_name        text,
    sku                 text,
    image_url           text,
    is_filler           boolean,
    low_stock_threshold integer,
    on_hand             integer,
    reserved            integer,
    ob_left             integer,
    ob_reserved         integer,
    today_new           integer,
    today_ob            integer,
    waiting_new         integer,
    waiting_ob          integer
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_today_start timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'not a member of this tenant' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    WITH lines AS (
        SELECT o.status,
               o.created_at >= v_today_start AS is_today,
               COALESCE(o.deleted_at IS NULL AND NOT COALESCE(o.is_archived, false)
                        AND NOT COALESCE(o.is_test, false), false) AS is_live,
               CASE WHEN (e->>'variant_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                    THEN (e->>'variant_id')::uuid END AS vid,
               CASE WHEN (e->>'product_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                    THEN (e->>'product_id')::uuid END AS pid,
               COALESCE((e->>'is_open_box')::boolean, false) AS is_ob,
               GREATEST(COALESCE(round((e->>'quantity')::numeric)::integer, 0), 0) AS qty
          FROM public.orders o
         CROSS JOIN LATERAL jsonb_array_elements(o.items) e
         WHERE o.tenant_id = p_tenant_id
           AND NOT COALESCE(o.is_return, false)
           AND o.deleted_at IS NULL
           AND NOT COALESCE(o.guide_practice, false)
           AND jsonb_typeof(o.items) = 'array'
           AND jsonb_typeof(e) = 'object'
           AND (   o.status IN ('confirmed', 'new', 'contacted')
                OR o.created_at >= v_today_start)
    ), per_unit AS (
        -- A line counts against its variant when it names one, else its
        -- product: the same target inv_apply moves.
        SELECT l.pid,
               l.vid,
               sum(l.qty) FILTER (WHERE l.is_ob AND l.status = 'confirmed') AS ob_reserved,
               sum(l.qty) FILTER (WHERE NOT l.is_ob AND l.is_today AND l.is_live
                                    AND l.status NOT IN ('cancelled', 'rejected', 'pending_checkout')) AS today_new,
               sum(l.qty) FILTER (WHERE l.is_ob AND l.is_today AND l.is_live
                                    AND l.status NOT IN ('cancelled', 'rejected', 'pending_checkout')) AS today_ob,
               sum(l.qty) FILTER (WHERE NOT l.is_ob AND l.is_live AND l.status IN ('new', 'contacted')) AS waiting_new,
               sum(l.qty) FILTER (WHERE l.is_ob AND l.is_live AND l.status IN ('new', 'contacted')) AS waiting_ob
          FROM lines l
         WHERE l.qty > 0 AND (l.pid IS NOT NULL OR l.vid IS NOT NULL)
         GROUP BY l.pid, l.vid
    ), units AS (
        SELECT p.id AS product_id,
               NULL::uuid AS variant_id,
               p.name,
               NULLIF(btrim(p.short_name), '') AS short_name,
               NULL::text AS variant_name,
               p.sku,
               p.image_url,
               p.is_filler,
               p.low_stock_threshold,
               p.stock_quantity,
               p.reserved_quantity,
               p.open_box_quantity,
               p.display_order
          FROM public.products p
         WHERE p.tenant_id = p_tenant_id
           AND NOT COALESCE(p.is_archived, false)
           AND NOT p.is_supply
        UNION ALL
        SELECT p.id,
               v.id,
               p.name,
               NULLIF(btrim(p.short_name), ''),
               v.name,
               COALESCE(v.sku, p.sku),
               COALESCE(v.image_url, p.image_url),
               p.is_filler,
               COALESCE(v.low_stock_threshold, p.low_stock_threshold),
               v.stock_quantity,
               v.reserved_quantity,
               v.open_box_quantity,
               p.display_order
          FROM public.product_variants v
          JOIN public.products p ON p.id = v.product_id AND p.tenant_id = p_tenant_id
         WHERE v.tenant_id = p_tenant_id
           AND COALESCE(v.is_enabled, true)
           AND NOT COALESCE(p.is_archived, false)
           AND NOT p.is_supply
    )
    SELECT u.product_id,
           u.variant_id,
           u.name,
           u.short_name,
           u.variant_name,
           u.sku,
           u.image_url,
           u.is_filler,
           COALESCE(u.low_stock_threshold, 5),
           COALESCE(u.stock_quantity, 0),
           COALESCE(u.reserved_quantity, 0),
           COALESCE(u.open_box_quantity, 0),
           COALESCE(pu.ob_reserved, 0)::integer,
           COALESCE(pu.today_new, 0)::integer,
           COALESCE(pu.today_ob, 0)::integer,
           COALESCE(pu.waiting_new, 0)::integer,
           COALESCE(pu.waiting_ob, 0)::integer
      FROM units u
      LEFT JOIN per_unit pu
        ON (u.variant_id IS NOT NULL AND pu.vid = u.variant_id)
        OR (u.variant_id IS NULL AND pu.vid IS NULL AND pu.pid = u.product_id)
     ORDER BY u.display_order, u.name, u.variant_name NULLS FIRST;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_stock_today(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_stock_today(uuid) TO authenticated, service_role;
