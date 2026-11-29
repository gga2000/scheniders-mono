-- Orders placed on each Baghdad day of [_from, _to], for the orders date
-- picker's day bars and counts: {"2026-11-29": 12, ...}, days with none left
-- out. Counted exactly as get_orders_panel_stats counts «الطلبات» (no deleted,
-- returns, tests, stock taken in person, unfinished checkouts or
-- replacements), so the picker and the analytics bar always agree.
--
-- SECURITY INVOKER: the orders row policy keeps a caller to their own shops'
-- orders, whatever _tenant_id they pass. A window is at most 800 days, so a
-- far-off range cannot turn into a scan of the whole book.

CREATE OR REPLACE FUNCTION public.get_orders_per_day(_tenant_id uuid, _from date, _to date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH w AS (
    SELECT GREATEST(LEAST(_from, _to), GREATEST(_from, _to) - 799) AS d_from,
           GREATEST(_from, _to) AS d_to
  )
  SELECT COALESCE(jsonb_object_agg(d.day::text, d.n ORDER BY d.day), '{}'::jsonb)
  FROM (
    SELECT (o.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, count(*) AS n
    FROM public.orders o, w
    WHERE o.tenant_id = _tenant_id
      AND o.created_at >= (w.d_from::timestamp AT TIME ZONE 'Asia/Baghdad')
      AND o.created_at < ((w.d_to + 1)::timestamp AT TIME ZONE 'Asia/Baghdad')
      AND o.deleted_at IS NULL
      AND COALESCE(o.is_return, false) = false
      AND COALESCE(o.is_test, false) = false
      AND o.take_kind IS NULL
      AND o.status <> 'pending_checkout'
      AND NOT COALESCE(o.is_replacement, false)
    GROUP BY 1
  ) d;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_orders_per_day(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_orders_per_day(uuid, date, date) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
