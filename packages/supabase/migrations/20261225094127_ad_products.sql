-- Which product each Meta ad sells, and the most one order of that product may
-- cost in ads before it loses money (/ads).
--
-- One row per ad, ad set or campaign the shop named; the closest one wins, so
-- a campaign's product covers every ad under it that has none of its own.
-- product_id null: the ad sells the whole store. Fermi only reads the ads; the
-- row changes nothing in Meta.
--
-- Money data like the spend itself: only the shop's admins read it, and it is
-- written through link_ads. Rollback: DROP TABLE public.ad_products and the
-- two functions.

CREATE TABLE public.ad_products (
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    meta_id    text NOT NULL CHECK (meta_id ~ '^[0-9]{1,30}$'),
    level      text NOT NULL CHECK (level IN ('campaign', 'adset', 'ad')),
    product_id uuid REFERENCES public.products(id) ON DELETE CASCADE,
    set_by     uuid,
    set_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, meta_id)
);

CREATE INDEX ad_products_product_idx ON public.ad_products (product_id);

ALTER TABLE public.ad_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY ad_products_admin_read ON public.ad_products
    FOR SELECT TO authenticated
    USING (public.is_tenant_admin(tenant_id));

REVOKE ALL ON public.ad_products FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ad_products TO authenticated;
GRANT ALL ON public.ad_products TO service_role;

-- p_links: [{"id": "<Meta id>", "sells": "product" | "store" | "nothing", "product_id": "<uuid>"}]
-- «nothing» takes the link away. Naming a campaign or an ad set clears what was
-- named under it: the merchant just said what all of it sells.
CREATE OR REPLACE FUNCTION public.link_ads(p_tenant_id uuid, p_links jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    r       record;
    v_level text;
    v_done  integer := 0;
BEGIN
    IF p_tenant_id IS NULL OR NOT public.is_tenant_admin(p_tenant_id) THEN
        RAISE EXCEPTION 'not an admin of this shop' USING ERRCODE = '42501';
    END IF;
    PERFORM public.require_plan_feature(p_tenant_id, 'ads.meta');
    IF p_links IS NULL OR jsonb_typeof(p_links) <> 'array' OR jsonb_array_length(p_links) NOT BETWEEN 1 AND 200 THEN
        RAISE EXCEPTION 'bad links' USING ERRCODE = '22023';
    END IF;

    FOR r IN SELECT x.id, x.sells, x.product_id
               FROM jsonb_to_recordset(p_links) AS x(id text, sells text, product_id uuid)
    LOOP
        -- Meta ids are unique across campaigns, ad sets and ads.
        SELECT m.level INTO v_level
          FROM (SELECT 'ad' AS level FROM public.ad_insights_daily a WHERE a.tenant_id = p_tenant_id AND a.ad_id = r.id
                UNION ALL
                SELECT 'adset' FROM public.ad_insights_daily a WHERE a.tenant_id = p_tenant_id AND a.adset_id = r.id
                UNION ALL
                SELECT 'campaign' FROM public.ad_spend_daily s WHERE s.tenant_id = p_tenant_id AND s.campaign_id = r.id) m
         LIMIT 1;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'unknown ad' USING ERRCODE = 'P0002';
        END IF;

        IF r.sells = 'nothing' THEN
            DELETE FROM public.ad_products WHERE tenant_id = p_tenant_id AND meta_id = r.id;
            v_done := v_done + 1;
            CONTINUE;
        END IF;
        IF r.sells IS NULL OR r.sells NOT IN ('product', 'store') OR (r.sells = 'product') <> (r.product_id IS NOT NULL) THEN
            RAISE EXCEPTION 'bad links' USING ERRCODE = '22023';
        END IF;
        IF r.sells = 'product' AND NOT EXISTS (
            SELECT 1 FROM public.products p
             WHERE p.id = r.product_id AND p.tenant_id = p_tenant_id AND NOT coalesce(p.is_supply, false)) THEN
            RAISE EXCEPTION 'product not found' USING ERRCODE = 'P0002';
        END IF;

        INSERT INTO public.ad_products AS ap (tenant_id, meta_id, level, product_id, set_by)
        VALUES (p_tenant_id, r.id, v_level, r.product_id, auth.uid())
        ON CONFLICT (tenant_id, meta_id)
        DO UPDATE SET level = excluded.level, product_id = excluded.product_id, set_by = excluded.set_by, set_at = now();

        IF v_level <> 'ad' THEN
            DELETE FROM public.ad_products ap
             WHERE ap.tenant_id = p_tenant_id
               AND ap.meta_id <> r.id
               AND ap.meta_id IN (
                    SELECT u.id
                      FROM public.ad_insights_daily a
                     CROSS JOIN LATERAL (VALUES (a.ad_id), (a.adset_id)) AS u(id)
                     WHERE a.tenant_id = p_tenant_id
                       AND CASE v_level WHEN 'campaign' THEN a.campaign_id = r.id ELSE a.adset_id = r.id END);
        END IF;
        v_done := v_done + 1;
    END LOOP;
    RETURN v_done;
END;
$function$;
REVOKE ALL ON FUNCTION public.link_ads(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_ads(uuid, jsonb) TO authenticated;

-- How the orders that held each product ended and what the shop kept from them
-- before ads, plus one row with product_id null for the whole store. The most
-- an order may cost in ads is what was kept spread over all that ended: the
-- paid ones carry the refused, the cancelled and the ones nobody answered
-- (lib/ads-products.ts adLimit). uncosted = paid, but its cost was never typed.
--
-- Money by offer_result_money, the same as the offer results. Three months of
-- orders, leaving out the last week: there the cancelled have ended and the
-- delivered have not, which would make every product look worse than it is.
-- An ad brings people to the store, and an order a teammate typed in was
-- already agreed on, so store orders decide alone once there are ten.
CREATE OR REPLACE FUNCTION public.product_ad_limits(p_tenant_id uuid, p_product_ids uuid[])
RETURNS TABLE(product_id uuid, ended bigint, paid bigint, refused bigint, cancelled bigint, uncosted bigint, kept numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_from timestamptz := now() - interval '97 days';
    v_to   timestamptz := now() - interval '7 days';
BEGIN
    IF p_tenant_id IS NULL OR NOT public.is_tenant_admin(p_tenant_id) THEN
        RAISE EXCEPTION 'not an admin of this shop' USING ERRCODE = '42501';
    END IF;
    IF p_product_ids IS NULL OR cardinality(p_product_ids) > 200 THEN
        RAISE EXCEPTION 'bad products' USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    WITH money AS MATERIALIZED (
        SELECT m.order_id, m.from_store, m.outcome, m.kept, m.cost_missing
          FROM public.offer_result_money(p_tenant_id, v_from, v_to) m
         WHERE m.outcome <> 'open'
    ),
    held AS (
        SELECT DISTINCT m.order_id, l.item ->> 'product_id' AS pid
          FROM money m
          JOIN public.orders o ON o.id = m.order_id
         CROSS JOIN LATERAL jsonb_array_elements(
              CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END) AS l(item)
         WHERE jsonb_typeof(l.item) = 'object'
    ),
    asked AS (
        SELECT NULL::uuid AS pid, m.* FROM money m
        UNION ALL
        SELECT x.id, m.*
          FROM (SELECT DISTINCT unnest(p_product_ids) AS id) x
          JOIN held h ON h.pid = x.id::text
          JOIN money m ON m.order_id = h.order_id
    ),
    basis AS (
        SELECT a.*, count(*) FILTER (WHERE a.from_store) OVER (PARTITION BY a.pid) >= 10 AS store_only
          FROM asked a
    )
    SELECT b.pid,
           count(*),
           count(*) FILTER (WHERE b.outcome = 'delivered'),
           count(*) FILTER (WHERE b.outcome = 'returned'),
           count(*) FILTER (WHERE b.outcome = 'cancelled'),
           count(*) FILTER (WHERE b.cost_missing),
           coalesce(sum(b.kept), 0)
      FROM basis b
     WHERE b.from_store OR NOT b.store_only
     GROUP BY b.pid;
END;
$function$;
REVOKE ALL ON FUNCTION public.product_ad_limits(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.product_ad_limits(uuid, uuid[]) TO authenticated;
