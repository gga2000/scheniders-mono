-- Money audit round 1, orders lane (OR-2, OR-9, OR-10).
--
-- 1. orders_stamp_delivered_at: the sale day is the day the order last entered
--    delivered/completed. Moving between those two never re-dates it, and an
--    order taken out of them loses the day, so a delivery done later is not
--    booked on the old one. A day the caller names on the way in is kept (an
--    import undo or Prime's own finish day); a stale one is not.
-- 2. orders_stamp_refund_paid_at: the server may name the day the refund was
--    really paid (Prime's finish day). A store login still cannot.
-- 3. orders_snapshot_item_costs: a delivered order whose lines are edited keeps
--    the frozen cost of every product it already had; only new products are
--    costed at today's cost.
-- 4. undo_return: gives a wrongly returned sale its own day back.
--
-- No row is changed here.

CREATE OR REPLACE FUNCTION public.orders_stamp_delivered_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
DECLARE
    v_sold     boolean := NEW.status::text IN ('delivered', 'completed');
    v_was_sold boolean := false;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF v_sold THEN
            NEW.delivered_at := coalesce(NEW.delivered_at, now());
        END IF;
        RETURN NEW;
    END IF;

    IF OLD.status IS NOT DISTINCT FROM NEW.status THEN
        RETURN NEW;
    END IF;
    v_was_sold := coalesce(OLD.status::text IN ('delivered', 'completed'), false);
    IF v_sold AND v_was_sold THEN
        NEW.delivered_at := coalesce(OLD.delivered_at, NEW.delivered_at, now());
    ELSIF v_sold THEN
        IF NEW.delivered_at IS NULL OR NEW.delivered_at IS NOT DISTINCT FROM OLD.delivered_at THEN
            NEW.delivered_at := now();
        END IF;
    ELSIF v_was_sold THEN
        NEW.delivered_at := NULL;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.orders_stamp_refund_paid_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NEW.status IS DISTINCT FROM 'refund_delivered' THEN
        NEW.refund_paid_at := NULL;
    ELSIF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'refund_delivered' THEN
        NEW.refund_paid_at := CASE
            WHEN current_user IN ('authenticated', 'anon') THEN now()
            ELSE least(coalesce(NEW.refund_paid_at, now()), now())
        END;
    ELSE
        NEW.refund_paid_at := OLD.refund_paid_at;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.orders_snapshot_item_costs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_final     boolean := NEW.status::text IN ('delivered', 'completed') AND NOT COALESCE(NEW.is_return, false);
    v_was_final boolean := false;
    v_costs     numeric[];
BEGIN
    IF TG_OP = 'UPDATE' THEN
        v_was_final := OLD.status::text IN ('delivered', 'completed') AND NOT COALESCE(OLD.is_return, false);
        -- The snapshot is the database's to write; ignore what the client sent.
        NEW.product_cost := OLD.product_cost;
        NEW.item_unit_costs := OLD.item_unit_costs;
    ELSE
        NEW.product_cost := NULL;
        NEW.item_unit_costs := NULL;
    END IF;

    IF NOT v_final THEN
        NEW.product_cost := NULL;
        NEW.item_unit_costs := NULL;
        RETURN NEW;
    END IF;

    IF NOT v_was_final
       OR NEW.item_unit_costs IS NULL
       OR (TG_OP = 'UPDATE' AND NEW.items IS DISTINCT FROM OLD.items) THEN
        v_costs := public.order_item_unit_costs(NEW.tenant_id, NEW.items);
        IF v_was_final AND OLD.item_unit_costs IS NOT NULL AND jsonb_typeof(OLD.items) = 'array' THEN
            SELECT array_agg(coalesce(kept.unit, v_costs[line.ord::integer]) ORDER BY line.ord)
              INTO v_costs
              FROM unnest(v_costs) WITH ORDINALITY AS line(unit, ord)
              LEFT JOIN LATERAL (
                  SELECT OLD.item_unit_costs[was.ord::integer] AS unit
                    FROM jsonb_array_elements(OLD.items) WITH ORDINALITY AS was(item, ord)
                   WHERE OLD.item_unit_costs[was.ord::integer] IS NOT NULL
                     AND nullif(was.item->>'variant_id', '') IS NOT DISTINCT FROM nullif(NEW.items->(line.ord::integer - 1)->>'variant_id', '')
                     AND CASE WHEN nullif(NEW.items->(line.ord::integer - 1)->>'product_id', '') IS NOT NULL
                              THEN was.item->>'product_id' = NEW.items->(line.ord::integer - 1)->>'product_id'
                              ELSE nullif(was.item->>'product_id', '') IS NULL
                                   AND lower(was.item->>'sku') IS NOT DISTINCT FROM lower(NEW.items->(line.ord::integer - 1)->>'sku')
                                   AND was.item->>'name' IS NOT DISTINCT FROM NEW.items->(line.ord::integer - 1)->>'name'
                         END
                   ORDER BY was.ord <> line.ord, was.ord
                   LIMIT 1
              ) kept ON true;
        END IF;
        NEW.item_unit_costs := coalesce(v_costs, ARRAY[]::numeric[]);
        NEW.product_cost := public.order_items_total_cost(NEW.items, NEW.item_unit_costs);
    END IF;
    RETURN NEW;
END;
$function$;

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
               updated_at = now()
         WHERE id = _order_id;
    END IF;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, 'rejected', v_back_to, now(), 'undo_return', NULL, _tenant_id);
END;
$function$;
