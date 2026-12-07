-- Notification center round 2, fix: no orders.view mask (7 Dec 2026).
--
-- 20261207022719 hid the customer and city from members without
-- 'orders.view'. That permission is inert: 20261111131639 dropped it from
-- every role, so it was false for every employee (Noor, Karrar, Mohammed on
-- shop #100012) and their bell lost the order details. Reading orders is
-- gated by shop membership alone (orders RLS tenant_isolation_select), so
-- every member sees these names on the Orders page anyway: the bell shows
-- them the same. Same bodies as 20261207022719 without the mask.

CREATE OR REPLACE FUNCTION public.notification_feed(
    p_limit  integer     DEFAULT 50,
    p_before timestamptz DEFAULT NULL,
    p_filter text        DEFAULT 'all',
    p_actor  text        DEFAULT NULL,
    p_search text        DEFAULT NULL,
    p_since  timestamptz DEFAULT NULL,
    p_unread boolean     DEFAULT false
)
RETURNS TABLE(
    id uuid, type text, category text, actor_name text, actor_avatar text,
    entity_type text, entity_id uuid, entity_label text, payload jsonb,
    priority text, group_key text, created_at timestamptz, is_read boolean,
    kind text,
    order_customer text, order_city text, order_total bigint,
    order_item text, order_item_qty integer, order_item_lines integer,
    order_item_image text, order_source text,
    order_status text, order_edit jsonb
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid     UUID := auth.uid();
    v_tenants UUID[];
    v_cleared TIMESTAMPTZ;
    v_read    TIMESTAMPTZ;
    v_off     TEXT[];
    v_search  TEXT := nullif(lower(btrim(coalesce(p_search, ''))), '');
    v_digits  TEXT;
BEGIN
    IF v_uid IS NULL THEN RETURN; END IF;

    SELECT array_agg(t) INTO v_tenants FROM public.get_user_tenant_ids() t;
    IF v_tenants IS NULL THEN RETURN; END IF;

    SELECT f.cleared_before, f.read_before INTO v_cleared, v_read
    FROM public.notification_feed_state f WHERE f.user_id = v_uid;

    v_off := public.notification_hidden_categories(v_uid, v_tenants);
    v_digits := nullif(regexp_replace(coalesce(v_search, ''), '[^0-9]', '', 'g'), '');

    RETURN QUERY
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
    WHERE n.tenant_id = ANY (v_tenants)
      AND (n.audience = 'tenant' OR n.recipient_id = v_uid)
      -- Wallet balances and top-up amounts: only staff who may see money.
      AND (n.category <> 'finance' OR public.has_tenant_permission(n.tenant_id, 'system.financials.view'))
      AND (v_cleared IS NULL OR n.created_at > v_cleared)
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
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
END;
$function$;

REVOKE ALL ON FUNCTION public.notification_feed(integer, timestamptz, text, text, text, timestamptz, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notification_feed(integer, timestamptz, text, text, text, timestamptz, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.notification_attention()
RETURNS TABLE(
    key text, type text, id uuid, entity_type text, entity_id uuid,
    entity_label text, payload jsonb, priority text, created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid    UUID := auth.uid();
    v_tenant UUID;
    v_read   TIMESTAMPTZ;
    v_money  BOOLEAN;
    v_off    TEXT[];
BEGIN
    IF v_uid IS NULL THEN RETURN; END IF;

    v_tenant := public.get_current_tenant_id();
    IF v_tenant IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.get_user_tenant_ids() t WHERE t = v_tenant
    ) THEN
        RETURN;
    END IF;

    SELECT f.read_before INTO v_read FROM public.notification_feed_state f WHERE f.user_id = v_uid;
    v_money := public.has_tenant_permission(v_tenant, 'system.financials.view');
    v_off := public.notification_hidden_categories(v_uid, ARRAY[v_tenant]);

    RETURN QUERY
    WITH waiting AS (
        -- New orders waiting, counted now.
        SELECT count(*)::integer AS c, min(o.created_at) AS oldest
        FROM public.orders o
        WHERE o.tenant_id = v_tenant
          AND o.status = 'new'
          AND NOT coalesce(o.is_archived, false)
          AND NOT coalesce(o.is_test, false)
          AND o.deleted_at IS NULL
          AND o.created_at < now() - interval '2 hours'
          AND o.created_at > now() - interval '24 hours'
    ),
    candidates AS (
        SELECT n.*
        FROM public.notifications n
        WHERE n.tenant_id = v_tenant
          AND (n.audience = 'tenant' OR n.recipient_id = v_uid)
          AND n.created_at > now() - interval '14 days'
          AND public.notification_kind(n.type, n.category) = 'attention'
          AND n.type NOT IN ('order.sla_breached', 'inventory.bulk_low')
          AND (n.category <> 'finance' OR v_money)
          AND NOT ((n.tenant_id::text || ':' || n.category) = ANY (v_off))
          AND NOT EXISTS (
                  SELECT 1 FROM public.notification_mutes m
                  WHERE m.user_id = v_uid
                    AND m.entity_type = n.entity_type
                    AND m.entity_id = n.entity_id
                    AND n.created_at > m.created_at)
    ),
    -- One line per thing: the newest about each product, parcel or wallet.
    latest AS (
        SELECT DISTINCT ON (
                   CASE WHEN c.type IN ('finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed')
                        THEN 'wallet' ELSE coalesce(c.entity_id::text, c.id::text) END)
               c.*
        FROM candidates c
        ORDER BY CASE WHEN c.type IN ('finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed')
                      THEN 'wallet' ELSE coalesce(c.entity_id::text, c.id::text) END,
                 c.created_at DESC
    ),
    lines AS (
        SELECT 'orders.waiting'::text AS key, 'orders.waiting'::text AS type, NULL::uuid AS id,
               NULL::text AS entity_type, NULL::uuid AS entity_id, NULL::text AS entity_label,
               jsonb_build_object('count', w.c, 'oldest', w.oldest, 'hours', 2) AS payload,
               'high'::text AS priority, w.oldest AS created_at
        FROM waiting w
        WHERE w.c > 0
          AND NOT (v_tenant::text || ':orders') = ANY (v_off)
        UNION ALL
        SELECT l.id::text, l.type, l.id, l.entity_type, l.entity_id, l.entity_label,
               CASE WHEN p.id IS NOT NULL THEN l.payload || jsonb_build_object('stock', p.stock_quantity)
                    ELSE l.payload END,
               l.priority, l.created_at
        FROM latest l
        LEFT JOIN public.products p
               ON l.type LIKE 'inventory.%' AND p.id = l.entity_id AND p.tenant_id = v_tenant
        -- Hidden by this reader: judged on the newest line, so an older line
        -- about the same thing cannot come back in its place.
        WHERE NOT EXISTS (
                  SELECT 1 FROM public.notification_user_state s
                  WHERE s.notification_id = l.id AND s.user_id = v_uid
                    AND s.dismissed_at IS NOT NULL)
          AND CASE
            WHEN l.type IN ('inventory.out_of_stock', 'inventory.low_stock', 'inventory.low') THEN
                p.id IS NOT NULL
                AND NOT coalesce(p.is_archived, false)
                AND p.stock_quantity <= CASE WHEN l.type = 'inventory.out_of_stock' THEN 0
                                             ELSE greatest(coalesce(p.low_stock_threshold, 0), 0) END
            WHEN l.type IN ('prime.returning', 'prime.cancelled', 'prime.price_changed', 'prime.partial') THEN
                EXISTS (
                    SELECT 1
                    FROM public.prime_shipments ps
                    JOIN public.orders o ON o.id = ps.order_id AND o.tenant_id = v_tenant
                    WHERE ps.order_id = l.entity_id
                      AND (ps.problem_checked_at IS NULL OR ps.problem_checked_at < l.created_at)
                      AND o.deleted_at IS NULL
                      AND o.status IN ('in_transit', 'suspended', 'return_pending'))
            WHEN l.type IN ('finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed') THEN
                EXISTS (
                    SELECT 1 FROM public.wallet w
                    WHERE w.tenant_id = v_tenant
                      AND w.balance_iqd <= CASE WHEN l.type = 'finance.wallet_empty' THEN 0
                                                ELSE greatest(coalesce(w.threshold_iqd, 0), 0) END)
            ELSE
                l.created_at > now() - interval '7 days'
                AND NOT (
                    (v_read IS NOT NULL AND l.created_at <= v_read)
                    OR EXISTS (
                        SELECT 1 FROM public.notification_user_state s
                        WHERE s.notification_id = l.id AND s.user_id = v_uid
                          AND s.read_at IS NOT NULL))
        END
    )
    SELECT x.key, x.type, x.id, x.entity_type, x.entity_id, x.entity_label, x.payload, x.priority, x.created_at
    FROM lines x
    ORDER BY CASE x.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, x.created_at DESC
    LIMIT 20;
END;
$function$;

REVOKE ALL ON FUNCTION public.notification_attention() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notification_attention() TO authenticated;

NOTIFY pgrst, 'reload schema';
