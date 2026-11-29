-- Security week (29 Nov), B-03, part 7 of 10: one form of the service-role
-- check everywhere. The why, the guard and what is not changed are in part 1
-- (service_role_check_one_form_1_of_10). This part first checks its own
-- 4 functions' live definitions and grants, then states them in full.

DO $before$
DECLARE
    _want record;
    _def text;
    _acl text;
    _wrong text[] := '{}';
BEGIN
    FOR _want IN
        SELECT * FROM (VALUES
        ('public.get_customer_order_counts(uuid,text[])', '5e2db70d6185ec9409d872599adb9706', 'a53e20ee49d1c6f4c997f5f92b3db55c', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.get_order_duplicate_flags(uuid,uuid[])', 'a73d3572404646b0b7b967eded5ebe7a', '1b86a41ab0f2988e42182acf61150c89', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.get_orders_aggregates(uuid,date,date,text,text,text,text,boolean,text)', '697bce6455197ee210c7542a2c7cace6', '8d366c56f215c0a1d0f3ecfdc74afa4e', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.merge_orders_atomic(uuid,uuid,uuid,text)', '591145a1ceb76e73ea7efffc705c3b3a', '958caa262f5568a14596a46a8a5664fa', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}')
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

CREATE OR REPLACE FUNCTION public.get_customer_order_counts(_tenant_id uuid, _phones text[])
 RETURNS TABLE(normalized_phone text, order_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN QUERY
    WITH wanted AS (
        SELECT DISTINCT public.normalize_phone_for_search(p) AS np
          FROM unnest(coalesce(_phones, '{}'::text[])) p
         WHERE p IS NOT NULL AND p <> ''
    )
    SELECT w.np,
           (SELECT count(DISTINCT public.order_base_id(o.order_id))::int
              FROM public.orders o
             WHERE o.tenant_id = _tenant_id
               AND o.is_archived = false
               AND o.deleted_at IS NULL
               AND o.is_return = false
               AND public.normalize_phone_for_search(o.phone) = w.np)
      FROM wanted w;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_customer_order_counts(uuid,text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_order_counts(uuid,text[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_order_duplicate_flags(_tenant_id uuid, _order_ids uuid[])
 RETURNS TABLE(order_id uuid, has_duplicates boolean, previous_order jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN QUERY
    WITH targets AS (
        SELECT o.id, o.created_at, o.is_return,
               public.normalize_phone_for_search(o.phone) AS np,
               ARRAY(
                   SELECT lower(it->>'name')
                     FROM jsonb_array_elements(
                            CASE WHEN jsonb_typeof(o.items)='array' THEN o.items ELSE '[]'::jsonb END) it
                    WHERE it->>'name' IS NOT NULL AND it->>'name' <> ''
               ) AS item_names
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id
           AND o.id = ANY(_order_ids)
    )
    SELECT t.id,
           EXISTS (
               SELECT 1
                 FROM public.orders c
                WHERE c.tenant_id = _tenant_id
                  AND public.normalize_phone_for_search(c.phone) = t.np
                  AND c.id <> t.id
                  AND c.is_return = false
                  AND c.deleted_at IS NULL
                  AND (
                        c.created_at BETWEEN t.created_at - interval '72 hours'
                                         AND t.created_at + interval '72 hours'
                     OR (
                        c.created_at BETWEEN t.created_at - interval '7 days'
                                         AND t.created_at + interval '7 days'
                        AND cardinality(t.item_names) > 0
                        AND EXISTS (
                            SELECT 1
                              FROM jsonb_array_elements(
                                     CASE WHEN jsonb_typeof(c.items)='array' THEN c.items ELSE '[]'::jsonb END) cit,
                                   unnest(t.item_names) tname
                             WHERE lower(cit->>'name') LIKE '%' || tname || '%'
                                OR tname LIKE '%' || lower(cit->>'name') || '%'
                        )
                     )
                  )
           ) AS has_duplicates,
           CASE WHEN t.is_return THEN NULL ELSE (
               SELECT public.mask_order_margin(to_jsonb(p.*), p.tenant_id)
                 FROM public.orders p
                WHERE p.tenant_id = _tenant_id
                  AND public.normalize_phone_for_search(p.phone) = t.np
                  AND p.id <> t.id
                  AND p.is_return = false
                  AND p.deleted_at IS NULL
                ORDER BY p.created_at DESC
                LIMIT 1
           ) END AS previous_order
      FROM targets t;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_order_duplicate_flags(uuid,uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_order_duplicate_flags(uuid,uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_orders_aggregates(_tenant_id uuid, _date_from date DEFAULT NULL::date, _date_to date DEFAULT NULL::date, _city text DEFAULT NULL::text, _product text DEFAULT NULL::text, _priority text DEFAULT NULL::text, _payment_status text DEFAULT NULL::text, _is_return boolean DEFAULT NULL::boolean, _order_type text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _today date := (timezone('Asia/Baghdad', now()))::date;
    -- Baghdad midnights bounding the window: created_at >= _from_ts AND < _to_ts.
    _from_ts timestamptz := CASE WHEN _date_from IS NULL THEN NULL ELSE _date_from::timestamp AT TIME ZONE 'Asia/Baghdad' END;
    _to_ts timestamptz := CASE WHEN _date_to IS NULL THEN NULL ELSE (_date_to + 1)::timestamp AT TIME ZONE 'Asia/Baghdad' END;
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
        END IF;
    END IF;

    WITH scope AS (
        SELECT o.status, o.price, o.created_at, o.is_return, o.priority, o.needs_attention,
               coalesce(o.is_test, false) AS is_test,
               coalesce(o.delivered_at, o.completed_at) AS realized_at
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id
           AND o.is_archived = false
           AND o.deleted_at IS NULL
           AND (CASE WHEN _order_type = 'take' THEN o.take_kind IS NOT NULL ELSE o.take_kind IS NULL END)
           AND (_from_ts IS NULL OR o.created_at >= _from_ts)
           AND (_to_ts   IS NULL OR o.created_at <  _to_ts)
           AND (_city IS NULL OR o.city = _city)
           AND (_priority IS NULL OR o.priority = _priority)
           AND (_payment_status IS NULL OR o.payment_status::text = _payment_status)
           AND (_is_return IS NULL OR o.is_return = _is_return)
           AND (_order_type IS NULL
                OR (_order_type = 'take')
                OR (_order_type = 'refund' AND o.is_return = true)
                OR (_order_type = 'replacement' AND (o.is_replacement = true OR o.order_id LIKE 'RPL-%'))
                OR (_order_type = 'abandoned_cart' AND o.abandoned_cart_at IS NOT NULL
                    AND o.status <> 'pending_checkout'
                    AND o.abandoned_cart_outcome IN ('contacted', 'returned')))
           AND (_product IS NULL OR EXISTS (
                 SELECT 1 FROM jsonb_array_elements(
                            CASE WHEN jsonb_typeof(o.items)='array' THEN o.items ELSE '[]'::jsonb END) it
                  WHERE lower(it->>'name') LIKE '%' || lower(_product) || '%'))
    ), counts AS (
        SELECT jsonb_build_object(
            'all',              count(*),
            'new',              count(*) FILTER (WHERE status = 'new'),
            'contacted',        count(*) FILTER (WHERE status = 'contacted'),
            'confirmed',        count(*) FILTER (WHERE status IN ('confirmed','return_pending')),
            'cancelled',        count(*) FILTER (WHERE status = 'cancelled'),
            'in_transit',       count(*) FILTER (WHERE status = 'in_transit'),
            'delivered',        count(*) FILTER (WHERE status = 'delivered'),
            'completed',        count(*) FILTER (WHERE status = 'completed'),
            'rejected',         count(*) FILTER (WHERE status = 'rejected'),
            'no_response',      count(*) FILTER (WHERE status = 'no_response'),
            'return_pending',   count(*) FILTER (WHERE status = 'return_pending'),
            'refund_delivered', count(*) FILTER (WHERE status = 'refund_delivered'),
            'refund_failed',    count(*) FILTER (WHERE status = 'refund_failed'),
            'refunds',          count(*) FILTER (WHERE status IN ('return_pending','refund_delivered','refund_failed')),
            'pending_checkout', count(*) FILTER (WHERE status = 'pending_checkout'),
            'suspended',        count(*) FILTER (WHERE status = 'suspended')
        ) AS v,
        count(*) FILTER (WHERE needs_attention = true OR status = 'rejected') AS risk,
        jsonb_build_object(
            'totalOrders',   count(*),
            'todayOrders',   count(*) FILTER (WHERE (timezone('Asia/Baghdad', created_at))::date = _today),
            'totalRevenue',  coalesce(sum(price) FILTER (
                                 WHERE status IN ('delivered', 'completed')
                                   AND NOT coalesce(is_return, false) AND NOT is_test), 0),
            'todayRevenue',  coalesce(sum(price) FILTER (
                                 WHERE (timezone('Asia/Baghdad', realized_at))::date = _today
                                   AND status IN ('delivered', 'completed')
                                   AND NOT coalesce(is_return, false) AND NOT is_test), 0),
            'averageOrderValue', CASE WHEN count(*) > 0 THEN round(coalesce(sum(price),0) / count(*)) ELSE 0 END,
            'conversionRate', CASE WHEN count(*) > 0
                                   THEN round((count(*) FILTER (WHERE status IN ('confirmed','delivered','completed')))::numeric * 100 / count(*), 1)
                                   ELSE 0 END,
            'urgentOrders',        count(*) FILTER (WHERE priority = 'urgent'),
            'noResponseOrders',    count(*) FILTER (WHERE status = 'no_response'),
            'returnPendingOrders', count(*) FILTER (WHERE status = 'return_pending'),
            'pendingCount',        count(*) FILTER (WHERE status IN ('new','contacted')),
            'totalProcessed',      count(*) FILTER (WHERE status = 'delivered')
        ) AS st
        FROM scope
    ), city_opts AS (
        SELECT coalesce(jsonb_agg(DISTINCT o.city), '[]'::jsonb) AS v
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id AND o.is_archived = false AND o.deleted_at IS NULL
           AND (_from_ts IS NULL OR o.created_at >= _from_ts)
           AND (_to_ts   IS NULL OR o.created_at <  _to_ts)
           AND o.city IS NOT NULL AND o.city <> ''
    ), product_opts AS (
        SELECT coalesce(jsonb_agg(DISTINCT it->>'name'), '[]'::jsonb) AS v
          FROM public.orders o,
               jsonb_array_elements(CASE WHEN jsonb_typeof(o.items)='array' THEN o.items ELSE '[]'::jsonb END) it
         WHERE o.tenant_id = _tenant_id AND o.is_archived = false AND o.deleted_at IS NULL
           AND (_from_ts IS NULL OR o.created_at >= _from_ts)
           AND (_to_ts   IS NULL OR o.created_at <  _to_ts)
           AND it->>'name' IS NOT NULL AND it->>'name' <> ''
    )
    SELECT jsonb_build_object(
        'status_counts', counts.v,
        'stats', counts.st,
        'cities', city_opts.v,
        'products', product_opts.v,
        'total_risk_count', counts.risk
    ) INTO _result
    FROM counts, city_opts, product_opts;

    RETURN _result;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_orders_aggregates(uuid,date,date,text,text,text,text,boolean,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_orders_aggregates(uuid,date,date,text,text,text,text,boolean,text) TO authenticated, service_role;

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
        SELECT coalesce(item->>'product_id', item->>'sku', item->>'name') AS merge_key,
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
            'notes', _keep.notes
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
REVOKE ALL ON FUNCTION public.merge_orders_atomic(uuid,uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merge_orders_atomic(uuid,uuid,uuid,text) TO authenticated, service_role;
