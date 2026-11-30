-- The orders date picker counts the rows the list shows (audit E-04).
--
-- The picker read get_orders_per_day, which counts orders PLACED on each day the
-- way the analytics bar «الطلبات» does: by created_at only, with archived orders
-- in and returns, tests, unfinished checkouts and replacements out. The list for
-- a day is a different set (apps/platform/lib/repositories/order-repository.ts
-- listQuery, lib/order-window.ts orderInDateWindow, lib/orders/filter-orders.ts):
--   * the shop's orders, not trashed and not archived (is_archived = false);
--   * placed on a day of the range (Baghdad days), OR scheduled for a day of it;
--     a postponed order shows on the day it was placed AND the day it was moved to;
--   * returns, replacements, test orders and unfinished checkouts included;
--   * stock taken in person left out (the list shows it only under its own filter).
-- So «12 orders» on the picker opened a list of another length.
--
-- One day's list is not the sum of its parts over a range: an order placed on
-- the 10th and scheduled for the 12th is on both days but once in 10th-12th.
-- This function therefore answers one row per (day placed, day scheduled) pair
-- with its count, and the picker adds a pair once to every day and range it
-- touches (apps/platform/lib/orders/list-days.ts). "scheduled" is null when
-- the order has no other day.
--
-- get_orders_per_day stays as it is: the ads page counts orders placed per day
-- with it, which is the analytics rule, not the list's.
--
-- SECURITY INVOKER: the orders row policy keeps a caller to their own shops'
-- orders, whatever _tenant_id they pass. A window is at most 800 days, as for
-- get_orders_per_day. Rides idx_orders_tenant_active_created and
-- idx_orders_scheduled_date, as the list does.
--
-- Additive: one new function. Rollback: DROP FUNCTION public.get_orders_list_days(uuid, date, date);

CREATE OR REPLACE FUNCTION public.get_orders_list_days(_tenant_id uuid, _from date, _to date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH w AS (
    SELECT GREATEST(LEAST(_from, _to), GREATEST(_from, _to) - 799) AS d_from,
           GREATEST(_from, _to) AS d_to
  ),
  b AS (
    SELECT w.d_from, w.d_to,
           (w.d_from::timestamp AT TIME ZONE 'Asia/Baghdad') AS ts_from,
           ((w.d_to + 1)::timestamp AT TIME ZONE 'Asia/Baghdad') AS ts_to
    FROM w
  ),
  listed AS (
    SELECT (o.created_at AT TIME ZONE 'Asia/Baghdad')::date AS placed, o.scheduled_date
    FROM public.orders o, b
    WHERE o.tenant_id = _tenant_id
      AND o.deleted_at IS NULL
      AND o.is_archived = false
      AND o.take_kind IS NULL
      AND ((o.created_at >= b.ts_from AND o.created_at < b.ts_to)
           OR (o.scheduled_date >= b.d_from AND o.scheduled_date <= b.d_to))
  )
  SELECT COALESCE(
           jsonb_agg(jsonb_build_object('placed', p.placed, 'scheduled', p.scheduled, 'n', p.n)
                     ORDER BY p.placed, p.scheduled NULLS FIRST),
           '[]'::jsonb)
  FROM (
    SELECT l.placed, NULLIF(l.scheduled_date, l.placed) AS scheduled, count(*) AS n
    FROM listed l
    GROUP BY 1, 2
  ) p;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_orders_list_days(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_orders_list_days(uuid, date, date) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
