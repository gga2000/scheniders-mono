-- Money audit round 2, orders.
--
-- 1. An undone sale or refund gets its old day, completion day and frozen cost
--    back. Leaving delivered clears them (right for a real return), so an undo
--    booked the sale on today at today's cost.
-- 2. A refund brought back to life (out of the trash, or no longer cancelled)
--    is refused when its pieces were taken back by another refund meanwhile:
--    the customer would be paid twice.
-- 3. split_order_atomic: a late split takes the day Prime finished the parcel;
--    a price above the lines is shared between the two orders, not lost.
-- 4. rollback_delivery_import: gives the lines back too, when the import raised
--    their prices to the price collected at the door.
-- 5. payroll_order_facts: a cancelled refund is not a return.
--
-- No row is changed here.

CREATE TABLE public.order_last_sale (
    order_id        uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
    delivered_at    timestamptz,
    completed_at    timestamptz,
    refund_paid_at  timestamptz,
    item_unit_costs numeric[],
    -- The lines the costs belong to: other lines never take them.
    items_md5       text,
    -- When the order left the state; null when only its lines changed.
    left_at         timestamptz
);
COMMENT ON TABLE public.order_last_sale IS
    'What an order lost when it left delivered, completed or refunded, so an undo can give it back. Written and read by orders_put_back_sale only.';
ALTER TABLE public.order_last_sale ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_last_sale FROM PUBLIC, anon, authenticated;

-- Runs after every other BEFORE trigger of orders (triggers fire by name), so
-- it sees the day and the cost they stamped.
CREATE FUNCTION public.orders_put_back_sale()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    -- Undo buttons live for seconds; a parcel that really went back and was
    -- delivered again takes hours.
    c_undo_for   constant interval := interval '15 minutes';
    v_was_sold   boolean := coalesce(OLD.status IN ('delivered', 'completed'), false);
    v_sold       boolean := coalesce(NEW.status IN ('delivered', 'completed'), false);
    v_was_paid   boolean := OLD.status IS NOT DISTINCT FROM 'refund_delivered';
    v_paid       boolean := NEW.status IS NOT DISTINCT FROM 'refund_delivered';
    v_new_lines  boolean := v_was_sold AND NEW.items IS DISTINCT FROM OLD.items;
    v_last       public.order_last_sale%ROWTYPE;
    v_soon       boolean;
    v_named      boolean;
    v_same_sale  boolean := false;
BEGIN
    IF (v_sold AND (NOT v_was_sold OR v_new_lines OR OLD.status IS DISTINCT FROM NEW.status)) OR (v_paid AND NOT v_was_paid) THEN
        SELECT * INTO v_last FROM public.order_last_sale WHERE order_id = NEW.id;
        v_soon := coalesce(v_last.left_at > now() - c_undo_for, false);
        -- A day the caller names from before the order left is the old sale put
        -- back on purpose (undo_return); a new delivery comes after. It is kept.
        v_named := coalesce(NEW.delivered_at < v_last.left_at, false);
        v_same_sale := v_sold AND NOT v_was_sold AND v_last.delivered_at IS NOT NULL AND (v_soon OR v_named);
        IF v_same_sale AND NOT v_named THEN
            NEW.delivered_at := v_last.delivered_at;
        END IF;
        IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed'
           AND v_last.completed_at IS NOT NULL AND (v_soon OR v_same_sale) THEN
            NEW.completed_at := v_last.completed_at;
        END IF;
        IF v_paid AND NOT v_was_paid AND v_last.refund_paid_at IS NOT NULL
           AND v_soon AND NOT NEW.refund_paid_at < v_last.left_at THEN
            NEW.refund_paid_at := v_last.refund_paid_at;
        END IF;
        IF (v_same_sale OR v_new_lines) AND NOT coalesce(NEW.is_return, false)
           AND v_last.item_unit_costs IS NOT NULL AND v_last.items_md5 = md5(NEW.items::text) THEN
            NEW.item_unit_costs := v_last.item_unit_costs;
            NEW.product_cost := public.order_items_total_cost(NEW.items, NEW.item_unit_costs);
        END IF;
    END IF;

    IF (v_was_sold AND NOT v_sold)
       OR (OLD.status IS NOT DISTINCT FROM 'completed' AND NEW.status IS DISTINCT FROM 'completed')
       OR (v_was_paid AND NOT v_paid)
       OR v_new_lines THEN
        INSERT INTO public.order_last_sale AS l
               (order_id, delivered_at, completed_at, refund_paid_at, item_unit_costs, items_md5, left_at)
        VALUES (OLD.id, OLD.delivered_at, OLD.completed_at, OLD.refund_paid_at, OLD.item_unit_costs, md5(OLD.items::text),
                CASE WHEN OLD.status IS DISTINCT FROM NEW.status THEN now() END)
        ON CONFLICT (order_id) DO UPDATE
           SET delivered_at = EXCLUDED.delivered_at, completed_at = EXCLUDED.completed_at,
               refund_paid_at = EXCLUDED.refund_paid_at, item_unit_costs = EXCLUDED.item_unit_costs,
               items_md5 = EXCLUDED.items_md5, left_at = EXCLUDED.left_at;
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.orders_put_back_sale() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_orders_zz_put_back_sale
    BEFORE UPDATE ON public.orders
    FOR EACH ROW
    WHEN ((OLD.status IN ('delivered', 'completed', 'refund_delivered') OR NEW.status IN ('delivered', 'completed', 'refund_delivered'))
          AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.items IS DISTINCT FROM NEW.items))
    EXECUTE FUNCTION public.orders_put_back_sale();

-- The rule create_after_sale_order checks when a refund is made, checked again
-- when one comes back: a child that was cancelled, failed, refused or in the
-- trash took nothing back, so its pieces may have gone to another since.
CREATE FUNCTION public.orders_refuse_second_refund()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_items jsonb;
BEGIN
    IF NOT (OLD.deleted_at IS NOT NULL OR OLD.status IN ('cancelled', 'refund_failed', 'rejected'))
       OR NEW.deleted_at IS NOT NULL OR NEW.status IN ('cancelled', 'refund_failed', 'rejected') THEN
        RETURN NEW;
    END IF;
    -- A split already took its pieces off the original's lines.
    IF EXISTS (SELECT 1 FROM public.order_split_log l WHERE l.return_order_id = NEW.id) THEN
        RETURN NEW;
    END IF;

    -- The lock create_after_sale_order takes: one refund of an original at a time.
    SELECT CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END INTO v_items
      FROM public.orders o
     WHERE o.id = NEW.original_order_id AND o.tenant_id = NEW.tenant_id
       FOR UPDATE;

    IF EXISTS (
        WITH bought AS (
            SELECT x.ord - 1 AS idx, (x.line->>'quantity')::numeric AS qty,
                   coalesce(nullif(x.line->>'variant_id', ''), nullif(x.line->>'product_id', ''), x.line->>'name') AS piece
              FROM jsonb_array_elements(v_items) WITH ORDINALITY AS x(line, ord)
        ), children AS (
            SELECT c.id, CASE WHEN jsonb_typeof(c.items) = 'array' THEN c.items ELSE '[]'::jsonb END AS items,
                   EXISTS (SELECT 1 FROM public.after_sale_items a WHERE a.order_id = c.id) AS listed
              FROM public.orders c
             WHERE c.original_order_id = NEW.original_order_id AND c.tenant_id = NEW.tenant_id
               AND (c.is_return OR c.is_replacement)
               AND (c.id = NEW.id OR (c.deleted_at IS NULL AND c.status NOT IN ('cancelled', 'refund_failed', 'rejected')))
               AND NOT EXISTS (SELECT 1 FROM public.order_split_log l WHERE l.return_order_id = c.id)
        ), taken AS (
            SELECT ch.id, b.piece, a.qty::numeric AS qty
              FROM children ch
              JOIN public.after_sale_items a ON a.order_id = ch.id AND a.direction = 'back'
              JOIN bought b ON b.idx = a.original_line_index
            UNION ALL
            -- Refunds from before after_sale_items have only their lines.
            SELECT ch.id, coalesce(nullif(e.line->>'variant_id', ''), nullif(e.line->>'product_id', ''), e.line->>'name'),
                   (e.line->>'quantity')::numeric
              FROM children ch CROSS JOIN LATERAL jsonb_array_elements(ch.items) AS e(line)
             WHERE NOT ch.listed
        )
        SELECT 1
          FROM taken t
          JOIN (SELECT piece, sum(qty) AS qty FROM bought GROUP BY piece) b ON b.piece = t.piece
         GROUP BY t.piece, b.qty
        HAVING coalesce(sum(t.qty) FILTER (WHERE t.id = NEW.id), 0) > 0
           AND coalesce(sum(t.qty) FILTER (WHERE t.id <> NEW.id), 0) > 0
           AND sum(t.qty) > b.qty
    ) THEN
        RAISE EXCEPTION 'the pieces of order % were already taken back by another refund', NEW.order_id
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.orders_refuse_second_refund() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_orders_refuse_second_refund
    BEFORE UPDATE OF status, deleted_at ON public.orders
    FOR EACH ROW
    WHEN (NEW.original_order_id IS NOT NULL AND (NEW.is_return OR NEW.is_replacement)
          AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at))
    EXECUTE FUNCTION public.orders_refuse_second_refund();

-- 3. split_order_atomic
CREATE OR REPLACE FUNCTION public.split_order_atomic(_original_order_id uuid, _kept_items jsonb, _returned_items jsonb, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _original_order record;
    _kept_total numeric := 0;
    _returned_total numeric := 0;
    _total_original numeric;
    _kept_ratio numeric;
    _new_discount numeric;
    _return_discount numeric;
    _new_price numeric;
    _return_price numeric;
    _return_order_data jsonb;
    _item jsonb;
    _created_return_order jsonb;
    _split_log_id uuid;
    _mismatch boolean;
    _off numeric;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _original_order
    FROM public.orders
    WHERE id = _original_order_id
      AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Original order not found';
    END IF;

    -- F10: the states the order details offer a split in. Delivered stays in:
    -- a courier often marks a partial delivery delivered before the merchant
    -- records which pieces came back.
    IF _original_order.deleted_at IS NOT NULL
       OR _original_order.status NOT IN ('confirmed', 'in_transit', 'delivered') THEN
        RAISE EXCEPTION 'Only a confirmed, in-transit or delivered order can be split (this one is %)', _original_order.status
            USING ERRCODE = '22023';
    END IF;
    -- One split per order until it is undone: a second one would split the
    -- kept part again and make a second return order.
    IF EXISTS (
        SELECT 1 FROM public.order_split_log l
         WHERE l.original_order_id = _original_order_id AND l.undone_at IS NULL
    ) THEN
        RAISE EXCEPTION 'This order was already split; undo that split first' USING ERRCODE = '22023';
    END IF;

    IF jsonb_typeof(_kept_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_kept_items) = 0
       OR jsonb_typeof(_returned_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_returned_items) = 0 THEN
        RAISE EXCEPTION 'A split needs at least one kept and one returned item' USING ERRCODE = '22023';
    END IF;

    -- F10: the kept and returned lines must add up to exactly the order's own
    -- lines, piece for piece and at the order's own prices. A request cannot
    -- change a price or invent a piece.
    WITH original AS (
        SELECT coalesce(i->>'product_id', '') pid, coalesce(i->>'variant_id', '') vid,
               coalesce(i->>'name', '') nm, coalesce(i->>'sku', '') sku,
               (i->>'price')::numeric price, sum((i->>'quantity')::numeric) qty
        FROM jsonb_array_elements(coalesce(_original_order.items, '[]'::jsonb)) i
        GROUP BY 1, 2, 3, 4, 5
    ), requested AS (
        SELECT coalesce(i->>'product_id', '') pid, coalesce(i->>'variant_id', '') vid,
               coalesce(i->>'name', '') nm, coalesce(i->>'sku', '') sku,
               (i->>'price')::numeric price, sum((i->>'quantity')::numeric) qty,
               bool_or((i->>'quantity')::numeric <= 0 OR (i->>'quantity')::numeric <> trunc((i->>'quantity')::numeric)) bad_qty
        FROM jsonb_array_elements(_kept_items || _returned_items) i
        GROUP BY 1, 2, 3, 4, 5
    )
    SELECT EXISTS (
        SELECT 1 FROM original o
        FULL JOIN requested r USING (pid, vid, nm, sku, price)
        WHERE o.qty IS DISTINCT FROM r.qty OR coalesce(r.bad_qty, false)
    ) INTO _mismatch;
    IF _mismatch THEN
        RAISE EXCEPTION 'Kept and returned items do not match the order''s items' USING ERRCODE = '22023';
    END IF;

    FOR _item IN SELECT * FROM jsonb_array_elements(_kept_items)
    LOOP
        _kept_total := _kept_total + ((_item->>'price')::numeric * (_item->>'quantity')::numeric);
    END LOOP;
    FOR _item IN SELECT * FROM jsonb_array_elements(_returned_items)
    LOOP
        _returned_total := _returned_total + ((_item->>'price')::numeric * (_item->>'quantity')::numeric);
    END LOOP;

    _total_original := _kept_total + _returned_total;
    IF _total_original > 0 THEN
        _kept_ratio := _kept_total / _total_original;
    ELSE
        _kept_ratio := 1;
    END IF;

    -- What is off the lines is what the order's price says, not only what
    -- discount_amount recorded: a courier's accepted price is kept in the split.
    -- A price above the lines is below zero here: the rise is shared the same way.
    _off := (_total_original - COALESCE(_original_order.price, _total_original - COALESCE(_original_order.discount_amount, 0)));
    _new_discount := ROUND(_off * _kept_ratio);
    _return_discount := _off - _new_discount;
    -- COR-9: delivery is NOT part of `price` (it stays in delivery_fee).
    _new_price := _kept_total - _new_discount;
    _return_price := _returned_total - _return_discount;

    UPDATE public.orders
    SET items = _kept_items,
        price = _new_price,
        discount_amount = greatest(0, _new_discount),
        status = 'delivered',
        -- An order already delivered keeps its delivery day (money reports
        -- count revenue on it); one Prime already finished was delivered that
        -- day, however late the split is written; else it is delivered now.
        delivered_at = coalesce(_original_order.delivered_at, (
            SELECT max(ps.status_changed_at) FROM public.prime_shipments ps
             WHERE ps.order_id = _original_order_id AND ps.cancelled_at IS NULL
               AND ps.shipment_status IN ('DELIVERED', 'PART_DELIVERED', 'DELIVERED_CHANGE_PRICE')
               AND ps.status_changed_at <= now()
        ), now())
    WHERE id = _original_order_id;

    _return_order_data := (to_jsonb(_original_order)
        || jsonb_build_object(
            'items', _returned_items,
            'price', _return_price,
            'discount_amount', greatest(0, _return_discount),
            'status', 'rejected',
            'is_return', true,
            'original_order_id', _original_order.id,
            'rejection_reason', 'Partial Return'
        ))
        - 'id' - 'created_at' - 'updated_at' - 'order_id'
        - 'last_batch_id' - 'delivery_order_id' - 'sequence_number'
        - 'delivered_at' - 'cancelled_at' - 'printed_at' - 'print_count'
        - 'tenant_id' - 'idempotency_key';

    -- PKG-02: the return order belongs to the original's tenant (equal to
    -- _tenant_id when one was given; the only tenant there is when not).
    _created_return_order := create_order_atomic(_return_order_data, _original_order.tenant_id);

    -- WF-2: record exactly what this rewrote on the original, plus which return
    -- order it created, so the split can be reversed while that return is
    -- still untouched.
    INSERT INTO public.order_split_log
        (tenant_id, original_order_id, return_order_id, original_before)
    VALUES (
        _original_order.tenant_id,
        _original_order_id,
        (_created_return_order->>'id')::uuid,
        jsonb_build_object(
            'items', _original_order.items,
            'price', _original_order.price,
            'discount_amount', _original_order.discount_amount,
            'status', _original_order.status,
            'delivered_at', _original_order.delivered_at
        )
    )
    RETURNING id INTO _split_log_id;

    RETURN _created_return_order || jsonb_build_object('split_log_id', _split_log_id);
END;
$function$;

-- 4. rollback_delivery_import
CREATE OR REPLACE FUNCTION public.rollback_delivery_import(p_tenant_id uuid, p_import_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_status text;
    v_item record;
    v_prev jsonb;
    v_restored integer := 0;
    v_changed integer := 0;
    v_skipped integer := 0;
BEGIN
    SELECT status INTO v_status FROM public.delivery_imports
     WHERE id = p_import_id AND tenant_id = p_tenant_id FOR UPDATE;
    IF v_status IS NULL THEN
        RAISE EXCEPTION 'import not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'confirmed' THEN
        RAISE EXCEPTION 'only a confirmed import can be undone; this one is %', v_status USING ERRCODE = '22023';
    END IF;

    FOR v_item IN
        SELECT order_id, previous_status, new_status, previous_values
          FROM public.delivery_import_items
         WHERE import_id = p_import_id AND tenant_id = p_tenant_id
           AND action = 'confirmed' AND order_id IS NOT NULL
         ORDER BY order_id
    LOOP
        v_prev := v_item.previous_values;
        IF v_prev IS NULL THEN
            IF v_item.previous_status IS NULL OR v_item.new_status IS NULL
               OR v_item.previous_status = v_item.new_status THEN
                v_skipped := v_skipped + 1;
                CONTINUE;
            END IF;
            UPDATE public.orders SET status = v_item.previous_status
             WHERE id = v_item.order_id AND tenant_id = p_tenant_id AND status = v_item.new_status;
        ELSE
            UPDATE public.orders SET
                status            = CASE WHEN v_prev ? 'status' THEN v_prev->>'status' ELSE status END,
                price             = CASE WHEN v_prev ? 'price' THEN (v_prev->>'price')::numeric ELSE price END,
                discount_amount   = CASE WHEN v_prev ? 'discount_amount' THEN (v_prev->>'discount_amount')::numeric ELSE discount_amount END,
                items             = CASE WHEN v_prev ? 'items' THEN v_prev->'items' ELSE items END,
                delivered_at      = CASE WHEN v_prev ? 'delivered_at' THEN (v_prev->>'delivered_at')::timestamptz ELSE delivered_at END,
                needs_attention   = CASE WHEN v_prev ? 'needs_attention' THEN (v_prev->>'needs_attention')::boolean ELSE needs_attention END,
                attention_reasons = CASE WHEN v_prev ? 'attention_reasons'
                                         THEN CASE WHEN jsonb_typeof(v_prev->'attention_reasons') = 'array'
                                                   THEN ARRAY(SELECT jsonb_array_elements_text(v_prev->'attention_reasons'))
                                              END
                                         ELSE attention_reasons END,
                delivery_note     = CASE WHEN v_prev ? 'delivery_note' THEN v_prev->>'delivery_note' ELSE delivery_note END
             WHERE id = v_item.order_id AND tenant_id = p_tenant_id AND status = v_item.new_status;
        END IF;
        IF FOUND THEN
            v_restored := v_restored + 1;
        ELSE
            v_changed := v_changed + 1;
        END IF;
    END LOOP;

    UPDATE public.delivery_imports SET status = 'cancelled'
     WHERE id = p_import_id AND tenant_id = p_tenant_id;

    RETURN jsonb_build_object('restored', v_restored, 'changed_since', v_changed, 'skipped', v_skipped);
END;
$function$;

-- 5. payroll_order_facts
CREATE OR REPLACE FUNCTION public.payroll_order_facts(p_tenant_id uuid, p_from date, p_to date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_from timestamptz := p_from::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_to timestamptz := (p_to + 1)::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_settled jsonb;
    v_late jsonb;
    v_returned jsonb;
    v_till jsonb;
BEGIN
    -- The page's own rule (route-permissions: /salaries).
    IF NOT public.has_tenant_permission(p_tenant_id, 'system.financials.view') THEN
        RAISE EXCEPTION 'not allowed to see payroll' USING ERRCODE = '42501';
    END IF;

    SELECT coalesce(jsonb_object_agg(x.employee_id, x.ids), '{}') INTO v_settled FROM (
        SELECT s.employee_id, jsonb_agg(DISTINCT s.order_id) AS ids
          FROM public.payroll_settled_orders(p_tenant_id, ARRAY(
                   SELECT o.id FROM public.orders o
                    WHERE o.tenant_id = p_tenant_id AND o.deleted_at IS NULL
                      AND (o.status IN ('in_transit', 'delivered')
                           OR (o.status = 'completed' AND o.completed_at >= v_from AND o.completed_at < v_to)))) s
         GROUP BY s.employee_id) x;

    WITH paid_until AS (
        SELECT r.employee_id,
               max(r.period_end) FILTER (WHERE r.status = 'paid') AS last_day,
               max(r.period_end) FILTER (WHERE r.status = 'paid' AND r.orders_counted IS NULL) AS last_unlisted_day,
               min(r.period_start) FILTER (WHERE r.orders_counted IS NOT NULL) AS first_listed_day
          FROM public.payroll_records r
         WHERE r.tenant_id = p_tenant_id
         GROUP BY r.employee_id
    ), look AS (
        SELECT p.employee_id,
               greatest(coalesce(p.last_unlisted_day + 1, p.first_listed_day),
                        (coalesce(tm.joined_at, tm.invited_at) AT TIME ZONE 'Asia/Baghdad')::date)::timestamp AT TIME ZONE 'Asia/Baghdad' AS from_at,
               (p.last_day + 1)::timestamp AT TIME ZONE 'Asia/Baghdad' AS to_at
          FROM paid_until p
          JOIN public.tenant_members tm ON tm.tenant_id = p_tenant_id AND tm.user_id = p.employee_id AND tm.status = 'active'
         WHERE p.last_day IS NOT NULL
    ), unlisted AS (
        SELECT l.employee_id, o.id
          FROM look l
          JOIN public.orders o ON o.tenant_id = p_tenant_id AND o.status = 'completed'
                              AND o.completed_at >= l.from_at AND o.completed_at < l.to_at
         WHERE o.deleted_at IS NULL AND NOT coalesce(o.is_test, false) AND o.take_kind IS NULL
           AND NOT coalesce(o.is_return, false) AND NOT coalesce(o.is_replacement, false)
           AND coalesce(o.refund_status, 'none') NOT IN ('refunded', 'pending')
           AND NOT EXISTS (SELECT 1 FROM public.payroll_orders po WHERE po.employee_id = l.employee_id AND po.order_id = o.id)
    ), settled AS (
        SELECT s.employee_id, s.order_id
          FROM public.payroll_settled_orders(p_tenant_id, ARRAY(SELECT DISTINCT u.id FROM unlisted u)) s
    )
    SELECT coalesce(jsonb_object_agg(x.employee_id, x.ids), '{}') INTO v_late FROM (
        SELECT u.employee_id, jsonb_agg(u.id) AS ids
          FROM unlisted u
         WHERE NOT EXISTS (SELECT 1 FROM settled s WHERE s.employee_id = u.employee_id AND s.order_id = u.id)
         GROUP BY u.employee_id) x;

    -- A refund that failed, was refused or was cancelled is not a return (use-salaries: refundedOriginals).
    WITH back AS (
        SELECT o.id, o.original_order_id, o.created_at
          FROM public.orders o
         WHERE o.tenant_id = p_tenant_id AND o.is_return AND o.original_order_id IS NOT NULL
           AND o.deleted_at IS NULL AND NOT coalesce(o.is_test, false)
           AND o.status NOT IN ('refund_failed', 'rejected', 'cancelled')
    )
    SELECT coalesce(jsonb_object_agg(x.employee_id, x.ids), '{}') INTO v_returned FROM (
        SELECT s.employee_id, jsonb_agg(DISTINCT b.id) AS ids
          FROM public.payroll_settled_orders(p_tenant_id, ARRAY(SELECT DISTINCT back.original_order_id FROM back)) s
          JOIN back b ON b.original_order_id = s.order_id AND b.created_at > s.paid_at
         WHERE s.paid
         GROUP BY s.employee_id) x;

    SELECT coalesce(jsonb_object_agg(x.user_id, x.days), '{}') INTO v_till FROM (
        SELECT d.user_id, jsonb_agg(DISTINCT d.day) AS days
          FROM (SELECT c.user_id, (c.clock_in AT TIME ZONE 'Asia/Baghdad')::date AS day
                  FROM public.till_clock c
                 WHERE c.tenant_id = p_tenant_id AND c.clock_in >= v_from AND c.clock_in < v_to
                UNION
                SELECT o.entered_by, (o.created_at AT TIME ZONE 'Asia/Baghdad')::date
                  FROM public.orders o
                 WHERE o.tenant_id = p_tenant_id AND o.till_session_id IS NOT NULL AND o.entered_by IS NOT NULL
                   AND o.created_at >= v_from AND o.created_at < v_to) d
         GROUP BY d.user_id) x;

    RETURN jsonb_build_object('settled', v_settled, 'late', v_late, 'returned', v_returned, 'till_days', v_till);
END;
$function$;

-- Same callers as before.
REVOKE ALL ON FUNCTION public.split_order_atomic(uuid, jsonb, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.split_order_atomic(uuid, jsonb, jsonb, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.rollback_delivery_import(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rollback_delivery_import(uuid, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.payroll_order_facts(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.payroll_order_facts(uuid, date, date) TO authenticated;
