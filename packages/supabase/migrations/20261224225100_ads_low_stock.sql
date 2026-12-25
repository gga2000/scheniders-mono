-- «الإعلان شغال والبضاعة تخلص»: a product whose ad is still spending while its
-- pieces run out. The line on top of /ads reads ads_low_stock; the hourly job
-- rings the shop's admins with the same answer. Needs 20261224225000 and
-- 20261224215500. Fermi only tells: it never stops an ad.
--
-- Rollback: SELECT cron.unschedule('ads-low-stock'); drop the three functions;
-- put notification_kind back from 20261224180329.

-- Products with a live ad and at most p_days of pieces left. A live ad is one
-- that spent yesterday or today (Meta's days are Baghdad days). Pieces a day:
-- the same rule as lib/products/stock-pulse.ts dailyRate. An order from the
-- supplier that lands in time keeps the product off the list.
CREATE OR REPLACE FUNCTION public.ads_low_stock_rows(p_tenant_id uuid, p_days integer DEFAULT 5)
RETURNS TABLE(product_id uuid, name text, image_url text, pieces integer, days_left integer, ad_ids text[],
              coming bigint, coming_on date)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
BEGIN
    -- Most shops stop here, before the heavier reading.
    IF NOT EXISTS (SELECT 1 FROM public.ad_products ap WHERE ap.tenant_id = p_tenant_id AND ap.product_id IS NOT NULL)
       OR NOT EXISTS (SELECT 1 FROM public.ad_insights_daily a
                       WHERE a.tenant_id = p_tenant_id AND a.spend_date >= v_today - 1 AND a.spend_iqd > 0) THEN
        RETURN;
    END IF;

    RETURN QUERY
    WITH live AS (
        SELECT DISTINCT ON (a.ad_id) a.ad_id, a.adset_id, a.campaign_id
          FROM public.ad_insights_daily a
         WHERE a.tenant_id = p_tenant_id AND a.spend_date >= v_today - 1 AND a.spend_iqd > 0
         ORDER BY a.ad_id, a.spend_date DESC
    ),
    sells AS (
        -- The closest name wins: the ad's own, then its ad set's, then its campaign's.
        SELECT l.ad_id, near.product_id AS pid
          FROM live l
         CROSS JOIN LATERAL (
              SELECT ap.product_id
                FROM public.ad_products ap
               WHERE ap.tenant_id = p_tenant_id AND ap.meta_id IN (l.ad_id, l.adset_id, l.campaign_id)
               ORDER BY CASE ap.meta_id WHEN l.ad_id THEN 1 WHEN l.adset_id THEN 2 ELSE 3 END
               LIMIT 1) near
         WHERE near.product_id IS NOT NULL
    ),
    advertised AS (
        SELECT s.pid, array_agg(s.ad_id ORDER BY s.ad_id) AS ads FROM sells s GROUP BY s.pid
    ),
    shelf AS (
        SELECT p.id, coalesce(nullif(btrim(p.short_name), ''), p.name) AS pname, p.image_url AS img, ad.ads,
               CASE WHEN v.n > 0 THEN v.free
                    ELSE coalesce(p.stock_quantity, 0) - coalesce(p.reserved_quantity, 0) END AS free
          FROM advertised ad
          JOIN public.products p ON p.id = ad.pid AND p.tenant_id = p_tenant_id
          LEFT JOIN LATERAL (
                SELECT count(*) AS n, sum(coalesce(pv.stock_quantity, 0) - coalesce(pv.reserved_quantity, 0))::integer AS free
                  FROM public.product_variants pv
                 WHERE pv.product_id = p.id AND pv.tenant_id = p_tenant_id) v ON true
         WHERE p.product_type = 'physical'
           AND NOT coalesce(p.made_to_order, false)
           AND NOT coalesce(p.is_archived, false)
           AND NOT coalesce(p.is_supply, false)
    ),
    pace AS (
        SELECT sh.*, CASE WHEN r.sold_30d > 0 AND r.shelf_30d >= 10 THEN r.sold_30d / r.shelf_30d
                          ELSE r.sold_90d / greatest(r.shelf_90d, 10) END AS a_day
          FROM shelf sh
          LEFT JOIN public.stock_pulse_rows(p_tenant_id) r ON r.product_id = sh.id AND r.variant_id IS NULL
    ),
    left_over AS (
        SELECT pc.*, CASE WHEN pc.free <= 0 THEN 0 WHEN pc.a_day > 0 THEN floor(pc.free / pc.a_day)::integer END AS days
          FROM pace pc
    )
    SELECT x.id, x.pname, x.img, greatest(x.free, 0)::integer, x.days, x.ads, coalesce(po.quantity, 0), po.expected_date
      FROM left_over x
      LEFT JOIN public.open_po_quantities(p_tenant_id) po ON po.product_id = x.id
     WHERE x.days <= p_days
       AND (x.free <= 0 OR po.expected_date IS NULL OR po.expected_date NOT BETWEEN v_today AND v_today + x.days)
     ORDER BY x.days, x.pname;
END;
$function$;
REVOKE ALL ON FUNCTION public.ads_low_stock_rows(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ads_low_stock_rows(uuid, integer) TO service_role;

-- The same for the page: ads are the admins' to see.
CREATE OR REPLACE FUNCTION public.ads_low_stock(p_tenant_id uuid)
RETURNS TABLE(product_id uuid, name text, image_url text, pieces integer, days_left integer, ad_ids text[],
              coming bigint, coming_on date)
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

-- One line to each admin per product: once in three days while it runs low,
-- and once more when the last piece is gone.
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
                   jsonb_build_object('stock', r.pieces, 'days', r.days_left),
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
