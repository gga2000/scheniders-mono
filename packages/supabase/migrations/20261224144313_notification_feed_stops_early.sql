-- The bell and the notification list read everything a store ever got, on every
-- call: 155 ms for the number and 335 ms for the list on live (6,400 lines),
-- and growing with the store. They were a third of all merchant database time.
--
-- Same answers, less reading:
--   * the list walks each store's lines newest first and stops at the page end;
--   * one kind ("needs you", new orders...) has its own index;
--   * the number needs any 100 unread lines, so it no longer sorts;
--   * who may see money is worked out once per store, not once per line.
-- force_custom_plan: the filters are arguments, and the index only fits once
-- their values are known.

-- Built on notification_kind(): a change to its rules needs
-- REINDEX INDEX idx_notifications_tenant_kind in the same migration.
CREATE INDEX IF NOT EXISTS idx_notifications_tenant_kind
    ON public.notifications (tenant_id, public.notification_kind(type, category), created_at DESC);

CREATE OR REPLACE FUNCTION public.notification_unread_count()
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
DECLARE
    v_uid     UUID := auth.uid();
    v_tenants UUID[];
    v_money   UUID[];
    v_after   TIMESTAMPTZ;
    v_me      TEXT;
    v_off     TEXT[];
    v_count   INTEGER;
BEGIN
    IF v_uid IS NULL THEN RETURN 0; END IF;

    SELECT array_agg(t) INTO v_tenants FROM public.get_user_tenant_ids() t;
    IF v_tenants IS NULL THEN RETURN 0; END IF;

    -- Unread lines are newer than both "clear all" and "read all".
    SELECT greatest(f.cleared_before, f.read_before) INTO v_after
    FROM public.notification_feed_state f WHERE f.user_id = v_uid;
    v_after := coalesce(v_after, '-infinity');

    SELECT nullif(btrim(up.display_name), '') INTO v_me FROM public.user_profiles up WHERE up.id = v_uid;
    -- Wallet balances and top-up amounts: only staff who may see money.
    v_money := ARRAY(SELECT t FROM unnest(v_tenants) t WHERE public.has_tenant_permission(t, 'system.financials.view'));
    v_off := public.notification_hidden_categories(v_uid, v_tenants);

    -- The badge stops at 100, so any 100 unread lines answer it: no sorting.
    SELECT count(*) INTO v_count
    FROM (
        SELECT 1
        FROM public.notifications n
        WHERE n.tenant_id = ANY (v_tenants)
          AND (n.audience = 'tenant' OR n.recipient_id = v_uid)
          AND (n.category <> 'finance' OR n.tenant_id = ANY (v_money))
          AND n.created_at > v_after
          AND public.notification_kind(n.type, n.category) IN ('attention', 'new_orders', 'team')
          AND (v_me IS NULL OR n.actor_name IS DISTINCT FROM v_me)
          AND NOT EXISTS (
                  SELECT 1 FROM public.notification_user_state s
                  WHERE s.notification_id = n.id AND s.user_id = v_uid
                    AND (s.dismissed_at IS NOT NULL OR s.read_at IS NOT NULL))
          AND NOT EXISTS (
                  SELECT 1 FROM public.notification_mutes m
                  WHERE m.user_id = v_uid
                    AND m.entity_type = n.entity_type
                    AND m.entity_id = n.entity_id
                    AND n.created_at > m.created_at)
          AND NOT ((n.tenant_id::text || ':' || n.category) = ANY (v_off))
          AND NOT public.notification_is_noise(n.type, n.actor_name, n.payload, n.entity_id)
        LIMIT 100
    ) units;

    RETURN COALESCE(v_count, 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.notification_feed(p_limit integer DEFAULT 50, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_filter text DEFAULT 'all'::text, p_actor text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_since timestamp with time zone DEFAULT NULL::timestamp with time zone, p_unread boolean DEFAULT false)
 RETURNS TABLE(id uuid, type text, category text, actor_name text, actor_avatar text, entity_type text, entity_id uuid, entity_label text, payload jsonb, priority text, group_key text, created_at timestamp with time zone, is_read boolean, kind text, order_customer text, order_city text, order_total bigint, order_item text, order_item_qty integer, order_item_lines integer, order_item_image text, order_source text, order_status text, order_edit jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
DECLARE
    v_uid     UUID := auth.uid();
    v_tenants UUID[];
    v_money   UUID[];
    v_after   TIMESTAMPTZ;
    v_read    TIMESTAMPTZ;
    v_off     TEXT[];
    v_search  TEXT := nullif(lower(btrim(coalesce(p_search, ''))), '');
    v_digits  TEXT;
    v_limit   INTEGER := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
BEGIN
    IF v_uid IS NULL THEN RETURN; END IF;

    SELECT array_agg(t) INTO v_tenants FROM public.get_user_tenant_ids() t;
    IF v_tenants IS NULL THEN RETURN; END IF;

    SELECT f.cleared_before, f.read_before INTO v_after, v_read
    FROM public.notification_feed_state f WHERE f.user_id = v_uid;

    v_after := coalesce(v_after, '-infinity');
    -- Wallet balances and top-up amounts: only staff who may see money.
    v_money := ARRAY(SELECT t FROM unnest(v_tenants) t WHERE public.has_tenant_permission(t, 'system.financials.view'));
    v_off := public.notification_hidden_categories(v_uid, v_tenants);
    v_digits := nullif(regexp_replace(coalesce(v_search, ''), '[^0-9]', '', 'g'), '');

    RETURN QUERY
    -- One store at a time, newest first: the (tenant_id, created_at) index hands
    -- over the lines in order, so reading stops at the page's last line instead
    -- of sorting everything the store ever got.
    SELECT f.*
    FROM unnest(v_tenants) AS t(tid)
    CROSS JOIN LATERAL (
        SELECT n.id, n.type, n.category, n.actor_name, n.actor_avatar,
               n.entity_type, n.entity_id, n.entity_label, n.payload,
               n.priority, n.group_key, n.created_at,
               r.is_read,
               public.notification_kind(n.type, n.category),
               o.customer_name, o.city, round(o.price)::bigint,
               o.items -> 0 ->> 'name',
               CASE WHEN o.items IS NOT NULL THEN coalesce((o.items -> 0 ->> 'quantity')::integer, 1) END,
               CASE WHEN jsonb_typeof(o.items) = 'array' THEN jsonb_array_length(o.items) END,
               o.items -> 0 ->> 'image_url',
               o.source,
               o.status,
               ed.edit
        FROM public.notifications n
        LEFT JOIN LATERAL (
            SELECT od.customer_name, od.city, od.price, od.items, od.source, od.phone, od.status
            FROM public.orders od
            WHERE n.entity_type = 'order' AND od.id = n.entity_id AND od.tenant_id = n.tenant_id
        ) o ON true
        LEFT JOIN LATERAL (
            -- The edit this line is about: log_order_events writes it in the same statement.
            SELECT jsonb_build_object('by', e.actor_name, 'fields', e.data -> 'fields') AS edit
            FROM public.order_events e
            WHERE n.type = 'order.updated'
              AND e.order_id = n.entity_id AND e.tenant_id = n.tenant_id AND e.kind = 'edit'
              AND e.created_at BETWEEN n.created_at - interval '2 seconds' AND n.created_at + interval '2 seconds'
            ORDER BY abs(extract(epoch FROM e.created_at - n.created_at))
            LIMIT 1
        ) ed ON true
        CROSS JOIN LATERAL (
            SELECT (
                (v_read IS NOT NULL AND n.created_at <= v_read)
                OR EXISTS (
                    SELECT 1 FROM public.notification_user_state s
                    WHERE s.notification_id = n.id AND s.user_id = v_uid
                      AND s.read_at IS NOT NULL)
            ) AS is_read
        ) r
        WHERE n.tenant_id = t.tid
          AND (n.audience = 'tenant' OR n.recipient_id = v_uid)
          AND (n.category <> 'finance' OR t.tid = ANY (v_money))
          AND n.created_at > v_after
          AND (p_before IS NULL OR n.created_at < p_before)
          AND (p_since IS NULL OR n.created_at >= p_since)
          AND NOT EXISTS (
                  SELECT 1 FROM public.notification_user_state s
                  WHERE s.notification_id = n.id AND s.user_id = v_uid
                    AND s.dismissed_at IS NOT NULL)
          AND NOT EXISTS (
                  SELECT 1 FROM public.notification_mutes m
                  WHERE m.user_id = v_uid
                    AND m.entity_type = n.entity_type
                    AND m.entity_id = n.entity_id
                    AND n.created_at > m.created_at)
          AND NOT ((n.tenant_id::text || ':' || n.category) = ANY (v_off))
          AND NOT public.notification_is_noise(n.type, n.actor_name, n.payload, n.entity_id)
          AND (p_actor IS NULL OR n.actor_name = p_actor)
          AND (NOT coalesce(p_unread, false) OR NOT r.is_read)
          AND (
                v_search IS NULL
             OR strpos(lower(coalesce(n.entity_label, '')), v_search) > 0
             OR strpos(lower(coalesce(o.customer_name, '')), v_search) > 0
             OR strpos(lower(coalesce(n.payload ->> 'customer', '')), v_search) > 0
             OR (v_digits IS NOT NULL AND length(v_digits) >= 4
                 AND strpos(regexp_replace(coalesce(o.phone, ''), '[^0-9]', '', 'g'), v_digits) > 0)
          )
          AND (
                p_filter = 'all'
            OR (p_filter = 'unread' AND NOT r.is_read)
            OR (p_filter = 'mentions' AND n.category = 'chat')
            OR (p_filter = 'prime' AND n.type LIKE 'prime.%')
            OR (p_filter IN ('attention', 'new_orders', 'changes', 'delivery', 'team', 'money', 'other')
                AND public.notification_kind(n.type, n.category) = p_filter)
          )
        ORDER BY n.created_at DESC
        LIMIT v_limit
    ) f
    ORDER BY f.created_at DESC
    LIMIT v_limit;
END;
$function$;
