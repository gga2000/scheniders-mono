-- =============================================
-- Notification center, round 1 (thread "Make the notification center world
-- class", 7 Dec 2026). Ali picked a mix: kind buttons in the bell, a
-- «يحتاجك» strip on top, and a side drawer to see more.
--
-- Measured on shop #100012 (7 days to 7 Dec): 160 lines a day, ~3 of them
-- needing someone. The rest buried them:
--   - 273 of 285 «سلة متروكة رجعت» lines in 90 days were the buyer finishing
--     checkout within 5 minutes: the same order told twice. Only a cart that
--     sat 30+ minutes or came back after the WhatsApp reminder is news now.
--   - Every Prime delivery showed twice: the sync's status change (actor
--     Automation, 70 a week, all with a Prime parcel) and Prime's own line.
--   - The settings' «داخل التطبيق» switch was never read by the feed.
--   - The bell counted every status change, sat at 99+, and 5 of 6 accounts
--     had never cleared it. It now counts what needs someone, new orders and
--     team lines, and never the reader's own actions.
--
-- New here:
--   notification_kind(type, category)  one kind per line, for the buttons
--   notification_is_noise(...)         the two doubles above, hidden
--   notification_feed(...)             + kind, + order details for order
--                                      lines, + kind/actor/search/since
--                                      filters (the drawer)
--   notification_facets(p_since)       counts per kind and per person
--   notification_attention()           the «يحتاجك» strip: what is still
--                                      not fixed, checked live
--   notification_unread_count()        the bell's new count
--   log_cart_recovered_notification()  writes real comebacks only
--
-- Every read stays scoped to the caller's own shops (get_user_tenant_ids),
-- the per-user read/dismiss/mute state, and money lines only for people with
-- system.financials.view, exactly as before.
-- =============================================

-- ── Kinds ───────────────────────────────────────────────────────────────────
-- attention   something a person has to act on
-- new_orders  an order arrived (or a real abandoned cart came back)
-- changes     an order moved or was edited
-- delivery    courier news that needs nobody
-- team        mentions, teammates, our support team
-- money       wallet and billing news that needs nobody
-- other       the rest (reviews, store wording approved...)
-- Mirrored in apps/platform/lib/notification-kinds.ts (a test keeps the two in step).
CREATE OR REPLACE FUNCTION public.notification_kind(p_type text, p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE
SET search_path TO ''
AS $$
    SELECT CASE
        WHEN p_type IN (
            'inventory.out_of_stock', 'inventory.low_stock', 'inventory.low', 'inventory.bulk_low',
            'order.sla_breached',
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

GRANT EXECUTE ON FUNCTION public.notification_kind(text, text) TO authenticated;

-- ── Lines that repeat another line ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.notification_is_noise(
    p_type text, p_actor text, p_payload jsonb, p_entity_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
    SELECT CASE
        -- A buyer finishing checkout within minutes is not a cart coming back;
        -- the new order line already says it.
        WHEN p_type = 'customer.cart_recovered' THEN NOT EXISTS (
            SELECT 1 FROM public.abandoned_carts c
            WHERE c.id = p_entity_id
              AND (c.recovery_kind = 'after_reminder'
                   OR c.recovered_at - c.created_at >= interval '30 minutes'))
        -- The Prime sync moving a parcel to delivered: Prime's own line says it.
        WHEN p_type = 'order.status_changed'
             AND p_actor = 'Automation'
             AND p_payload ->> 'new_status' = 'delivered'
            THEN EXISTS (SELECT 1 FROM public.prime_shipments ps WHERE ps.order_id = p_entity_id)
        ELSE false
    END
$$;

REVOKE ALL ON FUNCTION public.notification_is_noise(text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;

-- Categories this user switched off «داخل التطبيق», as 'tenant:category'.
CREATE OR REPLACE FUNCTION public.notification_hidden_categories(p_uid uuid, p_tenants uuid[])
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
    SELECT coalesce(array_agg(t::text || ':' || c), '{}')
    FROM unnest(p_tenants) t,
         unnest(ARRAY['orders', 'chat', 'inventory', 'delivery', 'finance', 'customer', 'team']) c
    WHERE EXISTS (SELECT 1 FROM public.notification_prefs p WHERE p.user_id = p_uid AND p.tenant_id = t)
      AND NOT public.notification_channel_enabled(p_uid, t, c, 'in_app')
$$;

REVOKE ALL ON FUNCTION public.notification_hidden_categories(uuid, uuid[]) FROM PUBLIC, anon, authenticated;

-- ── The feed ────────────────────────────────────────────────────────────────
-- The return type changes, so the old signature goes. Old clients call with
-- (p_limit, p_before, p_filter), which the new one still takes.
DROP FUNCTION IF EXISTS public.notification_feed(integer, timestamptz, text);

CREATE FUNCTION public.notification_feed(
    p_limit  integer     DEFAULT 50,
    p_before timestamptz DEFAULT NULL,
    p_filter text        DEFAULT 'all',
    p_actor  text        DEFAULT NULL,
    p_search text        DEFAULT NULL,
    p_since  timestamptz DEFAULT NULL
)
RETURNS TABLE(
    id uuid, type text, category text, actor_name text, actor_avatar text,
    entity_type text, entity_id uuid, entity_label text, payload jsonb,
    priority text, group_key text, created_at timestamptz, is_read boolean,
    kind text,
    order_customer text, order_city text, order_total bigint,
    order_item text, order_item_qty integer, order_item_lines integer,
    order_item_image text, order_source text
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
           o.source
    FROM public.notifications n
    LEFT JOIN LATERAL (
        SELECT od.customer_name, od.city, od.price, od.items, od.source, od.phone
        FROM public.orders od
        WHERE n.entity_type = 'order' AND od.id = n.entity_id AND od.tenant_id = n.tenant_id
    ) o ON true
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

REVOKE ALL ON FUNCTION public.notification_feed(integer, timestamptz, text, text, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notification_feed(integer, timestamptz, text, text, text, timestamptz) TO authenticated;

-- ── Counts per kind and per person ─────────────────────────────────────────
-- The bell's buttons show each kind's unread count; the drawer's side list
-- shows how many lines each kind and each person has since p_since. The
-- newest 5,000 lines at most, so a shop nobody has read in months still
-- answers quickly (the buttons show 99+ well before that).
CREATE OR REPLACE FUNCTION public.notification_facets(p_since timestamptz DEFAULT NULL)
RETURNS TABLE(facet text, key text, total integer, unread integer, amount bigint)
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
    v_money   UUID[];
    v_since   TIMESTAMPTZ := coalesce(p_since, now() - interval '90 days');
BEGIN
    IF v_uid IS NULL THEN RETURN; END IF;

    SELECT array_agg(t) INTO v_tenants FROM public.get_user_tenant_ids() t;
    IF v_tenants IS NULL THEN RETURN; END IF;

    -- The new orders' total is sales money: only for people who may see it.
    SELECT coalesce(array_agg(t), '{}') INTO v_money
    FROM unnest(v_tenants) t
    WHERE public.has_tenant_permission(t, 'system.financials.view');

    SELECT f.cleared_before, f.read_before INTO v_cleared, v_read
    FROM public.notification_feed_state f WHERE f.user_id = v_uid;

    v_off := public.notification_hidden_categories(v_uid, v_tenants);

    RETURN QUERY
    WITH visible AS (
        SELECT n.id, n.type, n.category, n.actor_name, n.entity_type, n.entity_id, n.tenant_id,
               public.notification_kind(n.type, n.category) AS kind,
               NOT (
                   (v_read IS NOT NULL AND n.created_at <= v_read)
                   OR EXISTS (
                       SELECT 1 FROM public.notification_user_state s
                       WHERE s.notification_id = n.id AND s.user_id = v_uid
                         AND s.read_at IS NOT NULL)
               ) AS unread
        FROM public.notifications n
        WHERE n.tenant_id = ANY (v_tenants)
          AND (n.audience = 'tenant' OR n.recipient_id = v_uid)
          AND (n.category <> 'finance' OR public.has_tenant_permission(n.tenant_id, 'system.financials.view'))
          AND (v_cleared IS NULL OR n.created_at > v_cleared)
          AND n.created_at >= v_since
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
        ORDER BY n.created_at DESC
        LIMIT 5000
    )
    SELECT 'kind'::text, v.kind, count(*)::integer, (count(*) FILTER (WHERE v.unread))::integer,
           round(sum(od.price) FILTER (WHERE v.unread AND v.type = 'order.created'
                                         AND v.tenant_id = ANY (v_money)))::bigint
    FROM visible v
    LEFT JOIN public.orders od
           ON v.type = 'order.created' AND v.unread
          AND od.id = v.entity_id AND od.tenant_id = v.tenant_id
    GROUP BY v.kind
    UNION ALL
    SELECT 'actor'::text, v.actor_name, count(*)::integer, (count(*) FILTER (WHERE v.unread))::integer, NULL::bigint
    FROM visible v
    WHERE v.actor_name IS NOT NULL AND v.kind IN ('new_orders', 'changes')
    GROUP BY v.actor_name;
END;
$function$;

REVOKE ALL ON FUNCTION public.notification_facets(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notification_facets(timestamptz) TO authenticated;

-- ── «يحتاجك»: what still needs someone ─────────────────────────────────────
-- Each line leaves when the thing is fixed, not when it is read:
--   orders.waiting   new orders 2-24 h old nobody touched (counted now)
--   inventory.*      the product is still at or below its line
--   prime flags      the parcel is still out and nobody checked it since
--   wallet lines     the balance is still at or below its threshold
--   the rest         until the reader opens or hides it (7 days at most)
-- Only for the shop the reader has open.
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
                  SELECT 1 FROM public.notification_user_state s
                  WHERE s.notification_id = n.id AND s.user_id = v_uid
                    AND s.dismissed_at IS NOT NULL)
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
        WHERE CASE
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

-- ── The bell's number ───────────────────────────────────────────────────────
-- Unread lines that need someone, new orders and team lines; never the
-- reader's own actions, never a line the feed hides. Status changes no longer
-- count (they were 2 of every 3 lines and kept the bell at 99+), so the
-- per-hour folding is gone with them. Keep in step with
-- apps/platform/lib/notification-kinds.ts (countsOnBell).
CREATE OR REPLACE FUNCTION public.notification_unread_count()
RETURNS integer
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid     UUID := auth.uid();
    v_tenants UUID[];
    v_cleared TIMESTAMPTZ;
    v_read    TIMESTAMPTZ;
    v_me      TEXT;
    v_off     TEXT[];
    v_count   INTEGER;
BEGIN
    IF v_uid IS NULL THEN RETURN 0; END IF;

    SELECT array_agg(t) INTO v_tenants FROM public.get_user_tenant_ids() t;
    IF v_tenants IS NULL THEN RETURN 0; END IF;

    SELECT f.cleared_before, f.read_before INTO v_cleared, v_read
    FROM public.notification_feed_state f WHERE f.user_id = v_uid;

    SELECT nullif(btrim(up.display_name), '') INTO v_me FROM public.user_profiles up WHERE up.id = v_uid;
    v_off := public.notification_hidden_categories(v_uid, v_tenants);

    SELECT count(*) INTO v_count
    FROM (
        SELECT 1
        FROM public.notifications n
        WHERE n.tenant_id = ANY (v_tenants)
          AND (n.audience = 'tenant' OR n.recipient_id = v_uid)
          AND (n.category <> 'finance' OR public.has_tenant_permission(n.tenant_id, 'system.financials.view'))
          AND (v_cleared IS NULL OR n.created_at > v_cleared)
          AND (v_read IS NULL OR n.created_at > v_read)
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
        ORDER BY n.created_at DESC
        LIMIT 100
    ) units;

    RETURN COALESCE(v_count, 0);
END;
$function$;

-- ── Abandoned carts: only real comebacks ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.log_cart_recovered_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
    IF NEW.tenant_id IS NULL
       OR NEW.recovered_at IS NULL
       OR OLD.recovered_at IS NOT NULL THEN
        RETURN NEW;
    END IF;

    -- Finished within the half hour without a reminder: that is checkout,
    -- and the new order line already told everyone.
    IF NOT (NEW.recovery_kind = 'after_reminder'
            OR NEW.recovered_at - NEW.created_at >= interval '30 minutes') THEN
        RETURN NEW;
    END IF;

    INSERT INTO public.notifications (
        tenant_id, type, category, audience, actor_name,
        entity_type, entity_id, entity_label, payload, group_key
    ) VALUES (
        NEW.tenant_id, 'customer.cart_recovered', 'customer', 'tenant', 'Automation',
        'cart', NEW.id, NULL,
        jsonb_build_object(
            'subtotal', NEW.subtotal_iqd,
            'customer', nullif(btrim(coalesce(NEW.customer_name, '')), ''),
            'after_reminder', NEW.recovery_kind = 'after_reminder',
            'waited_minutes', floor(extract(epoch FROM NEW.recovered_at - NEW.created_at) / 60)::integer
        ),
        'cart:' || NEW.id::text
    );

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.log_cart_recovered_notification() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
