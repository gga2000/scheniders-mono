-- Offers phase 2, audit round 1 (PR 1831).
-- 1. offer_insights counts real orders only (alive or gone through), groups a
--    customer by the normalized phone, and reads a non-number quantity as 1
--    instead of failing the whole call.
-- 2. offer_suggestion_dismissals.dismissed_by is always the member who wrote
--    the row (a trigger, so an upsert by another member moves it too).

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
        SELECT DISTINCT ON (o.id, (e->>'product_id'))
               o.id AS order_id, o.phone, o.created_at,
               (e->>'product_id')::uuid AS product_id,
               CASE WHEN jsonb_typeof(e->'quantity') = 'number'
                    THEN greatest((e->>'quantity')::numeric, 1)::int ELSE 1 END AS qty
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

CREATE OR REPLACE FUNCTION public.offer_suggestion_dismissals_set_by()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
    NEW.dismissed_by := auth.uid();
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_offer_suggestion_dismissals_set_by ON public.offer_suggestion_dismissals;
CREATE TRIGGER trg_offer_suggestion_dismissals_set_by
    BEFORE INSERT OR UPDATE ON public.offer_suggestion_dismissals
    FOR EACH ROW EXECUTE FUNCTION public.offer_suggestion_dismissals_set_by();
