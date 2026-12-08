-- =====================================================================
-- Offers phase 2: dates, quantity offers and «فيرمي لاحظ» suggestions
-- =====================================================================
--   1. post_purchase_offers / product_order_bumps get starts_at and ends_at
--      (null = from now / no end). An offer counts only inside its dates:
--      the storefront filters with @scheniders/shared offerInDates, the
--      confirm helper with offer_in_dates below. anon reads both columns
--      of product_order_bumps (the store page picks add-ons with the
--      public key).
--   2. offer_suggestion_dismissals: «مو هسه» on a suggestion hides it for
--      the shop until `until`. Members read, products.edit writes.
--   3. offer_insights(_tenant_id): the shop's own last 90 days, for the
--      Offers page: customers who ordered A then B within 30 days, products
--      ordered together, and per product how many orders took 2 or more
--      pieces (last 30 days). SECURITY INVOKER: orders RLS applies, so a
--      member who cannot read orders gets nothing.
-- =====================================================================

-- 1. Dates ------------------------------------------------------------------
ALTER TABLE public.post_purchase_offers
    ADD COLUMN IF NOT EXISTS starts_at timestamptz,
    ADD COLUMN IF NOT EXISTS ends_at timestamptz;
ALTER TABLE public.product_order_bumps
    ADD COLUMN IF NOT EXISTS starts_at timestamptz,
    ADD COLUMN IF NOT EXISTS ends_at timestamptz;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_purchase_offers_dates_order') THEN
        ALTER TABLE public.post_purchase_offers
            ADD CONSTRAINT post_purchase_offers_dates_order
            CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_order_bumps_dates_order') THEN
        ALTER TABLE public.product_order_bumps
            ADD CONSTRAINT product_order_bumps_dates_order
            CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at);
    END IF;
END $$;

GRANT SELECT (starts_at, ends_at) ON public.product_order_bumps TO anon;

-- True while now() is inside an offer's dates (null = open on that side).
CREATE OR REPLACE FUNCTION public.offer_in_dates(p_starts_at timestamptz, p_ends_at timestamptz)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $function$
    SELECT (p_starts_at IS NULL OR p_starts_at <= now()) AND (p_ends_at IS NULL OR p_ends_at > now());
$function$;

-- The confirm helper offers only what is inside its dates (phase 1 body,
-- plus offer_in_dates on both sources).
CREATE OR REPLACE FUNCTION public.confirm_helper_offer(
    _order public.orders,
    _source text,
    _offer_id uuid
)
RETURNS TABLE (product_id uuid, price integer, offer_name text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_ordered uuid[];
    v_paid uuid[];
    v_pid uuid;
    v_price numeric;
    v_pct numeric;
    v_name text;
    v_base numeric;
    v_tier numeric;
    v_is_deal boolean := _source = 'deal';
BEGIN
    IF _source IS NULL OR _source NOT IN ('deal', 'bump') THEN
        RAISE EXCEPTION 'offer_not_available' USING ERRCODE = 'P0001';
    END IF;

    SELECT coalesce(array_agg(DISTINCT (e->>'product_id')::uuid) FILTER (WHERE e->>'product_id' ~ '^[0-9a-f-]{36}$'), '{}'),
           coalesce(array_agg(DISTINCT (e->>'product_id')::uuid)
                        FILTER (WHERE e->>'product_id' ~ '^[0-9a-f-]{36}$' AND jsonb_typeof(e->'price') = 'number' AND (e->>'price')::numeric > 0), '{}')
      INTO v_ordered, v_paid
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_order.items) = 'array' THEN _order.items ELSE '[]'::jsonb END) e;

    IF v_is_deal THEN
        SELECT d.offer_product_id, d.offer_price, d.name
          INTO v_pid, v_price, v_name
          FROM public.post_purchase_offers d
         WHERE d.id = _offer_id
           AND d.tenant_id = _order.tenant_id
           AND d.is_active
           AND public.offer_in_dates(d.starts_at, d.ends_at)
           AND cardinality(v_paid) > 0
           AND (
                (cardinality(d.trigger_product_ids) = 0 AND cardinality(d.trigger_category_ids) = 0)
             OR d.trigger_product_ids && v_paid
             OR EXISTS (SELECT 1 FROM public.products p
                         WHERE p.tenant_id = _order.tenant_id AND p.id = ANY (v_paid)
                           AND p.category_id = ANY (d.trigger_category_ids))
             OR EXISTS (SELECT 1 FROM public.product_categories pc
                         WHERE pc.tenant_id = _order.tenant_id AND pc.product_id = ANY (v_paid)
                           AND pc.category_id = ANY (d.trigger_category_ids)));
    ELSE
        SELECT b.bump_product_id, b.fixed_price, b.discount_percentage, NULL::text
          INTO v_pid, v_price, v_pct, v_name
          FROM public.product_order_bumps b
         WHERE b.id = _offer_id
           AND b.tenant_id = _order.tenant_id
           AND b.is_active
           AND public.offer_in_dates(b.starts_at, b.ends_at)
           AND b.product_id = ANY (v_paid);
    END IF;
    IF v_pid IS NULL OR v_pid = ANY (v_ordered) THEN
        RAISE EXCEPTION 'offer_not_available' USING ERRCODE = 'P0001';
    END IF;

    -- Sellable as one plain unit, the storefront's own bar: live, visible,
    -- not sold by size or colour, not switched out of stock.
    -- One unit at its own quantity tier, as the storefront prices it
    -- (resolveTierPrice: the matching tier with the highest minimum, never
    -- above the listed price).
    SELECT coalesce(p.website_price, p.price),
           (SELECT round(t.price) FROM public.product_tiered_pricing t
             WHERE t.product_id = p.id AND t.tenant_id = p.tenant_id
               AND t.min_quantity <= 1 AND (t.max_quantity IS NULL OR t.max_quantity >= 1)
               AND t.price >= 0
             ORDER BY t.min_quantity DESC
             LIMIT 1),
           coalesce(nullif(btrim(p.short_name), ''), p.name)
      INTO v_base, v_tier, offer_name
      FROM public.products p
     WHERE p.id = v_pid
       AND p.tenant_id = _order.tenant_id
       AND p.is_visible
       AND p.status = 'active'
       AND NOT p.is_archived
       AND p.is_supply IS NOT TRUE
       AND NOT coalesce(p.storefront_sold_out, false)
       AND (p.storefront_stock IS NULL OR p.storefront_stock > 0)
       AND NOT EXISTS (SELECT 1 FROM public.product_variants v
                        WHERE v.product_id = p.id AND v.is_enabled IS DISTINCT FROM false);
    IF NOT FOUND OR coalesce(v_base, 0) <= 0 THEN
        RAISE EXCEPTION 'offer_not_available' USING ERRCODE = 'P0001';
    END IF;
    IF v_tier IS NOT NULL THEN
        v_base := least(v_base, v_tier);
    END IF;

    IF NOT v_is_deal AND v_price IS NULL THEN
        v_price := round(v_base * (1 - least(100, greatest(0, coalesce(v_pct, 0))) / 100));
    END IF;
    v_price := round(v_price);
    -- A deal is only a deal below today's price; an add-on never costs more.
    IF v_price <= 0 OR (v_is_deal AND v_price >= v_base) OR v_price > v_base THEN
        RAISE EXCEPTION 'offer_not_available' USING ERRCODE = 'P0001';
    END IF;

    product_id := v_pid;
    price := v_price::integer;
    offer_name := coalesce(nullif(btrim(v_name), ''), offer_name);
    RETURN NEXT;
END;
$function$;

-- 2. Dismissed suggestions -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.offer_suggestion_dismissals (
    tenant_id      uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    suggestion_key text NOT NULL CHECK (char_length(suggestion_key) BETWEEN 1 AND 200),
    until          timestamptz NOT NULL,
    dismissed_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
    created_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, suggestion_key)
);

ALTER TABLE public.offer_suggestion_dismissals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "offer_suggestion_dismissals_select" ON public.offer_suggestion_dismissals;
DROP POLICY IF EXISTS "offer_suggestion_dismissals_insert" ON public.offer_suggestion_dismissals;
DROP POLICY IF EXISTS "offer_suggestion_dismissals_update" ON public.offer_suggestion_dismissals;
CREATE POLICY "offer_suggestion_dismissals_select" ON public.offer_suggestion_dismissals
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY "offer_suggestion_dismissals_insert" ON public.offer_suggestion_dismissals
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
CREATE POLICY "offer_suggestion_dismissals_update" ON public.offer_suggestion_dismissals
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));

REVOKE ALL ON public.offer_suggestion_dismissals FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.offer_suggestion_dismissals TO authenticated;
GRANT ALL ON public.offer_suggestion_dismissals TO service_role;

-- 3. What the shop's own orders say ------------------------------------------------
CREATE OR REPLACE FUNCTION public.offer_insights(_tenant_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
    WITH o AS (
        SELECT o.id, o.phone, o.created_at, o.items
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id
           AND o.created_at > now() - interval '90 days'
           AND o.deleted_at IS NULL
           AND NOT coalesce(o.is_test, false)
           AND NOT coalesce(o.guide_practice, false)
           AND NOT coalesce(o.is_return, false)
           AND NOT coalesce(o.is_replacement, false)
           AND o.status <> 'cancelled'
           AND jsonb_typeof(o.items) = 'array'
    ),
    l AS (
        -- Paid lines only: a line some offer added is not a sign of demand.
        SELECT DISTINCT ON (o.id, (e->>'product_id'))
               o.id AS order_id, o.phone, o.created_at,
               (e->>'product_id')::uuid AS product_id,
               greatest(coalesce((e->>'quantity')::numeric, 1), 1)::int AS qty
          FROM o, jsonb_array_elements(o.items) e
         WHERE jsonb_typeof(e) = 'object'
           AND e->>'product_id' ~ '^[0-9a-f-]{36}$'
           AND jsonb_typeof(e->'price') = 'number' AND (e->>'price')::numeric > 0
           AND NOT (e ? 'offer' OR e ? 'added_after_order')
         ORDER BY o.id, (e->>'product_id')
    ),
    -- Pairs are formed inside one customer's (or one order's) own lines,
    -- never by joining the whole list to itself.
    by_phone AS (
        SELECT l.phone,
               array_agg(l.product_id ORDER BY l.created_at, l.order_id) AS ps,
               array_agg(l.created_at ORDER BY l.created_at, l.order_id) AS ts,
               array_agg(l.order_id ORDER BY l.created_at, l.order_id) AS os
          FROM l
         WHERE l.phone IS NOT NULL AND btrim(l.phone) <> ''
         GROUP BY l.phone
        HAVING count(DISTINCT l.order_id) > 1
    ),
    later AS (
        SELECT p.ps[i] AS from_id, p.ps[j] AS to_id, count(DISTINCT p.phone)::int AS customers
          FROM by_phone p,
               generate_subscripts(p.ps, 1) i,
               generate_subscripts(p.ps, 1) j
         WHERE p.ts[j] > p.ts[i]
           AND p.ts[j] < p.ts[i] + interval '30 days'
           AND p.os[j] <> p.os[i]
           AND p.ps[j] <> p.ps[i]
         GROUP BY 1, 2
        HAVING count(DISTINCT p.phone) >= 2
         ORDER BY 3 DESC
         LIMIT 20
    ),
    by_order AS (
        SELECT l.order_id, array_agg(l.product_id) AS ps
          FROM l
         GROUP BY l.order_id
        HAVING count(*) > 1
    ),
    together AS (
        SELECT a AS from_id, b AS to_id, count(*)::int AS orders
          FROM by_order o, unnest(o.ps) a, unnest(o.ps) b
         WHERE a <> b
         GROUP BY 1, 2
        HAVING count(*) >= 2
         ORDER BY 3 DESC
         LIMIT 20
    ),
    qty AS (
        SELECT product_id, count(*)::int AS orders, count(*) FILTER (WHERE qty >= 2)::int AS multi
          FROM l
         WHERE created_at > now() - interval '30 days'
         GROUP BY 1
    )
    SELECT jsonb_build_object(
        'later',    coalesce((SELECT jsonb_agg(jsonb_build_object('from_id', from_id, 'to_id', to_id, 'count', customers)) FROM later), '[]'::jsonb),
        'together', coalesce((SELECT jsonb_agg(jsonb_build_object('from_id', from_id, 'to_id', to_id, 'count', orders)) FROM together), '[]'::jsonb),
        'quantity', coalesce((SELECT jsonb_agg(jsonb_build_object('product_id', product_id, 'orders', orders, 'multi', multi)) FROM qty), '[]'::jsonb)
    );
$function$;

REVOKE ALL ON FUNCTION public.offer_insights(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_insights(uuid) TO authenticated;
