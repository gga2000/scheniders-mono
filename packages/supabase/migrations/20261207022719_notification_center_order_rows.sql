-- =============================================
-- Notification center, round 2 (7 Dec 2026): every order line says which
-- order and what changed.
--
-- Measured on shop #100012, 7 days: 16 «الطلب #… تحدّث» lines said nothing
-- about the change although order_events held it (77 edits); 367 of 621
-- status lines were about orders that moved on since; 5 of 18 active members
-- cannot open orders yet saw customer names and totals in the bell.
--
-- 1. notification_feed returns order_status (where the order is now) and,
--    for order.updated, order_edit: the order_events 'edit' row written in
--    the same statement (same now(), so matched on order and time, 2 s
--    slack), as {by, fields:[{f, old, new}]}.
-- 2. Order details (customer, city, total, items, status, edit) and the
--    customer/city in a line's payload are returned only for shops where the
--    reader has orders.view; search by customer or phone likewise. Everyone
--    else still gets the line with the order number. Same mask on the
--    «يحتاجك» strip's parcel lines.
-- 3. log_order_update_notifications: an order.updated line is also written
--    when a person (not automation) changes the address, governorate, city,
--    second phone, price, delivery fee or discount. Name, phone and products
--    stay as before, from anyone.
-- =============================================

DROP FUNCTION IF EXISTS public.notification_feed(integer, timestamptz, text, text, text, timestamptz, boolean);

CREATE FUNCTION public.notification_feed(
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
    v_orders  UUID[];
    v_cleared TIMESTAMPTZ;
    v_read    TIMESTAMPTZ;
    v_off     TEXT[];
    v_search  TEXT := nullif(lower(btrim(coalesce(p_search, ''))), '');
    v_digits  TEXT;
BEGIN
    IF v_uid IS NULL THEN RETURN; END IF;

    SELECT array_agg(t) INTO v_tenants FROM public.get_user_tenant_ids() t;
    IF v_tenants IS NULL THEN RETURN; END IF;

    -- Shops where this reader may open orders: only there do lines name the customer.
    SELECT coalesce(array_agg(t), '{}') INTO v_orders
    FROM unnest(v_tenants) t
    WHERE public.has_tenant_permission(t, 'orders.view');

    SELECT f.cleared_before, f.read_before INTO v_cleared, v_read
    FROM public.notification_feed_state f WHERE f.user_id = v_uid;

    v_off := public.notification_hidden_categories(v_uid, v_tenants);
    v_digits := nullif(regexp_replace(coalesce(v_search, ''), '[^0-9]', '', 'g'), '');

    RETURN QUERY
    SELECT n.id, n.type, n.category, n.actor_name, n.actor_avatar,
           n.entity_type, n.entity_id, n.entity_label, pl.payload,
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
    CROSS JOIN LATERAL (
        SELECT n.tenant_id = ANY (v_orders) AS ok
    ) can
    CROSS JOIN LATERAL (
        SELECT CASE WHEN can.ok THEN n.payload ELSE n.payload - ARRAY['customer', 'city'] END AS payload
    ) pl
    LEFT JOIN LATERAL (
        SELECT od.customer_name, od.city, od.price, od.items, od.source, od.phone, od.status
        FROM public.orders od
        WHERE can.ok AND n.entity_type = 'order' AND od.id = n.entity_id AND od.tenant_id = n.tenant_id
    ) o ON true
    LEFT JOIN LATERAL (
        -- The edit this line is about: log_order_events writes it in the same statement.
        SELECT jsonb_build_object('by', e.actor_name, 'fields', e.data -> 'fields') AS edit
        FROM public.order_events e
        WHERE can.ok AND n.type = 'order.updated'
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
         OR strpos(lower(coalesce(pl.payload ->> 'customer', '')), v_search) > 0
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
    v_orders BOOLEAN;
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
    v_orders := public.has_tenant_permission(v_tenant, 'orders.view');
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
               (CASE WHEN p.id IS NOT NULL THEN l.payload || jsonb_build_object('stock', p.stock_quantity)
                     ELSE l.payload END)
               -- Who a parcel is for, only to people who may open orders.
               - CASE WHEN v_orders THEN '{}'::text[] ELSE ARRAY['customer', 'city'] END,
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

-- Order lines also for a person's hand changes to where it goes and what it
-- costs. As live (20260911220000) apart from the order.updated condition.
CREATE OR REPLACE FUNCTION public.log_order_update_notifications()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    -- Above this many status changes in one statement, the feed gets a summary.
    BULK_THRESHOLD CONSTANT INTEGER := 5;
    v_uid     UUID;
    v_name    TEXT;
    v_avatar  TEXT;
    v_changed INTEGER;
BEGIN
    -- The acting person, if there is a session. Never read
    -- last_status_changed_by_name here: update_order_last_actor writes it ~0.4s
    -- LATER, so during this statement it still holds the PREVIOUS actor.
    v_uid := auth.uid();
    IF v_uid IS NOT NULL THEN
        SELECT up.display_name, up.avatar_url INTO v_name, v_avatar
        FROM public.user_profiles up WHERE up.id = v_uid;
    END IF;
    IF v_name IS NULL OR btrim(v_name) = '' THEN
        v_name := 'Automation';
        v_avatar := NULL;
    END IF;

    SELECT count(*) INTO v_changed
    FROM new_rows n
    JOIN old_rows o ON o.id = n.id
    WHERE n.tenant_id IS NOT NULL AND o.status IS DISTINCT FROM n.status;

    IF v_changed > BULK_THRESHOLD THEN
        -- One entry per (tenant, destination status) rather than per order.
        INSERT INTO public.notifications (
            tenant_id, type, category, audience, actor_name, actor_avatar,
            entity_type, entity_id, entity_label, payload, group_key
        )
        SELECT n.tenant_id, 'order.bulk_status_changed', 'orders', 'tenant',
               v_name, v_avatar, NULL, NULL, NULL,
               jsonb_build_object('count', count(*), 'new_status', n.status),
               'bulk:' || txid_current()::text || ':' || n.status
        FROM new_rows n
        JOIN old_rows o ON o.id = n.id
        WHERE n.tenant_id IS NOT NULL AND o.status IS DISTINCT FROM n.status
        GROUP BY n.tenant_id, n.status;

        RETURN NULL;
    END IF;

    INSERT INTO public.notifications (
        tenant_id, type, category, audience, actor_name, actor_avatar,
        entity_type, entity_id, entity_label, payload, group_key
    )
    SELECT n.tenant_id, 'order.status_changed', 'orders', 'tenant',
           v_name, v_avatar, 'order', n.id, '#' || n.order_id,
           jsonb_build_object('old_status', o.status, 'new_status', n.status),
           'order:' || n.id::text
    FROM new_rows n
    JOIN old_rows o ON o.id = n.id
    WHERE n.tenant_id IS NOT NULL AND o.status IS DISTINCT FROM n.status;

    -- A meaningful edit that was not a status change. What changed is read
    -- from order_events (same statement) when the line is shown.
    INSERT INTO public.notifications (
        tenant_id, type, category, audience, actor_name, actor_avatar,
        entity_type, entity_id, entity_label, payload, group_key
    )
    SELECT n.tenant_id, 'order.updated', 'orders', 'tenant',
           v_name, v_avatar, 'order', n.id, '#' || n.order_id,
           '{}'::jsonb, 'order:' || n.id::text
    FROM new_rows n
    JOIN old_rows o ON o.id = n.id
    WHERE n.tenant_id IS NOT NULL
      AND o.status IS NOT DISTINCT FROM n.status
      AND (o.customer_name IS DISTINCT FROM n.customer_name
           OR o.phone IS DISTINCT FROM n.phone
           OR o.items::TEXT IS DISTINCT FROM n.items::TEXT
           -- A person's hand edits only: automation re-prices (Prime fees,
           -- the post-purchase add-on's price) are not news on their own.
           OR (v_uid IS NOT NULL AND (
                  o.address_details IS DISTINCT FROM n.address_details
               OR o.governorate_code IS DISTINCT FROM n.governorate_code
               OR o.city IS DISTINCT FROM n.city
               OR o.secondary_phone IS DISTINCT FROM n.secondary_phone
               OR o.price IS DISTINCT FROM n.price
               OR coalesce(o.delivery_fee, 0) IS DISTINCT FROM coalesce(n.delivery_fee, 0)
               OR coalesce(o.discount_amount, 0) IS DISTINCT FROM coalesce(n.discount_amount, 0))));

    RETURN NULL;
END;
$function$;

NOTIFY pgrst, 'reload schema';
