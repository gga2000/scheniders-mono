-- Offers phase 2, audit round 3 (PR 1831).
-- 1. offer_insights sums an order's pieces of one product over all its lines
--    (it kept one line before), so «اخذوا 2 أو أكثر» counts two options of
--    one product, and lines with different quantities, right.
-- 2. ladder_cost_check: a quantity offer («قطعتين بأقل») is checked against
--    the product's cost on the server, also for members who may not see cost
--    (cost columns are hidden from them). Answers only ok / below_cost /
--    cost_missing, never the cost. Same rules as the offer guard: a cost of 0
--    is "not on file"; the highest cost among the product and its options on
--    sale counts (a ladder prices every option the same).

CREATE OR REPLACE FUNCTION public.offer_insights(_tenant_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
    WITH o AS (
        SELECT o.id, public.normalize_phone(o.phone) AS phone, o.created_at, o.items
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id
           AND o.created_at > now() - interval '90 days'
           AND o.deleted_at IS NULL
           AND NOT coalesce(o.is_test, false)
           AND NOT coalesce(o.guide_practice, false)
           AND NOT coalesce(o.is_return, false)
           AND NOT coalesce(o.is_replacement, false)
           -- Real orders only: alive or gone through. Abandoned checkouts,
           -- cancelled, refused, unanswered and refund orders are not demand.
           AND o.status IN ('new', 'contacted', 'confirmed', 'in_transit', 'delivered', 'completed')
           AND jsonb_typeof(o.items) = 'array'
    ),
    l AS (
        -- Paid lines only: a line some offer added is not a sign of demand.
        -- One row per order and product; its pieces are summed over every
        -- line of it (two options of one product are 2 pieces).
        SELECT o.id AS order_id, o.phone, o.created_at,
               (e->>'product_id')::uuid AS product_id,
               sum(CASE WHEN jsonb_typeof(e->'quantity') = 'number'
                        THEN greatest((e->>'quantity')::numeric, 1)::int ELSE 1 END)::int AS qty
          FROM o, jsonb_array_elements(o.items) e
         WHERE jsonb_typeof(e) = 'object'
           AND e->>'product_id' ~ '^[0-9a-f-]{36}$'
           AND jsonb_typeof(e->'price') = 'number' AND (e->>'price')::numeric > 0
           AND NOT (e ? 'offer' OR e ? 'added_after_order')
         GROUP BY o.id, o.phone, o.created_at, (e->>'product_id')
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

CREATE OR REPLACE FUNCTION public.ladder_cost_check(_product_id uuid, _unit_price numeric)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_tenant uuid;
    v_cost numeric;
BEGIN
    SELECT p.tenant_id INTO v_tenant FROM public.products p WHERE p.id = _product_id;
    IF v_tenant IS NULL OR NOT public.has_tenant_permission(v_tenant, 'products.edit') THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    SELECT max(c) INTO v_cost
      FROM (
        SELECT NULLIF(p.cost, 0) AS c FROM public.products p WHERE p.id = _product_id AND p.tenant_id = v_tenant
        UNION ALL
        SELECT NULLIF(v.cost, 0) FROM public.product_variants v
         WHERE v.product_id = _product_id AND v.is_enabled IS DISTINCT FROM false
      ) costs;
    IF v_cost IS NULL THEN
        RETURN 'cost_missing';
    END IF;
    IF _unit_price IS NOT NULL AND _unit_price < v_cost THEN
        RETURN 'below_cost';
    END IF;
    RETURN 'ok';
END;
$function$;

REVOKE ALL ON FUNCTION public.ladder_cost_check(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ladder_cost_check(uuid, numeric) TO authenticated;
