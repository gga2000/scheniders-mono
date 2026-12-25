-- One product's own report: how its orders ended, what stays from each one,
-- its orders per day, and everything that was changed on it.
--
-- One read, member-checked. An order counts and ends by the same rules as the
-- offer results (offer_result_money): tests, refunds, replacements, stock
-- handed out and merged orders are out, and what the shop kept is the whole
-- order's: paid, less money given back, goods, courier and Fermi's charge.
-- "cancelled" there also holds the orders nobody answered; here they are apart.
--
-- What was kept, and the costs, are null for a member who may not see cost.
-- `days` starts 14 days before the period, so a change on its first day can
-- still be compared with the two weeks before it.
-- Rollback: DROP FUNCTION public.product_report(uuid, uuid, integer).

CREATE OR REPLACE FUNCTION public.product_report(p_tenant_id uuid, p_product_id uuid, p_days integer DEFAULT 90)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_cost   boolean;
    v_today  date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    v_first  date;
    v_from   timestamptz;
    v_since  timestamptz;
    v_made   timestamptz;
    v_result jsonb;
BEGIN
    IF p_tenant_id IS NULL OR NOT (p_tenant_id IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'not a member' USING ERRCODE = '42501';
    END IF;
    IF p_days IS NULL OR p_days NOT BETWEEN 7 AND 365 THEN
        RAISE EXCEPTION 'bad period' USING ERRCODE = '22023';
    END IF;
    SELECT p.created_at INTO v_made FROM public.products p WHERE p.id = p_product_id AND p.tenant_id = p_tenant_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'product not found' USING ERRCODE = 'P0002';
    END IF;
    v_cost  := public.can_see_product_cost(p_tenant_id);
    v_first := v_today - (p_days - 1);
    v_from  := v_first::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_since := v_from - interval '14 days';

    WITH money AS MATERIALIZED (
        SELECT * FROM public.offer_result_money(p_tenant_id, v_since, now())
    ),
    pieces AS MATERIALIZED (
        -- One row per order and product.
        SELECT o.id AS order_id, l.item ->> 'product_id' AS pid,
               sum(CASE WHEN jsonb_typeof(l.item -> 'quantity') = 'number'
                        THEN greatest((l.item ->> 'quantity')::numeric, 0) ELSE 1 END) AS qty
          FROM public.orders o
          JOIN money m ON m.order_id = o.id
          CROSS JOIN LATERAL jsonb_array_elements(
              CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END) AS l(item)
         WHERE o.tenant_id = p_tenant_id AND l.item ->> 'product_id' IS NOT NULL
         GROUP BY o.id, 2
    ),
    ended AS MATERIALIZED (
        SELECT pc.pid, pc.qty, m.order_id, m.created_at, m.kept, m.cost_missing,
               CASE WHEN m.outcome = 'cancelled' AND o.status = 'no_response' THEN 'no_answer' ELSE m.outcome END AS outcome
          FROM pieces pc
          JOIN money m ON m.order_id = pc.order_id
          JOIN public.orders o ON o.id = pc.order_id
    ),
    mine AS (
        SELECT * FROM ended WHERE pid = p_product_id::text
    ),
    here AS (
        SELECT * FROM mine WHERE created_at >= v_from
    ),
    touching AS (
        -- The offers that reach this product.
        SELECT f.* FROM public.offers f
         WHERE f.tenant_id = p_tenant_id
           AND (f.scope_kind = 'store' OR p_product_id = ANY (f.product_ids)
                OR EXISTS (SELECT 1 FROM public.product_groups g WHERE g.id = f.group_id AND p_product_id = ANY (g.product_ids)))
    ),
    marks AS (
        SELECT h.created_at AS at, 'price' AS kind, h.old_price::text AS before, h.new_price::text AS after
          FROM public.product_price_history h
         WHERE h.product_id = p_product_id AND h.variant_id IS NULL AND h.old_price IS NOT NULL
           AND h.created_at >= v_from
        UNION ALL
        SELECT a.created_at,
               CASE f.field WHEN 'image_url' THEN 'photo' WHEN 'name' THEN 'name'
                            WHEN 'website_price' THEN 'store_price' ELSE 'visible' END,
               a.changes_json -> f.field ->> 'before', a.changes_json -> f.field ->> 'after'
          FROM public.product_activity_log a
          CROSS JOIN LATERAL jsonb_object_keys(a.changes_json) AS f(field)
         WHERE a.product_id = p_product_id AND a.created_at >= v_from
           AND jsonb_typeof(a.changes_json) = 'object'
           AND f.field IN ('image_url', 'name', 'is_visible', 'website_price')
        UNION ALL
        SELECT coalesce(f.starts_at, f.created_at), 'offer_on', NULL, f.name
          FROM touching f
         WHERE (f.is_active OR EXISTS (SELECT 1 FROM public.order_offers oo WHERE oo.tenant_id = p_tenant_id AND oo.offer_id = f.id))
           AND coalesce(f.starts_at, f.created_at) BETWEEN v_from AND now()
        UNION ALL
        SELECT f.ends_at, 'offer_off', NULL, f.name
          FROM touching f
         WHERE EXISTS (SELECT 1 FROM public.order_offers oo WHERE oo.tenant_id = p_tenant_id AND oo.offer_id = f.id)
           AND f.ends_at BETWEEN v_from AND now()
        UNION ALL
        SELECT x.at, x.kind, NULL, NULL
          FROM public.price_tests pt
          CROSS JOIN LATERAL (VALUES (pt.started_at, 'test_on'), (pt.stopped_at, 'test_off')) AS x(at, kind)
         WHERE pt.tenant_id = p_tenant_id AND pt.product_id = p_product_id AND x.at >= v_from
    )
    SELECT jsonb_build_object(
        'from', v_first,
        'to', v_today,
        'made', (v_made AT TIME ZONE 'Asia/Baghdad')::date,
        'can_see_cost', v_cost,
        'outcomes', (
            SELECT jsonb_build_object(
                'delivered', count(*) FILTER (WHERE outcome = 'delivered'),
                'returned',  count(*) FILTER (WHERE outcome = 'returned'),
                'no_answer', count(*) FILTER (WHERE outcome = 'no_answer'),
                'cancelled', count(*) FILTER (WHERE outcome = 'cancelled'),
                'open',      count(*) FILTER (WHERE outcome = 'open'))
              FROM here),
        'pieces', (SELECT coalesce(sum(qty) FILTER (WHERE outcome = 'delivered'), 0) FROM here),
        'kept', CASE WHEN v_cost THEN (
            SELECT jsonb_build_object(
                'total', coalesce(sum(kept), 0),
                'orders', count(*) FILTER (WHERE kept IS NOT NULL AND outcome = 'delivered'),
                'cost_missing', count(*) FILTER (WHERE cost_missing))
              FROM here) END,
        'days', (
            SELECT coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'orders', coalesce(n.orders, 0)) ORDER BY d.day), '[]'::jsonb)
              FROM (SELECT (v_first - 14) + i AS day FROM generate_series(0, p_days + 13) AS i) d
              LEFT JOIN (
                  SELECT (created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, count(*) AS orders FROM mine GROUP BY 1
              ) n ON n.day = d.day),
        'others', (
            -- The shop's other products with enough finished parcels to compare a refusal rate.
            SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'delivered', x.delivered, 'returned', x.returned)
                                      ORDER BY x.delivered + x.returned DESC), '[]'::jsonb)
              FROM (
                SELECT p.id, p.name,
                       count(*) FILTER (WHERE e.outcome = 'delivered') AS delivered,
                       count(*) FILTER (WHERE e.outcome = 'returned') AS returned
                  FROM ended e
                  JOIN public.products p ON p.id::text = e.pid AND p.tenant_id = p_tenant_id
                 WHERE e.created_at >= v_from AND e.pid <> p_product_id::text AND NOT p.is_supply
                 GROUP BY p.id, p.name
                HAVING count(*) FILTER (WHERE e.outcome IN ('delivered', 'returned')) >= 20
                 ORDER BY count(*) DESC
                 LIMIT 4
              ) x),
        'marks', (
            SELECT coalesce(jsonb_agg(jsonb_build_object('at', at, 'kind', kind, 'before', before, 'after', after) ORDER BY at), '[]'::jsonb)
              FROM (SELECT * FROM marks ORDER BY at DESC LIMIT 100) m),
        'costs', CASE WHEN v_cost THEN (
            SELECT coalesce(jsonb_agg(jsonb_build_object('at', h.created_at, 'cost', h.new_cost) ORDER BY h.created_at, h.seq), '[]'::jsonb)
              FROM (SELECT ch.created_at, ch.seq, ch.new_cost
                      FROM public.product_cost_history ch
                     WHERE ch.product_id = p_product_id AND ch.variant_id IS NULL
                     ORDER BY ch.created_at DESC, ch.seq DESC
                     LIMIT 200) h) END,
        'prices', (
            SELECT coalesce(jsonb_agg(jsonb_build_object('at', h.created_at, 'price', h.new_price) ORDER BY h.created_at), '[]'::jsonb)
              FROM (SELECT ph.created_at, ph.new_price
                      FROM public.product_price_history ph
                     WHERE ph.product_id = p_product_id AND ph.variant_id IS NULL
                     ORDER BY ph.created_at DESC
                     LIMIT 200) h)
    ) INTO v_result;

    RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.product_report(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.product_report(uuid, uuid, integer) TO authenticated, service_role;
