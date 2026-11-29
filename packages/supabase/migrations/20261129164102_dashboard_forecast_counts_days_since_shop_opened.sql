-- Dashboard month forecast: count only the days the shop has been open.
--
-- The forecast card said «بناءً على 29 يوم من البيانات» for a shop opened the
-- day before: get_dashboard_metrics divided the month's orders by the day of
-- the month, as if every shop existed from the 1st. A shop that opened mid-month
-- got a pace far too low and a projection to match.
--
-- Now the pace is taken over the days the shop was open this month, from the
-- later of the 1st and the Baghdad day the shop was created, and the projection
-- runs that pace to the month's end. A new field, daysOfData, carries that count
-- for the card's footnote. daysElapsed stays the day of the month (the card's
-- progress bar). For a shop open the whole month nothing changes: daysOfData is
-- the day of the month, so every figure is the same as before.
--
-- Built from the live body, like the B9 rounds: each part must be found exactly
-- once, or this migration fails. Tenant scoping is unchanged: the function still
-- refuses a store the caller is not a member of before it reads anything, and
-- reads only that store's own row in tenants.

DO $forecast$
DECLARE
    v_def text;
    v_decl_old constant text := $q$  v_days_elapsed   int;
$q$;
    v_decl_new constant text := $q$  v_days_elapsed   int;
  v_days_of_data   int;
$q$;
    v_days_old constant text := $q$  v_days_elapsed := GREATEST(1, EXTRACT(day FROM v_now)::int);
$q$;
    v_days_new constant text := $q$  v_days_elapsed := GREATEST(1, EXTRACT(day FROM v_now)::int);
  -- Days the shop has been open this month (Baghdad days, today included).
  SELECT GREATEST(1, (v_today_start::date
           - GREATEST(v_month_start, date_trunc('day', t.created_at AT TIME ZONE 'Asia/Baghdad'))::date) + 1)
    INTO v_days_of_data
    FROM public.tenants t
   WHERE t.id = p_tenant_id;
  v_days_of_data := LEAST(COALESCE(v_days_of_data, v_days_elapsed), v_days_elapsed);
$q$;
    v_month_old constant text := $q$    SELECT jsonb_build_object('projectedOrders', floor((orders_month::numeric / v_days_elapsed) * v_days_in_month + 0.5)::int,
      'projectedRevenue', floor((revenue_month::numeric / v_days_elapsed) * v_days_in_month + 0.5)::int,
      'daysElapsed', v_days_elapsed, 'daysInMonth', v_days_in_month, 'ordersThisMonth', orders_month,
      'revenueThisMonth', revenue_month, 'ordersPerDay', orders_month::numeric / v_days_elapsed) AS obj FROM month_base
$q$;
    v_month_new constant text := $q$    -- The pace over the days the shop was open this month, run on to the month's end.
    SELECT jsonb_build_object('projectedOrders', floor((orders_month::numeric / v_days_of_data) * (v_days_of_data + v_days_in_month - v_days_elapsed) + 0.5)::int,
      'projectedRevenue', floor((revenue_month::numeric / v_days_of_data) * (v_days_of_data + v_days_in_month - v_days_elapsed) + 0.5)::int,
      'daysElapsed', v_days_elapsed, 'daysOfData', v_days_of_data, 'daysInMonth', v_days_in_month, 'ordersThisMonth', orders_month,
      'revenueThisMonth', revenue_month, 'ordersPerDay', orders_month::numeric / v_days_of_data) AS obj FROM month_base
$q$;
BEGIN
    v_def := pg_get_functiondef('public.get_dashboard_metrics(text,uuid)'::regprocedure);

    IF array_length(string_to_array(v_def, v_decl_old), 1) <> 2 THEN
        RAISE EXCEPTION 'forecast: the v_days_elapsed declaration was not found exactly once';
    END IF;
    v_def := replace(v_def, v_decl_old, v_decl_new);

    IF array_length(string_to_array(v_def, v_days_old), 1) <> 2 THEN
        RAISE EXCEPTION 'forecast: the v_days_elapsed assignment was not found exactly once';
    END IF;
    v_def := replace(v_def, v_days_old, v_days_new);

    IF array_length(string_to_array(v_def, v_month_old), 1) <> 2 THEN
        RAISE EXCEPTION 'forecast: the month_forecast part was not found exactly once';
    END IF;
    v_def := replace(v_def, v_month_old, v_month_new);

    EXECUTE v_def;
END
$forecast$;
