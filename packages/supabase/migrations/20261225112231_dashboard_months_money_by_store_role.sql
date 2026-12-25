-- get_dashboard_monthly_sales: who sees the money is asked of the shop's own
-- rights again (can_view_dashboard_money, set by 20261108185515).
-- 20261224161305 and 20261224171833 re-created the function from an older copy
-- and brought back the role on the person's profile, so someone who lost the
-- money right in a shop could still read its monthly sales.
--
-- Only that check changes. No row is changed. Same arguments and grants.

CREATE OR REPLACE FUNCTION public.get_dashboard_monthly_sales(p_tenant_id uuid, p_months integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_months        integer := LEAST(GREATEST(COALESCE(p_months, 24), 1), 36);
  v_can_see_money boolean;
  v_last_month    timestamp := date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad');
  v_first_month   timestamp;
  v_from          timestamptz;
  v_result        jsonb;
BEGIN
  -- The tool is locked on the server too (plan_server_lock).
  PERFORM public.require_plan_feature(p_tenant_id, 'analytics.pro');
  -- The person's right in THIS shop, never the role on their profile.
  v_can_see_money := public.can_view_dashboard_money(p_tenant_id);
  v_first_month := v_last_month - make_interval(months => v_months - 1);
  v_from := v_first_month AT TIME ZONE 'Asia/Baghdad';

  WITH
  base AS (
    SELECT o.status, o.price,
           o.created_at AT TIME ZONE 'Asia/Baghdad' AS c_local,
           COALESCE(o.delivered_at, o.completed_at) AT TIME ZONE 'Asia/Baghdad' AS r_local
    FROM public.orders o
    WHERE o.tenant_id = p_tenant_id
      AND o.is_archived = false
      AND o.deleted_at IS NULL
      AND o.take_kind IS NULL
      AND NOT COALESCE(o.is_test, false)
      AND o.status <> 'pending_checkout'
      AND (o.created_at >= v_from OR o.delivered_at >= v_from OR o.completed_at >= v_from)
  ),
  months AS (
    SELECT generate_series(v_first_month, v_last_month, interval '1 month') AS m
  ),
  created AS (
    SELECT date_trunc('month', c_local) AS m, count(*)::int AS n
    FROM base WHERE c_local >= v_first_month
    GROUP BY 1
  ),
  realized AS (
    SELECT date_trunc('month', r_local) AS m, COALESCE(sum(price), 0)::bigint AS iqd
    FROM base
    WHERE status IN ('delivered', 'completed') AND r_local >= v_first_month
    GROUP BY 1
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'month',   to_char(months.m, 'YYYY-MM'),
           'orders',  COALESCE(created.n, 0),
           'revenue', CASE WHEN v_can_see_money THEN COALESCE(realized.iqd, 0) END
         ) ORDER BY months.m), '[]'::jsonb)
    INTO v_result
  FROM months
  LEFT JOIN created  ON created.m  = months.m
  LEFT JOIN realized ON realized.m = months.m;

  RETURN v_result;
END;
$function$;
