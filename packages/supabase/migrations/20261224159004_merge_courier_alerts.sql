-- Merge, courier queue and alerts (order path audit round 1).
--
-- C5/B5. merge_orders_atomic joined two sizes of one product into one line and
--     took orders already on the road. Lines join only when they are the same
--     thing at the same price (apps/platform/lib/orders/join-lines.ts), and
--     only orders still in the shop merge. Undo refuses when the kept order
--     changed since, instead of writing the old lines over the change; undoing
--     a split does the same.
-- E4. An order moved back from confirmed or in_transit by hand left a live
--     parcel at Prime. It now asks for the cancel, and coming back asks for a
--     push (lib/prime/push.ts reads the order again before either).
-- B8. An order leaves contacted after 48 quiet hours, counted from the last
--     contact or the move to contacted, whichever is later, and never while
--     its delivery day is still ahead.
-- D7. The "orders are waiting" alert skips trashed, practice and test orders.
-- D4. A customer's late reply that contradicts the order rings like the other
--     things that need a person. Orders the sync closes from a Prime exchange
--     do not ring once each.

CREATE OR REPLACE FUNCTION public.merge_orders_atomic(_keep_order_id uuid, _archive_order_id uuid, _tenant_id uuid DEFAULT NULL::uuid, _changed_by text DEFAULT 'System'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _keep record;
    _archive record;
    _combined_items jsonb;
    _combined_price numeric;
    _combined_discount numeric;
    _combined_delivery numeric;
    _combined_notes text;
    _result jsonb;
    _merge_log_id uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    IF _keep_order_id = _archive_order_id THEN
        RAISE EXCEPTION 'Cannot merge an order into itself' USING ERRCODE = '22023';
    END IF;

    PERFORM 1 FROM public.orders
     WHERE id IN (_keep_order_id, _archive_order_id)
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
     ORDER BY id
       FOR UPDATE;

    SELECT * INTO _keep FROM public.orders
     WHERE id = _keep_order_id AND (_tenant_id IS NULL OR tenant_id = _tenant_id);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Kept order not found in this tenant';
    END IF;

    SELECT * INTO _archive FROM public.orders
     WHERE id = _archive_order_id AND (_tenant_id IS NULL OR tenant_id = _tenant_id);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Duplicate order not found in this tenant';
    END IF;

    IF _archive.is_archived THEN
        RAISE EXCEPTION 'Duplicate order is already archived' USING ERRCODE = '22023';
    END IF;

    IF _keep.is_archived THEN
        RAISE EXCEPTION 'Kept order is archived - cannot merge into it' USING ERRCODE = '22023';
    END IF;

    IF _keep.deleted_at IS NOT NULL OR _archive.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'An order in the trash cannot be merged' USING ERRCODE = '22023';
    END IF;
    IF _keep.is_return OR _archive.is_return OR _keep.is_replacement OR _archive.is_replacement THEN
        RAISE EXCEPTION 'A refund or replacement order cannot be merged' USING ERRCODE = '22023';
    END IF;
    IF _keep.status NOT IN ('new', 'contacted', 'no_response', 'suspended', 'confirmed')
       OR _archive.status NOT IN ('new', 'contacted', 'no_response', 'suspended', 'confirmed') THEN
        RAISE EXCEPTION 'Only orders still in the shop can be merged (these are % and %)', _keep.status, _archive.status
            USING ERRCODE = '22023';
    END IF;
    IF _keep.waseet_qr_id IS NOT NULL OR _archive.waseet_qr_id IS NOT NULL
       OR EXISTS (SELECT 1 FROM public.prime_shipments ps
                   WHERE ps.order_id IN (_keep_order_id, _archive_order_id) AND ps.cancelled_at IS NULL) THEN
        RAISE EXCEPTION 'An order already sent to the courier cannot be merged' USING ERRCODE = '22023';
    END IF;

    WITH src AS (
        SELECT i.value AS item, 0 AS side, i.ordinality AS pos
          FROM jsonb_array_elements(
                 CASE WHEN jsonb_typeof(_keep.items) = 'array' THEN _keep.items ELSE '[]'::jsonb END
               ) WITH ORDINALITY AS i(value, ordinality)
        UNION ALL
        SELECT i.value, 1, i.ordinality
          FROM jsonb_array_elements(
                 CASE WHEN jsonb_typeof(_archive.items) = 'array' THEN _archive.items ELSE '[]'::jsonb END
               ) WITH ORDINALITY AS i(value, ordinality)
    ), keyed AS (
        -- A line with something of its own (a note, a gift wrap, box pieces, an
        -- offer, a mark that it came after the order) stays a line of its own.
        SELECT CASE WHEN nullif(btrim(item->>'note'), '') IS NULL
                         AND NOT coalesce((nullif(item->'gift_wrap', 'null'::jsonb)) IS NOT NULL AND item->'gift_wrap' <> 'false'::jsonb, false)
                         AND NOT coalesce(jsonb_typeof(item->'box_pieces') = 'array' AND item->'box_pieces' <> '[]'::jsonb, false)
                         AND coalesce(nullif(item->'offer', 'null'::jsonb), 'false'::jsonb) = 'false'::jsonb
                         AND coalesce(nullif(item->'added_after_order', 'null'::jsonb), 'false'::jsonb) = 'false'::jsonb
                    THEN jsonb_build_array(
                            coalesce(nullif(item->>'product_id', ''), item->>'sku', item->>'name'),
                            coalesce(nullif(item->>'variant_id', ''), item->>'variant_name'),
                            nullif(item->>'price', '')::numeric,
                            coalesce((item->>'is_open_box')::boolean, false))
                    ELSE jsonb_build_array(side, pos)
               END AS merge_key,
               item, side, pos,
               coalesce(NULLIF(item->>'quantity','')::numeric, 1) AS qty
          FROM src
    ), agg AS (
        SELECT merge_key,
               min(side * 100000 + pos) AS sort_key,
               sum(qty) AS total_qty,
               (array_agg(item ORDER BY side, pos))[1] AS base_item
          FROM keyed
         GROUP BY merge_key
    )
    SELECT coalesce(
             jsonb_agg(jsonb_set(base_item, '{quantity}', to_jsonb(total_qty)) ORDER BY sort_key),
             '[]'::jsonb)
      INTO _combined_items
      FROM agg;

    _combined_price    := coalesce(_keep.price, 0) + coalesce(_archive.price, 0);
    _combined_discount := coalesce(_keep.discount_amount, 0) + coalesce(_archive.discount_amount, 0);
    _combined_delivery := greatest(coalesce(_keep.delivery_fee, 0), coalesce(_archive.delivery_fee, 0));

    _combined_notes := NULLIF(
        concat_ws(' | ', NULLIF(_keep.notes, ''), NULLIF(_archive.notes, '')), '');

    -- WF-2: capture exactly what the two UPDATEs below are about to overwrite,
    -- in the same transaction, so the merge can be reversed.
    INSERT INTO public.order_merge_log
        (tenant_id, keep_order_id, archive_order_id, keep_before, archive_before, merged_by)
    VALUES (
        coalesce(_tenant_id, _keep.tenant_id),
        _keep_order_id,
        _archive_order_id,
        jsonb_build_object(
            'items', _keep.items,
            'price', _keep.price,
            'discount_amount', _keep.discount_amount,
            'delivery_fee', _keep.delivery_fee,
            'notes', _keep.notes,
            -- What the merge leaves on the kept order: undo compares it.
            'after', jsonb_build_object('items', _combined_items, 'price', _combined_price,
                                        'discount_amount', _combined_discount, 'delivery_fee', _combined_delivery)
        ),
        jsonb_build_object(
            'is_archived', _archive.is_archived,
            'status', _archive.status,
            'rejection_reason', _archive.rejection_reason,
            'notes', _archive.notes
        ),
        _changed_by
    )
    RETURNING id INTO _merge_log_id;

    UPDATE public.orders
       SET items           = _combined_items,
           price           = _combined_price,
           discount_amount = _combined_discount,
           delivery_fee    = _combined_delivery,
           notes           = coalesce(_combined_notes, _keep.notes)
     WHERE id = _keep_order_id;

    UPDATE public.orders
       SET is_archived      = true,
           status           = 'rejected',
           rejection_reason = 'duplicate_merged',
           notes            = trim(concat('[مدمج مع #', _keep.order_id, '] ', coalesce(_archive.notes, '')))
     WHERE id = _archive_order_id;

    INSERT INTO public.order_status_history
        (order_id, changed_by, from_status, to_status, notes, tenant_id)
    VALUES
        (_keep_order_id, _changed_by, _keep.status, _keep.status,
         concat('Merged with #', _archive.order_id), _keep.tenant_id),
        (_archive_order_id, _changed_by, _archive.status, 'rejected',
         concat('Merged into #', _keep.order_id), _archive.tenant_id);

    SELECT public.mask_order_margin(to_jsonb(o.*), o.tenant_id) || jsonb_build_object('merge_log_id', _merge_log_id)
      INTO _result FROM public.orders o WHERE o.id = _keep_order_id;
    RETURN _result;
END;
$function$;
REVOKE ALL ON FUNCTION public.merge_orders_atomic(uuid, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_orders_atomic(uuid, uuid, uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.unmerge_orders_atomic(_merge_log_id uuid, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _log record;
    _keep record;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _log FROM public.order_merge_log
     WHERE id = _merge_log_id
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Merge record not found in this tenant' USING ERRCODE = '22023';
    END IF;

    IF _log.undone_at IS NOT NULL THEN
        RAISE EXCEPTION 'This merge has already been undone' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _keep FROM public.orders WHERE id = _log.keep_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The merged order no longer exists' USING ERRCODE = '22023';
    END IF;
    IF _keep.status NOT IN ('new', 'contacted', 'no_response', 'suspended', 'confirmed') THEN
        RAISE EXCEPTION 'The merged order has moved on to %, so this merge can no longer be undone', _keep.status
            USING ERRCODE = '22023';
    END IF;
    IF _log.keep_before ? 'after' AND (
           _keep.items IS DISTINCT FROM _log.keep_before->'after'->'items'
           OR coalesce(_keep.price, 0) <> coalesce((_log.keep_before->'after'->>'price')::numeric, 0)
           OR coalesce(_keep.discount_amount, 0) <> coalesce((_log.keep_before->'after'->>'discount_amount')::numeric, 0)
           OR coalesce(_keep.delivery_fee, 0) <> coalesce((_log.keep_before->'after'->>'delivery_fee')::numeric, 0)) THEN
        RAISE EXCEPTION 'The merged order was edited after the merge, so undoing it would lose that edit' USING ERRCODE = '22023';
    END IF;

    UPDATE public.orders
       SET items           = (_log.keep_before->'items'),
           price           = NULLIF(_log.keep_before->>'price','')::numeric,
           discount_amount = NULLIF(_log.keep_before->>'discount_amount','')::numeric,
           delivery_fee    = NULLIF(_log.keep_before->>'delivery_fee','')::numeric,
           notes           = _log.keep_before->>'notes'
     WHERE id = _log.keep_order_id;

    UPDATE public.orders
       SET is_archived      = coalesce((_log.archive_before->>'is_archived')::boolean, false),
           status           = _log.archive_before->>'status',
           rejection_reason = _log.archive_before->>'rejection_reason',
           notes            = _log.archive_before->>'notes'
     WHERE id = _log.archive_order_id;

    UPDATE public.order_merge_log SET undone_at = now() WHERE id = _merge_log_id;

    RETURN jsonb_build_object(
        'success', true,
        'keep_order_id', _log.keep_order_id,
        'archive_order_id', _log.archive_order_id
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.unmerge_orders_atomic(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unmerge_orders_atomic(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.unsplit_order_atomic(_split_log_id uuid, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _log record;
    _ret record;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _log FROM public.order_split_log
     WHERE id = _split_log_id
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Split record not found in this tenant' USING ERRCODE = '22023';
    END IF;

    IF _log.undone_at IS NOT NULL THEN
        RAISE EXCEPTION 'This split has already been undone' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _ret FROM public.orders WHERE id = _log.return_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The return order created by this split no longer exists' USING ERRCODE = '22023';
    END IF;

    IF _ret.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'The return order has been deleted; undo would not restore it' USING ERRCODE = '22023';
    END IF;
    IF _ret.status <> 'rejected' THEN
        RAISE EXCEPTION 'The return order has moved on to %, so this split can no longer be undone', _ret.status
            USING ERRCODE = '22023';
    END IF;
    IF _ret.waseet_qr_id IS NOT NULL THEN
        RAISE EXCEPTION 'The return order has already been sent to the courier' USING ERRCODE = '22023';
    END IF;
    IF coalesce(_ret.refund_status, 'none') <> 'none' THEN
        RAISE EXCEPTION 'The return order has a refund recorded against it' USING ERRCODE = '22023';
    END IF;

    -- Undo writes the lines and price from before the split back: refuse when
    -- somebody changed them since.
    IF EXISTS (
        SELECT 1 FROM public.order_events e
         CROSS JOIN LATERAL jsonb_array_elements(e.data->'fields') f
         WHERE e.order_id = _log.original_order_id
           AND e.kind = 'edit'
           AND e.created_at > _log.split_at
           AND f->>'f' IN ('items', 'price', 'discount')
    ) THEN
        RAISE EXCEPTION 'The order was edited after the split, so undoing it would lose that edit' USING ERRCODE = '22023';
    END IF;

    UPDATE public.orders
       SET items           = (_log.original_before->'items'),
           price           = NULLIF(_log.original_before->>'price','')::numeric,
           discount_amount = NULLIF(_log.original_before->>'discount_amount','')::numeric,
           status          = _log.original_before->>'status',
           delivered_at    = NULLIF(_log.original_before->>'delivered_at','')::timestamptz
     WHERE id = _log.original_order_id;

    -- Soft-delete, matching how the app deletes orders everywhere else.
    UPDATE public.orders SET deleted_at = now() WHERE id = _log.return_order_id;

    UPDATE public.order_split_log SET undone_at = now() WHERE id = _split_log_id;

    RETURN jsonb_build_object(
        'success', true,
        'original_order_id', _log.original_order_id,
        'return_order_id', _log.return_order_id
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.unsplit_order_atomic(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unsplit_order_atomic(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.prime_queue_order_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF (NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled')
        OR (NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL)
        OR (NEW.status IN ('new', 'contacted', 'no_response', 'suspended') AND OLD.status IN ('confirmed', 'in_transit')) THEN
        UPDATE public.prime_shipments
           SET cancel_needed_at = now()
         WHERE order_id = NEW.id
           AND tenant_id = NEW.tenant_id
           AND cancelled_at IS NULL
           AND cancel_refused_at IS NULL;
    ELSE
        UPDATE public.prime_shipments
           SET push_needed_at = now()
         WHERE order_id = NEW.id
           AND tenant_id = NEW.tenant_id
           AND cancelled_at IS NULL;
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_prime_queue ON public.orders;
CREATE TRIGGER trg_orders_prime_queue
    AFTER UPDATE OF customer_name, phone, secondary_phone, city, governorate_code, validated_governorate_code,
        address_details, items, notes, price, delivery_fee, discount_amount, payment_status, prime_district, status, deleted_at
    ON public.orders
    FOR EACH ROW
    WHEN (
        (NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled')
        OR (NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL)
        OR (NEW.status IN ('new', 'contacted', 'no_response', 'suspended') AND OLD.status IN ('confirmed', 'in_transit'))
        OR (NEW.status IN ('confirmed', 'in_transit') AND NEW.deleted_at IS NULL
            AND OLD.status NOT IN ('confirmed', 'in_transit', 'return_pending'))
        OR (
            NEW.status IN ('confirmed', 'in_transit')
            AND NEW.deleted_at IS NULL
            AND ROW(NEW.customer_name, NEW.phone, NEW.secondary_phone, NEW.city, NEW.governorate_code,
                    NEW.validated_governorate_code, NEW.address_details, NEW.items, NEW.notes, NEW.price,
                    NEW.delivery_fee, NEW.discount_amount, NEW.payment_status, NEW.prime_district)
                IS DISTINCT FROM
                ROW(OLD.customer_name, OLD.phone, OLD.secondary_phone, OLD.city, OLD.governorate_code,
                    OLD.validated_governorate_code, OLD.address_details, OLD.items, OLD.notes, OLD.price,
                    OLD.delivery_fee, OLD.discount_amount, OLD.payment_status, OLD.prime_district)
        )
    )
    EXECUTE FUNCTION public.prime_queue_order_change();

CREATE OR REPLACE FUNCTION public.push_rings(p_type text, p_category text, p_actor text, p_payload jsonb, p_entity_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
    SELECT CASE
        WHEN public.notification_kind(p_type, p_category) = 'attention' THEN true
        -- An unfinished checkout is not an order yet (the phone skips it too).
        WHEN p_type = 'order.created'
            THEN COALESCE(p_payload ->> 'new_status', 'new') IN ('new', 'confirmed')
        WHEN p_type = 'order.status_changed' THEN
            CASE
                WHEN p_payload ->> 'new_status' IS NULL
                     OR p_payload ->> 'old_status' IS NOT DISTINCT FROM p_payload ->> 'new_status'
                    THEN false
                WHEN p_payload ->> 'new_status' IN ('rejected', 'return_pending')
                    THEN NOT EXISTS (SELECT 1 FROM public.prime_shipments ps WHERE ps.order_id = p_entity_id)
                -- An exchange Prime finished: the sync closes it, staff already
                -- got the courier's notice.
                WHEN p_payload ->> 'new_status' IN ('delivered', 'refund_delivered')
                     AND EXISTS (SELECT 1 FROM public.prime_shipments ps
                                  WHERE ps.order_id = p_entity_id
                                    AND ps.shipment_status IN ('PART_DELIVERED', 'DELIVERED_CHANGE_PRICE'))
                    THEN false
                ELSE true
            END
        WHEN p_type = 'order.bulk_status_changed' THEN true
        WHEN p_type IN ('chat.mention', 'support.reply', 'fermi.message', 'team.member_joined', 'team.role_changed',
                        'digest', 'billing.trial_reminder')
            THEN true
        ELSE false
    END
$$;
REVOKE ALL ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.notification_kind(p_type text, p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE
SET search_path TO ''
AS $$
    SELECT CASE
        WHEN p_type IN (
            'inventory.out_of_stock', 'inventory.low_stock', 'inventory.low', 'inventory.bulk_low',
            'order.sla_breached', 'order.customer_reply',
            'prime.returning', 'prime.cancelled', 'prime.price_changed', 'prime.partial', 'prime.ticket_reply',
            'delivery.export_failed',
            'finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed',
            'whatsapp.custom_rejected'
        ) THEN 'attention'
        WHEN p_type IN ('order.created', 'customer.cart_recovered') THEN 'new_orders'
        WHEN p_type IN ('order.status_changed', 'order.updated', 'order.bulk_status_changed') THEN 'changes'
        WHEN p_type LIKE 'prime.%' OR p_type LIKE 'delivery.%' OR p_category = 'delivery' THEN 'delivery'
        WHEN p_category IN ('chat', 'team', 'support') THEN 'team'
        WHEN p_category = 'finance' OR p_type LIKE 'wallet.%' OR p_type LIKE 'billing.%' THEN 'money'
        ELSE 'other'
    END
$$;

CREATE OR REPLACE FUNCTION public.auto_move_to_no_response(p_hours integer DEFAULT 48)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_moved integer := 0;
    r record;
BEGIN
    IF p_hours IS NULL OR p_hours < 1 THEN
        RAISE EXCEPTION 'p_hours must be at least 1';
    END IF;

    FOR r IN
        SELECT o.id, o.order_id
        FROM public.orders o
        WHERE o.status = 'contacted'
          AND o.deleted_at IS NULL
          AND o.tenant_id IS NOT NULL
          AND o.last_contacted_at IS NOT NULL
          AND o.last_contacted_at < now() - make_interval(hours => p_hours)
          AND NOT EXISTS (
              SELECT 1 FROM public.order_status_history h
               WHERE h.order_id = o.id
                 AND h.to_status = 'contacted'
                 AND h.from_status IS DISTINCT FROM 'contacted'
                 AND h.changed_at >= now() - make_interval(hours => p_hours))
          AND (o.scheduled_date IS NULL OR o.scheduled_date <= (now() AT TIME ZONE 'Asia/Baghdad')::date)
    LOOP
        BEGIN
            UPDATE public.orders
            SET status = 'no_response',
                last_status_changed_by_name = 'System',
                last_status_changed_by_avatar = NULL
            WHERE id = r.id
              AND status = 'contacted'
              AND last_contacted_at < now() - make_interval(hours => p_hours);

            IF FOUND THEN
                v_moved := v_moved + 1;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'auto_move_to_no_response: order % skipped: %', r.order_id, SQLERRM;
        END;
    END LOOP;

    RETURN v_moved;
END;
$$;
REVOKE ALL ON FUNCTION public.auto_move_to_no_response(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_move_to_no_response(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.check_order_sla(
    p_hours        INTEGER DEFAULT 2,
    p_quiet_hours  INTEGER DEFAULT 6,
    p_window_hours INTEGER DEFAULT 24
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    r      RECORD;
    v_sent INTEGER := 0;
BEGIN
    IF p_window_hours <= p_hours THEN
        RAISE EXCEPTION 'window (%h) must exceed the SLA (%h)', p_window_hours, p_hours;
    END IF;

    FOR r IN
        SELECT o.tenant_id, count(*) AS stuck, min(o.created_at) AS oldest
        FROM public.orders o
        WHERE o.tenant_id IS NOT NULL
          AND o.status = 'new'
          AND NOT o.is_archived
          AND o.deleted_at IS NULL
          AND NOT coalesce(o.guide_practice, false)
          AND NOT coalesce(o.is_test, false)
          AND o.created_at < now() - make_interval(hours => p_hours)
          AND o.created_at > now() - make_interval(hours => p_window_hours)
        GROUP BY o.tenant_id
        HAVING count(*) > 0
    LOOP
        -- Already told this tenant recently; stay quiet.
        IF EXISTS (
            SELECT 1 FROM public.notifications n
            WHERE n.tenant_id = r.tenant_id
              AND n.type = 'order.sla_breached'
              AND n.created_at > now() - make_interval(hours => p_quiet_hours)
        ) THEN
            CONTINUE;
        END IF;

        INSERT INTO public.notifications (
            tenant_id, type, category, audience, actor_name,
            entity_type, entity_id, entity_label, payload, priority, group_key
        ) VALUES (
            r.tenant_id, 'order.sla_breached', 'orders', 'tenant', 'Automation',
            NULL, NULL, NULL,
            jsonb_build_object('count', r.stuck, 'hours', p_hours, 'oldest', r.oldest),
            'high',
            'sla:' || r.tenant_id::text || ':' || to_char(now(), 'YYYYMMDDHH24')
        );

        v_sent := v_sent + 1;
    END LOOP;

    RETURN v_sent;
END;
$$;
REVOKE ALL ON FUNCTION public.check_order_sla(integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_order_sla(integer, integer, integer) TO service_role;
