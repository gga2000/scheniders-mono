-- «الإعلان شغال والبضاعة تخلص»: a product whose ad is still spending while its
-- pieces run out. The line on top of /ads reads ads_low_stock; the hourly job
-- rings the shop's admins with the same answer, and the «يحتاجك» list keeps that
-- line for as long as it is true. Needs 20261225094127 (ad_products) and
-- 20261225091604 (stock_pulse_rows). Fermi only tells: it never stops an ad.
--
-- Rollback: SELECT cron.unschedule('ads-low-stock'); put notification_kind and
-- notification_attention back from 20261225071854; drop the other four.

-- The products whose ad is spending now, with those ads and what is left of
-- each. Meta's days are Baghdad days and the numbers come every five minutes:
-- once this morning's are in, an ad that spent nothing today has stopped.
-- Before eight, or when the numbers stopped coming, yesterday still counts.
--
-- free   = pieces no order holds, sizes that are switched off left out. Below
--          zero when more was ordered than counted.
-- closed = the merchant marked it sold out in the store: no order can be made.
CREATE OR REPLACE FUNCTION public.ads_live_products(p_tenant_id uuid)
RETURNS TABLE(product_id uuid, ad_ids text[], free integer, closed boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    WITH live AS (
        SELECT DISTINCT ON (a.ad_id) a.ad_id, a.adset_id, a.campaign_id
          FROM public.ad_insights_daily a
         WHERE a.tenant_id = p_tenant_id
           AND a.spend_iqd > 0
           AND a.spend_date >= (
                SELECT CASE WHEN c.last_synced_at >= (d.today + time '08:00') AT TIME ZONE 'Asia/Baghdad' THEN d.today ELSE d.today - 1 END
                  FROM (SELECT (now() AT TIME ZONE 'Asia/Baghdad')::date AS today) d
                  LEFT JOIN public.meta_ads_connections c ON c.tenant_id = p_tenant_id)
         ORDER BY a.ad_id, a.spend_date DESC
    ),
    advertised AS (
        -- The closest name wins: the ad's own, then its ad set's, then its campaign's.
        SELECT near.product_id AS pid, array_agg(l.ad_id ORDER BY l.ad_id) AS ads
          FROM live l
         CROSS JOIN LATERAL (
              SELECT ap.product_id
                FROM public.ad_products ap
               WHERE ap.tenant_id = p_tenant_id AND ap.meta_id IN (l.ad_id, l.adset_id, l.campaign_id)
               ORDER BY CASE ap.meta_id WHEN l.ad_id THEN 1 WHEN l.adset_id THEN 2 ELSE 3 END
               LIMIT 1) near
         WHERE near.product_id IS NOT NULL
         GROUP BY near.product_id
    )
    SELECT p.id, ad.ads,
           CASE WHEN v.sizes > 0 THEN coalesce(v.free, 0)
                ELSE coalesce(p.stock_quantity, 0) - coalesce(p.reserved_quantity, 0) END,
           coalesce(p.storefront_sold_out, false) OR coalesce(p.storefront_stock, 1) <= 0
      FROM advertised ad
      JOIN public.products p ON p.id = ad.pid AND p.tenant_id = p_tenant_id
      LEFT JOIN LATERAL (
            SELECT count(*) AS sizes,
                   (sum(coalesce(pv.stock_quantity, 0) - coalesce(pv.reserved_quantity, 0))
                       FILTER (WHERE pv.is_enabled IS NOT FALSE))::integer AS free
              FROM public.product_variants pv
             WHERE pv.product_id = p.id AND pv.tenant_id = p_tenant_id) v ON true
     WHERE p.product_type = 'physical'
       AND NOT coalesce(p.made_to_order, false)
       AND NOT coalesce(p.is_archived, false)
       AND NOT coalesce(p.is_supply, false)
       AND NOT coalesce(p.is_filler, false)
$function$;
REVOKE ALL ON FUNCTION public.ads_live_products(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ads_live_products(uuid) TO service_role;

-- Those with at most p_days of pieces left. Pieces a day: the same rule as
-- lib/products/stock-pulse.ts dailyRate. An order from the supplier that lands
-- in time keeps the product off the list.
--
-- The store sells on at zero, and many shops never count: a zero is taken for
-- empty only when the count was still above it in the last two weeks. What the
-- merchant marked sold out is said until its ad stops, with no pieces.
CREATE OR REPLACE FUNCTION public.ads_low_stock_rows(p_tenant_id uuid, p_days integer DEFAULT 5)
RETURNS TABLE(product_id uuid, name text, image_url text, pieces integer, closed boolean, days_left integer, ad_ids text[],
              coming bigint, coming_on date, sell_unit text, unit_step numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
BEGIN
    -- Most shops stop here, before the heavier reading.
    IF NOT EXISTS (SELECT 1 FROM public.ads_live_products(p_tenant_id)) THEN
        RETURN;
    END IF;

    RETURN QUERY
    WITH pace AS (
        SELECT l.product_id AS pid, l.ad_ids AS ads, l.free, l.closed AS shut,
               CASE WHEN r.sold_30d > 0 AND r.shelf_30d >= 10 THEN r.sold_30d / r.shelf_30d
                    ELSE r.sold_90d / greatest(r.shelf_90d, 10) END AS a_day
          FROM public.ads_live_products(p_tenant_id) l
          LEFT JOIN public.stock_pulse_rows(p_tenant_id) r ON r.product_id = l.product_id AND r.variant_id IS NULL
    ),
    left_over AS (
        SELECT pc.*,
               CASE WHEN pc.shut THEN 0
                    WHEN pc.free > 0 AND pc.a_day > 0 THEN floor(pc.free / pc.a_day)::integer
                    WHEN pc.free <= 0 AND EXISTS (
                         -- Back through the ledger: what was free before each move.
                         SELECT 1
                           FROM (SELECT pc.free - sum(g.delta_stock - g.delta_reserved) OVER (ORDER BY g.created_at DESC, g.id DESC) AS was
                                   FROM public.inventory_ledger g
                                   LEFT JOIN public.product_variants pv ON pv.id = g.variant_id
                                  WHERE g.tenant_id = p_tenant_id
                                    AND g.created_at >= now() - interval '14 days'
                                    AND coalesce(g.product_id, pv.product_id) = pc.pid
                                    AND pv.is_enabled IS NOT FALSE
                                    AND (g.variant_id IS NOT NULL) = EXISTS (SELECT 1 FROM public.product_variants s WHERE s.product_id = pc.pid)) back
                          WHERE back.was > 0) THEN 0 END AS days
          FROM pace pc
    )
    SELECT p.id, coalesce(nullif(btrim(p.short_name), ''), p.name), p.image_url,
           CASE WHEN x.shut THEN 0 ELSE greatest(x.free, 0) END, x.shut, x.days, x.ads,
           coalesce(po.quantity, 0), po.expected_date, p.sell_unit, p.unit_step
      FROM left_over x
      JOIN public.products p ON p.id = x.pid
      LEFT JOIN public.open_po_quantities(p_tenant_id) po ON po.product_id = x.pid
     WHERE x.days <= p_days
       AND (x.shut OR x.free <= 0 OR po.expected_date IS NULL OR po.expected_date NOT BETWEEN v_today AND v_today + x.days)
     ORDER BY x.days, 2;
END;
$function$;
REVOKE ALL ON FUNCTION public.ads_low_stock_rows(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ads_low_stock_rows(uuid, integer) TO service_role;

-- The same for the page: ads are the admins' to see.
CREATE OR REPLACE FUNCTION public.ads_low_stock(p_tenant_id uuid)
RETURNS TABLE(product_id uuid, name text, image_url text, pieces integer, closed boolean, days_left integer, ad_ids text[],
              coming bigint, coming_on date, sell_unit text, unit_step numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF p_tenant_id IS NULL OR NOT public.is_tenant_admin(p_tenant_id) THEN
        RAISE EXCEPTION 'not an admin of this shop' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY SELECT * FROM public.ads_low_stock_rows(p_tenant_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.ads_low_stock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ads_low_stock(uuid) TO authenticated;

-- A line in the «يحتاجك» list (lib/notification-kinds.ts keeps the same list).
CREATE OR REPLACE FUNCTION public.notification_kind(p_type text, p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE
SET search_path TO ''
AS $$
    SELECT CASE
        WHEN p_type IN (
            'inventory.out_of_stock', 'inventory.low_stock', 'inventory.low', 'inventory.bulk_low', 'inventory.ad_low_stock',
            'order.sla_breached', 'order.customer_reply', 'order.shopper_request',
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

-- «يحتاجك», as in 20261225071854, with the ad lines: one of its own beside
-- «ran out», with the pieces left now, there until the ad stops or more pieces
-- come in.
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
                        THEN 'wallet'
                        WHEN c.type = 'order.shopper_request' THEN 'asked:' || c.entity_id::text
                        WHEN c.type = 'inventory.ad_low_stock' THEN 'ad_stock:' || c.entity_id::text
                        ELSE coalesce(c.entity_id::text, c.id::text) END)
               c.*
        FROM candidates c
        ORDER BY CASE WHEN c.type IN ('finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed')
                      THEN 'wallet'
                        WHEN c.type = 'order.shopper_request' THEN 'asked:' || c.entity_id::text
                        WHEN c.type = 'inventory.ad_low_stock' THEN 'ad_stock:' || c.entity_id::text
                        ELSE coalesce(c.entity_id::text, c.id::text) END,
                 c.created_at DESC
    ),
    -- The products whose ad runs now, read only when a line asks for them.
    running AS (
        SELECT a.product_id, CASE WHEN a.closed THEN 0 ELSE greatest(a.free, 0) END AS pieces, a.closed
        FROM public.ads_live_products(v_tenant) a
        WHERE EXISTS (SELECT 1 FROM latest l WHERE l.type = 'inventory.ad_low_stock')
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
               CASE WHEN l.type = 'inventory.ad_low_stock' THEN l.payload || jsonb_build_object('stock', a.pieces, 'closed', a.closed)
                    WHEN p.id IS NOT NULL THEN l.payload || jsonb_build_object('stock', p.stock_quantity)
                    ELSE l.payload END,
               l.priority, l.created_at
        FROM latest l
        LEFT JOIN public.products p
               ON l.type LIKE 'inventory.%' AND p.id = l.entity_id AND p.tenant_id = v_tenant
        LEFT JOIN running a ON l.type = 'inventory.ad_low_stock' AND a.product_id = l.entity_id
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
            -- Until its ad stops or more pieces come in.
            WHEN l.type = 'inventory.ad_low_stock' THEN
                a.pieces <= (l.payload ->> 'stock')::integer
            WHEN l.type IN ('prime.returning', 'prime.cancelled', 'prime.price_changed', 'prime.partial') THEN
                EXISTS (
                    SELECT 1
                    FROM public.prime_shipments ps
                    JOIN public.orders o ON o.id = ps.order_id AND o.tenant_id = v_tenant
                    WHERE ps.order_id = l.entity_id
                      AND (ps.problem_checked_at IS NULL OR ps.problem_checked_at < l.created_at)
                      AND o.deleted_at IS NULL
                      AND o.status IN ('in_transit', 'suspended', 'return_pending'))
            WHEN l.type = 'order.shopper_request' THEN
                EXISTS (
                    SELECT 1
                    FROM public.order_shopper_requests r
                    JOIN public.orders o ON o.id = r.order_id
                    WHERE r.order_id = l.entity_id AND r.tenant_id = v_tenant AND r.status = 'open'
                      AND o.deleted_at IS NULL)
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

-- One line to each admin per product: once in three days while it runs low,
-- and once more when nothing is left to sell.
CREATE OR REPLACE FUNCTION public.alert_ads_low_stock()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    t      record;
    v_rows integer;
    v_sent integer := 0;
BEGIN
    FOR t IN
        SELECT DISTINCT ap.tenant_id
          FROM public.ad_products ap
          JOIN public.meta_ads_connections c ON c.tenant_id = ap.tenant_id AND c.is_active
         WHERE ap.product_id IS NOT NULL
           AND public.tenant_has_feature(ap.tenant_id, 'ads.meta')
    LOOP
        -- One shop's trouble must not keep the others from hearing.
        BEGIN
            INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, actor_name,
                                              entity_type, entity_id, entity_label, payload, priority, group_key)
            SELECT t.tenant_id, 'inventory.ad_low_stock', 'inventory', 'user', tm.user_id, 'Automation',
                   'product', r.product_id, r.name,
                   jsonb_strip_nulls(jsonb_build_object('stock', r.pieces, 'days', r.days_left, 'closed', r.closed, 'unit', r.sell_unit)),
                   CASE WHEN r.pieces = 0 THEN 'urgent' ELSE 'high' END,
                   'ad_stock:' || r.product_id::text
              FROM public.ads_low_stock_rows(t.tenant_id) r
              JOIN public.tenant_members tm ON tm.tenant_id = t.tenant_id AND tm.role = 'admin' AND tm.status = 'active'
              JOIN public.user_profiles up ON up.id = tm.user_id AND coalesce(up.is_active, true)
             WHERE NOT EXISTS (
                   SELECT 1 FROM public.notifications n
                    WHERE n.recipient_id = tm.user_id
                      AND n.tenant_id = t.tenant_id
                      AND n.type = 'inventory.ad_low_stock'
                      AND n.entity_id = r.product_id
                      AND n.created_at > now() - interval '3 days'
                      AND (r.pieces > 0 OR (n.payload ->> 'stock')::numeric = 0));
            GET DIAGNOSTICS v_rows = ROW_COUNT;
            v_sent := v_sent + v_rows;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'alert_ads_low_stock: shop % skipped: %', t.tenant_id, SQLERRM;
        END;
    END LOOP;
    RETURN v_sent;
END;
$function$;
REVOKE ALL ON FUNCTION public.alert_ads_low_stock() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.alert_ads_low_stock() TO service_role;

-- Every hour from 9:20 to 21:20 Baghdad: nobody orders stock at night.
SELECT cron.schedule('ads-low-stock', '20 6-18 * * *', 'SELECT public.alert_ads_low_stock()');
