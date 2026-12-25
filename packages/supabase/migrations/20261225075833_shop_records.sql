-- The shop's own records: its best hour, day, week and month, and the orders of
-- each day since the month before last (the month drawn as hills, the strongest
-- weekday). Read once a day on each device: everything here ends yesterday, and
-- the app adds today from get_shop_day.
--
-- An order counts here exactly as it does there. One more rule: a list brought in
-- from another system puts many orders on one and the same instant, and those are
-- no rush. Three or more orders on one instant set no record.
CREATE OR REPLACE FUNCTION public.get_shop_records(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
    v_today  date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    v_from   date := (date_trunc('month', v_today) - interval '2 months')::date;
    v_result jsonb;
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'Unauthorized: not a member of this store' USING ERRCODE = '42501';
    END IF;

    WITH came_in AS (
        SELECT (o.created_at AT TIME ZONE 'Asia/Baghdad') AS at_local,
               count(*) OVER (PARTITION BY o.created_at) AS on_this_instant
        FROM public.orders o
        WHERE o.tenant_id = p_tenant_id
          AND o.is_archived = false
          AND o.created_at < v_today::timestamp AT TIME ZONE 'Asia/Baghdad'
          AND o.deleted_at IS NULL
          AND o.status <> 'pending_checkout'
          AND NOT COALESCE(o.is_test, false)
          AND NOT COALESCE(o.is_return, false)
          AND NOT COALESCE(o.is_replacement, false)
          AND o.take_kind IS NULL
    ),
    hours AS MATERIALIZED (
        SELECT at_local::date AS day, EXTRACT(hour FROM at_local)::int AS hour, count(*)::int AS orders
        FROM came_in
        WHERE on_this_instant < 3
        GROUP BY 1, 2
    ),
    days AS MATERIALIZED (
        SELECT day, sum(orders)::int AS orders FROM hours GROUP BY day
    ),
    -- A record stands until it is beaten: of two equal ones, the older is it.
    best_hour AS (SELECT day, hour, orders FROM hours ORDER BY orders DESC, day, hour LIMIT 1),
    best_day AS (SELECT day, orders FROM days ORDER BY orders DESC, day LIMIT 1),
    -- The week starts on Saturday, as in the reports.
    best_week AS (
        SELECT day - ((EXTRACT(dow FROM day)::int + 1) % 7) AS day, sum(orders)::int AS orders
        FROM days GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 1
    ),
    best_month AS (
        SELECT date_trunc('month', day)::date AS day, sum(orders)::int AS orders
        FROM days GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 1
    )
    SELECT jsonb_build_object(
               'until', v_today - 1,
               'since', (SELECT min(day) FROM days),
               'from', v_from,
               'days', COALESCE((SELECT jsonb_agg(COALESCE(d.orders, 0) ORDER BY g.day)
                                   FROM (SELECT v_from + n AS day FROM generate_series(0, v_today - v_from - 1) AS n) g
                                   LEFT JOIN days d USING (day)), '[]'::jsonb),
               'hour', (SELECT jsonb_build_object('day', b.day, 'hour', b.hour, 'orders', b.orders,
                            'hours', (SELECT jsonb_agg(COALESCE(h.orders, 0) ORDER BY g.hour)
                                        FROM generate_series(0, 23) AS g(hour)
                                        LEFT JOIN hours h ON h.day = b.day AND h.hour = g.hour))
                          FROM best_hour b),
               'day', (SELECT jsonb_build_object('day', b.day, 'orders', b.orders) FROM best_day b),
               'week', (SELECT jsonb_build_object('day', b.day, 'orders', b.orders,
                            'days', (SELECT jsonb_agg(COALESCE(d.orders, 0) ORDER BY n)
                                       FROM generate_series(0, 6) AS n
                                       LEFT JOIN days d ON d.day = b.day + n))
                          FROM best_week b),
               'month', (SELECT jsonb_build_object('day', b.day, 'orders', b.orders) FROM best_month b)
           )
      INTO v_result;
    RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_shop_records(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_shop_records(uuid) TO authenticated;

COMMENT ON FUNCTION public.get_shop_records(uuid) IS 'One shop''s records up to yesterday (Baghdad): best hour with its day by hour, best day, best week with its days (from Saturday), best month, and the orders of each day since the first of the month before last.';
