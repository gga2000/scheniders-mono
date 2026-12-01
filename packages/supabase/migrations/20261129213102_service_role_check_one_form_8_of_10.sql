-- Security week (29 Nov), B-03, part 8 of 10: one form of the service-role
-- check everywhere. The why, the guard and what is not changed are in part 1
-- (service_role_check_one_form_1_of_10). This part first checks its own
-- 5 functions' live definitions and grants, then states them in full.

DO $before$
DECLARE
    _want record;
    _def text;
    _acl text;
    _wrong text[] := '{}';
BEGIN
    FOR _want IN
        SELECT * FROM (VALUES
        ('public.process_return(uuid,uuid,text,text,text,jsonb)', 'd4ce9c1a0b8c5783bac69d4df0368ee3', 'b90424bab607f0e19d6a9b84630fcbbd', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.receive_after_sale_item(uuid,uuid,text,text,text)', '179e2eb54b462aa2f838d87772078f1e', '24c6ba7cf2e94fafa88d5c4ff4b91658', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.renew_subscription_atomic(uuid,timestamp with time zone)', 'af99546f26b71964c7bab818724ee65d', '99c3a51576c6f3b4a5ba3b4da2c723af', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.search_orders_v2(uuid,text,integer)', '66755ffedf05993179579d8e8b8168d6', 'b948a8194fd788c48af5e74ddc166eaf', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.send_renewal_reminders()', 'e81267850bbc56cfa530fd8d5b1a82bf', '82e7ecec6b3a94655799dcdd06371f39', '{postgres=X/postgres,service_role=X/postgres}')
        ) AS w(fn, live_md5, strict_md5, acl)
    LOOP
        SELECT md5(pg_get_functiondef(p.oid)),
               (SELECT array_agg(a::text ORDER BY a::text COLLATE "C") FROM unnest(p.proacl) a)::text
          INTO _def, _acl
          FROM pg_proc p WHERE p.oid = to_regprocedure(_want.fn);
        IF _def IS NULL OR _def NOT IN (_want.live_md5, _want.strict_md5) OR _acl IS DISTINCT FROM _want.acl THEN
            _wrong := _wrong || format('%s (definition %s, grants %s)', _want.fn, coalesce(_def, 'missing'), coalesce(_acl, 'default'));
        END IF;
    END LOOP;
    IF cardinality(_wrong) > 0 THEN
        RAISE EXCEPTION 'B-03: % function(s) do not match what this migration was written from, so nothing was changed: %',
            cardinality(_wrong), array_to_string(_wrong, ', ');
    END IF;
END;
$before$;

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

    -- Already processed? The order row is locked above, so a concurrent second call
    -- waits here and then sees the first call's ledger rows. Judged by the ledger, not
    -- by status: an order can be 'rejected' for other reasons, and undo_return leaves
    -- the original return:% rows in place and adds undo_return:% rows after them.
    IF coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'return:%'),
           '-infinity'::timestamptz
       ) > coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'undo_return:%'),
           '-infinity'::timestamptz
       ) THEN
        RAISE EXCEPTION 'process_return: order % already processed', _order_id
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.orders
       SET status = 'rejected',
           rejection_reason = _reason_label,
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
            -- rolls back the whole return, status change included.
            IF vid IS NOT NULL THEN
                PERFORM 1 FROM public.product_variants WHERE id = vid AND tenant_id = _tenant_id;
            ELSE
                PERFORM 1 FROM public.products WHERE id = pid AND tenant_id = _tenant_id;
            END IF;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'process_return: % % does not belong to tenant %',
                    CASE WHEN vid IS NOT NULL THEN 'variant' ELSE 'product' END,
                    coalesce(vid, pid), _tenant_id
                    USING ERRCODE = '42501';
            END IF;

            IF dest = 'write_off' THEN
                IF vid IS NOT NULL THEN
                    UPDATE public.product_variants SET stock_quantity = GREATEST(0, stock_quantity - qty)
                     WHERE id = vid AND tenant_id = _tenant_id;
                ELSE
                    UPDATE public.products         SET stock_quantity = GREATEST(0, stock_quantity - qty)
                     WHERE id = pid AND tenant_id = _tenant_id;
                END IF;
                INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
                VALUES (_tenant_id, pid, vid, _order_id, 0, -qty, 0, 'return:write_off');

            ELSIF dest = 'open_box' THEN
                IF vid IS NOT NULL THEN
                    UPDATE public.product_variants
                       SET stock_quantity    = GREATEST(0, stock_quantity - qty),
                           open_box_quantity = COALESCE(open_box_quantity,0) + qty
                     WHERE id = vid AND tenant_id = _tenant_id;
                ELSE
                    UPDATE public.products
                       SET stock_quantity    = GREATEST(0, stock_quantity - qty),
                           open_box_quantity = COALESCE(open_box_quantity,0) + qty
                     WHERE id = pid AND tenant_id = _tenant_id;
                END IF;
                INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
                VALUES (_tenant_id, pid, vid, _order_id, 0, -qty, qty, 'return:open_box');

            ELSE
                INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
                VALUES (_tenant_id, pid, vid, _order_id, 0, 0, 0, 'return:restock');
            END IF;
        END LOOP;
    END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.process_return(uuid,uuid,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_return(uuid,uuid,text,text,text,jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.receive_after_sale_item(_tenant_id uuid, _item_id uuid, _condition text, _note text DEFAULT NULL::text, _received_by text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row  public.after_sale_items%ROWTYPE;
    _disp text;
BEGIN
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'receive_after_sale_item: tenant_id is required' USING ERRCODE = '22023';
    END IF;
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND (_tenant_id NOT IN (SELECT public.get_user_tenant_ids())
            OR NOT public.has_tenant_permission(_tenant_id, 'orders.edit')) THEN
        RAISE EXCEPTION 'Unauthorized: orders.edit permission required' USING ERRCODE = '42501';
    END IF;
    _disp := CASE _condition
        WHEN 'sealed' THEN 'restock'
        WHEN 'opened_usable' THEN 'open_box'
        WHEN 'damaged' THEN 'write_off'
        WHEN 'missing' THEN 'not_returned'
    END;
    IF _disp IS NULL THEN
        RAISE EXCEPTION 'condition must be sealed, opened_usable, damaged or missing' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _row FROM public.after_sale_items
     WHERE id = _item_id AND tenant_id = _tenant_id
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'after-sale line % not found', _item_id USING ERRCODE = '23503';
    END IF;
    IF _row.direction <> 'back' OR NOT _row.expects_back THEN
        RAISE EXCEPTION 'this line is not expected back' USING ERRCODE = '22023';
    END IF;
    IF _row.disposition IS NOT NULL THEN
        RAISE EXCEPTION 'this line was already received' USING ERRCODE = '22023';
    END IF;

    IF _disp IN ('restock', 'open_box') AND coalesce(_row.variant_id, _row.product_id) IS NOT NULL THEN
        IF _row.variant_id IS NOT NULL THEN
            UPDATE public.product_variants
               SET stock_quantity    = stock_quantity + CASE WHEN _disp = 'restock' THEN _row.qty ELSE 0 END,
                   open_box_quantity = coalesce(open_box_quantity, 0) + CASE WHEN _disp = 'open_box' THEN _row.qty ELSE 0 END
             WHERE id = _row.variant_id AND tenant_id = _tenant_id;
        ELSE
            UPDATE public.products
               SET stock_quantity    = stock_quantity + CASE WHEN _disp = 'restock' THEN _row.qty ELSE 0 END,
                   open_box_quantity = coalesce(open_box_quantity, 0) + CASE WHEN _disp = 'open_box' THEN _row.qty ELSE 0 END
             WHERE id = _row.product_id AND tenant_id = _tenant_id;
        END IF;
        IF FOUND THEN
            INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
            VALUES (_tenant_id, CASE WHEN _row.variant_id IS NULL THEN _row.product_id END, _row.variant_id, _row.order_id, 0,
                    CASE WHEN _disp = 'restock' THEN _row.qty ELSE 0 END,
                    CASE WHEN _disp = 'open_box' THEN _row.qty ELSE 0 END,
                    'after_sale:' || _disp);
        END IF;
    END IF;

    UPDATE public.after_sale_items
       SET condition = CASE WHEN _disp = 'not_returned' THEN NULL ELSE _condition END,
           disposition = _disp,
           received_at = CASE WHEN _disp = 'not_returned' THEN NULL ELSE now() END,
           received_by = _received_by,
           inspected_note = _note
     WHERE id = _item_id
    RETURNING * INTO _row;

    RETURN to_jsonb(_row);
END;
$function$;
REVOKE ALL ON FUNCTION public.receive_after_sale_item(uuid,uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receive_after_sale_item(uuid,uuid,text,text,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.renew_subscription_atomic(_subscription_id uuid, _expected_period_end timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'renew_subscription_atomic is service-role only' USING ERRCODE = '42501';
    END IF;
    RETURN public.renew_subscription_core(_subscription_id, _expected_period_end);
END;
$function$;
REVOKE ALL ON FUNCTION public.renew_subscription_atomic(uuid,timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renew_subscription_atomic(uuid,timestamp with time zone) TO service_role;

CREATE OR REPLACE FUNCTION public.search_orders_v2(p_tenant_id uuid, p_term text, p_limit integer DEFAULT 20)
 RETURNS SETOF orders
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
    v_text  text;
    v_lower text;
    v_like  text;
    v_phone text;
    v_name  text;
    v_seq   integer;
    v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 200);
    v_row   public.orders;
    v_mask  jsonb;
BEGIN
    v_text := btrim(translate(COALESCE(p_term, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'));
    v_text := btrim(regexp_replace(v_text, '^#+', ''));
    IF p_tenant_id IS NULL OR char_length(v_text) < 2 THEN
        RETURN;
    END IF;

    IF auth.role() IS DISTINCT FROM 'service_role'
       AND p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RETURN;
    END IF;

    -- Every column hidden from signed-in users by column grants is hidden here too.
    SELECT coalesce(jsonb_object_agg(a.attname, NULL), '{}'::jsonb)
      INTO v_mask
      FROM pg_attribute a
     WHERE a.attrelid = 'public.orders'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND NOT has_column_privilege('authenticated', 'public.orders', a.attname, 'SELECT');

    v_lower := lower(v_text);
    v_like := replace(replace(replace(v_lower, '\', '\\'), '%', '\%'), '_', '\_');

    IF v_text ~ '^[+0-9\s().-]+$' THEN
        v_phone := public.search_fold_phone(v_text);
        IF char_length(v_phone) < 4 THEN
            v_phone := NULL;
        END IF;
    END IF;

    IF v_text ~ '^-?[0-9]{1,9}$' THEN
        v_seq := v_text::integer;
    END IF;

    IF v_text ~ '[^0-9\s+().#-]' THEN
        v_name := replace(replace(replace(public.search_fold_arabic(v_text), '\', '\\'), '%', '\%'), '_', '\_');
    END IF;

    FOR v_row IN
        SELECT o.*
        FROM public.orders o
        WHERE o.tenant_id = p_tenant_id
          AND (o.sequence_number = v_seq
           OR lower(o.order_id) LIKE '%' || v_like || '%'
           OR lower(o.delivery_order_id) LIKE '%' || v_like || '%'
           OR o.waseet_qr_id = v_text
           OR public.search_fold_phone(o.phone) LIKE '%' || v_phone || '%'
           OR public.search_fold_phone(o.secondary_phone) LIKE '%' || v_phone || '%'
           OR public.search_fold_arabic(o.customer_name) LIKE '%' || v_name || '%'
           OR public.search_fold_arabic(o.city) LIKE '%' || v_name || '%'
           OR public.search_fold_arabic(o.address_details) LIKE '%' || v_name || '%'
           OR public.search_fold_arabic(o.notes) LIKE '%' || v_name || '%'
           OR o.original_order_id IN (
                SELECT p.id FROM public.orders p
                WHERE p.tenant_id = p_tenant_id
                  AND (p.sequence_number = v_seq OR lower(p.order_id) LIKE '%' || v_like || '%')))
        ORDER BY
            CASE
                WHEN o.sequence_number = v_seq
                  OR lower(o.order_id) = v_lower
                  OR lower(o.order_id) LIKE 'lf-' || v_like || '-%'
                  OR lower(o.order_id) LIKE 'cln-lf-' || v_like || '-%'
                  OR o.delivery_order_id = v_text
                  OR o.waseet_qr_id = v_text
                    THEN 0
                WHEN public.search_fold_phone(o.phone) = v_phone
                  OR public.search_fold_phone(o.secondary_phone) = v_phone
                    THEN 1
                WHEN lower(o.order_id) LIKE '%' || v_like || '%'
                  OR public.search_fold_phone(o.phone) LIKE '%' || v_phone || '%'
                  OR public.search_fold_phone(o.secondary_phone) LIKE '%' || v_phone || '%'
                  OR public.search_fold_arabic(o.customer_name) LIKE '%' || v_name || '%'
                    THEN 2
                ELSE 3
            END,
            o.created_at DESC,
            o.id DESC
        LIMIT v_limit
    LOOP
        v_row := jsonb_populate_record(v_row, v_mask);
        RETURN NEXT v_row;
    END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public.search_orders_v2(uuid,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_orders_v2(uuid,text,integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.send_renewal_reminders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _r record;
    _short numeric;
    _added integer;
    _sent integer := 0;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'send_renewal_reminders is service-role only' USING ERRCODE = '42501';
    END IF;

    -- A paid month (the shop's newest subscription) that ends within 3 days.
    -- Never the demo store (B13): its month renews at no charge. Never a
    -- month with renewal off: it ends and is not charged.
    FOR _r IN
        SELECT s.id, s.tenant_id, s.current_period_end,
               coalesce(s.pending_plan, s.plan) AS plan,
               coalesce(public.subscription_price_iqd(s.tenant_id, coalesce(s.pending_plan, s.plan)), 0) AS price,
               coalesce(w.balance_iqd, 0) AS balance
          FROM public.subscriptions s
          JOIN public.tenants t ON t.id = s.tenant_id
          LEFT JOIN public.wallet w ON w.tenant_id = s.tenant_id
         WHERE s.status = 'active'
           AND s.auto_renew
           AND s.current_period_end > now()
           AND s.current_period_end <= now() + interval '3 days'
           AND t.status = 'active'
           AND NOT t.is_demo
           AND t.plan IS DISTINCT FROM 'internal'
           AND coalesce(s.pending_plan, s.plan) IS DISTINCT FROM 'internal'
           AND NOT EXISTS (SELECT 1 FROM public.subscriptions newer
                            WHERE newer.tenant_id = s.tenant_id AND newer.created_at > s.created_at)
    LOOP
        CONTINUE WHEN _r.price <= 0;
        CONTINUE WHEN EXISTS (SELECT 1 FROM public.tenant_billing_lock(_r.tenant_id) l WHERE l.reason IS NOT NULL);

        -- What the wallet still needs for the renewal to go through.
        _short := greatest(_r.price - _r.balance, 0);
        INSERT INTO public.notifications (
            tenant_id, type, category, audience, actor_name,
            entity_type, entity_id, entity_label, payload, priority, group_key
        ) VALUES (
            _r.tenant_id, 'billing.renewal_soon', 'finance', 'tenant', 'Automation',
            'subscription', _r.id, NULL,
            jsonb_build_object('due_at', _r.current_period_end, 'plan', _r.plan,
                               'price', _r.price, 'balance', _r.balance, 'short', _short),
            CASE WHEN _short > 0 THEN 'high' ELSE 'normal' END,
            'billing.renewal:' || _r.id::text || ':'
                || to_char(_r.current_period_end AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS')
        )
        ON CONFLICT (tenant_id, group_key) WHERE type = 'billing.renewal_soon' DO NOTHING;
        GET DIAGNOSTICS _added = ROW_COUNT;
        _sent := _sent + _added;
    END LOOP;

    RETURN _sent;
END;
$function$;
REVOKE ALL ON FUNCTION public.send_renewal_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_renewal_reminders() TO service_role;
