-- Admin app, package 5 "All stores": every governorate for the map.
--
-- The All orders page draws where orders go on a map of Iraq, so the strip
-- now returns every governorate that has orders (at most 18), not the
-- busiest 8. Nothing else changes.
-- Rollback: run admin_all_orders_strip from 20261216050000_admin_all_stores.sql.

CREATE OR REPLACE FUNCTION public.admin_all_orders_strip(
    _tenant_id uuid DEFAULT NULL,
    _gov text DEFAULT NULL,
    _range text DEFAULT 'today',
    _now timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH clock AS (
        SELECT (_now AT TIME ZONE 'Asia/Baghdad')::date AS today,
               ((_now AT TIME ZONE 'Asia/Baghdad')::date)::timestamp AT TIME ZONE 'Asia/Baghdad' AS today_start,
               (((_now AT TIME ZONE 'Asia/Baghdad')::date - 7)::timestamp AT TIME ZONE 'Asia/Baghdad') AS lastweek_start
    ),
    live AS MATERIALIZED (
        SELECT o.tenant_id, coalesce(o.governorate_code, '') AS gov, o.created_at, o.status,
               coalesce(o.is_return, false) AS is_return, coalesce(o.price, 0) AS price
          FROM public.orders o
          CROSS JOIN clock c
         WHERE o.created_at >= c.today_start
           AND o.created_at <= _now
           AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND public.admin_is_customer_shop(o.tenant_id)
           AND (_tenant_id IS NULL OR o.tenant_id = _tenant_id)
           AND (_gov IS NULL OR o.governorate_code = _gov)
    ),
    lastweek AS (
        SELECT count(*) AS n
          FROM public.orders o
          CROSS JOIN clock c
         WHERE o.created_at >= c.lastweek_start
           AND o.created_at <= _now - interval '7 days'
           AND NOT coalesce(o.is_return, false)
           AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND public.admin_is_customer_shop(o.tenant_id)
           AND (_tenant_id IS NULL OR o.tenant_id = _tenant_id)
           AND (_gov IS NULL OR o.governorate_code = _gov)
    ),
    -- Day rows for the range: stored days before today, live rows for today.
    rows AS (
        SELECT s.tenant_id, s.governorate_code AS gov, s.orders, s.value, s.returns,
               s.g_new, s.g_confirmed, s.g_courier, s.g_delivered, s.g_refused, s.g_cancelled,
               s.g_no_answer, s.g_on_hold, s.g_refunded
          FROM public.admin_shop_day_stats s
          CROSS JOIN clock c
         WHERE s.day < c.today
           AND (public.admin_range_start(_range, c.today) IS NULL OR s.day >= public.admin_range_start(_range, c.today))
           AND (_tenant_id IS NULL OR s.tenant_id = _tenant_id)
           AND (_gov IS NULL OR s.governorate_code = _gov)
        UNION ALL
        SELECT l.tenant_id, l.gov,
               count(*) FILTER (WHERE NOT l.is_return), coalesce(sum(l.price) FILTER (WHERE NOT l.is_return), 0),
               count(*) FILTER (WHERE l.is_return),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'new'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'confirmed'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'courier'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'delivered'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'refused'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'cancelled'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'no_answer'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'on_hold'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'refunded')
          FROM live l
         GROUP BY l.tenant_id, l.gov
    ),
    month AS (
        SELECT coalesce(sum(s.g_delivered), 0) AS delivered, coalesce(sum(s.g_delivered + s.g_refused), 0) AS ended
          FROM public.admin_shop_day_stats s
          CROSS JOIN clock c
         WHERE s.day >= c.today - 29
           AND (_tenant_id IS NULL OR s.tenant_id = _tenant_id)
           AND (_gov IS NULL OR s.governorate_code = _gov)
    ),
    hours AS (
        SELECT jsonb_agg(coalesce(x.n, 0) ORDER BY h.h) AS arr
          FROM generate_series(0, 23) AS h(h)
          LEFT JOIN (
              SELECT extract(hour FROM l.created_at AT TIME ZONE 'Asia/Baghdad')::integer AS h, count(*) AS n
                FROM live l WHERE NOT l.is_return GROUP BY 1
          ) x ON x.h = h.h
    ),
    shops AS (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', t.id, 'name', t.business_name, 'code', public.merchant_code(t),
                   'logo', t.branding ->> 'logo_url', 'orders', s.n, 'value', s.v
               ) ORDER BY s.n DESC, s.v DESC), '[]'::jsonb) AS arr
          FROM (
              SELECT r.tenant_id, sum(r.orders) AS n, sum(r.value) AS v FROM rows r
               GROUP BY 1 HAVING sum(r.orders) > 0 ORDER BY 2 DESC, 3 DESC LIMIT 6
          ) s
          JOIN public.tenants t ON t.id = s.tenant_id
    ),
    govs AS (
        SELECT coalesce(jsonb_agg(jsonb_build_object('code', g.gov, 'orders', g.n) ORDER BY g.n DESC), '[]'::jsonb) AS arr
          FROM (
              SELECT r.gov, sum(r.orders) AS n FROM rows r
               WHERE r.gov <> '' GROUP BY 1 HAVING sum(r.orders) > 0
          ) g
    ),
    totals AS (
        SELECT coalesce(sum(orders), 0) AS orders, coalesce(sum(value), 0) AS value,
               jsonb_build_object(
                   'new', coalesce(sum(g_new), 0), 'confirmed', coalesce(sum(g_confirmed), 0),
                   'courier', coalesce(sum(g_courier), 0), 'delivered', coalesce(sum(g_delivered), 0),
                   'refused', coalesce(sum(g_refused), 0), 'cancelled', coalesce(sum(g_cancelled), 0),
                   'no_answer', coalesce(sum(g_no_answer), 0), 'on_hold', coalesce(sum(g_on_hold), 0),
                   'refunded', coalesce(sum(g_refunded), 0), 'returns', coalesce(sum(returns), 0),
                   'all', coalesce(sum(orders + returns), 0)
               ) AS groups,
               count(DISTINCT tenant_id) FILTER (WHERE orders > 0) AS shops
          FROM rows
    )
    SELECT jsonb_build_object(
        'today', jsonb_build_object(
            'orders', (SELECT count(*) FROM live WHERE NOT is_return),
            'value', (SELECT coalesce(sum(price), 0) FROM live WHERE NOT is_return),
            'last_week_same_time', (SELECT n FROM lastweek),
            'shops', (SELECT count(DISTINCT tenant_id) FROM live WHERE NOT is_return),
            'hours', (SELECT arr FROM hours),
            'hour_now', extract(hour FROM _now AT TIME ZONE 'Asia/Baghdad')::integer
        ),
        'shops_total', (SELECT count(*) FROM public.tenants t
                         WHERE NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false)
                           AND t.status::text <> 'cancelled'),
        'delivered_30d', (SELECT jsonb_build_object('delivered', delivered, 'ended', ended) FROM month),
        'range', jsonb_build_object(
            'orders', (SELECT orders FROM totals),
            'value', (SELECT value FROM totals),
            'shops', (SELECT shops FROM totals),
            'groups', (SELECT groups FROM totals),
            'top_shops', (SELECT arr FROM shops),
            'governorates', (SELECT arr FROM govs)
        ),
        'refreshed_at', (SELECT last_run_at FROM public.admin_all_stores_state WHERE id)
    )
$function$;
