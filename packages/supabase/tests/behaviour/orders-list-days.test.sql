-- Behaviour test for the orders date picker's counts (audit E-04), run against
-- the newest definitions in packages/supabase/migrations (see run.sh). Every
-- check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test (the list's own rule: order-repository.ts listQuery,
-- order-window.ts orderInDateWindow, orders/filter-orders.ts):
--   a day counts the shop's orders placed on it (Baghdad day) or scheduled for
--   it, not trashed, not archived, not stock taken in person; returns,
--   replacements, test orders and unfinished checkouts count, as the list
--   shows them;
--   a postponed order counts on both its days, and once in a range holding both;
--   for every day and range, the pairs the function answers add up to the
--   number of rows the list shows;
--   row security keeps a caller to their own shop's orders, whatever id they pass;
--   get_orders_per_day keeps the ads page's rule (orders placed), unchanged.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

\set A '''40000000-0000-4000-8000-00000000000a'''
\set B '''40000000-0000-4000-8000-00000000000b'''

INSERT INTO public.orders (tenant_id, order_id, status, created_at, scheduled_date, deleted_at, is_archived, is_return, is_test, is_replacement, take_kind) VALUES
  (:A, 'o1',  'new',              '2026-11-10 10:00+03', null,         null,  false, false, false, false, null),
  -- 23:30 Baghdad is still the 10th; 00:30 Baghdad on the 11th is 21:30 UTC on the 10th.
  (:A, 'o2',  'new',              '2026-11-10 23:30+03', null,         null,  false, false, false, false, null),
  (:A, 'o3',  'confirmed',        '2026-11-11 00:30+03', null,         null,  false, false, false, false, null),
  -- Placed on the 10th, postponed to the 12th: on both days.
  (:A, 'o4',  'new',              '2026-11-10 12:00+03', '2026-11-12', null,  false, false, false, false, null),
  -- Placed before the range, postponed into it.
  (:A, 'o5',  'new',              '2026-11-05 12:00+03', '2026-11-11', null,  false, false, false, false, null),
  -- Scheduled for the day it was placed: one day.
  (:A, 'o6',  'new',              '2026-11-11 12:00+03', '2026-11-11', null,  false, false, false, false, null),
  (:A, 'o7',  'delivered',        '2026-11-10 12:00+03', null,         null,  true,  false, false, false, null),
  (:A, 'o8',  'new',              '2026-11-10 12:00+03', null,         now(), false, false, false, false, null),
  (:A, 'o9',  'delivered',        '2026-11-10 12:00+03', null,         null,  false, false, false, false, 'stock'),
  (:A, 'o10', 'return_pending',   '2026-11-12 12:00+03', null,         null,  false, true,  false, false, null),
  (:A, 'o11', 'confirmed',        '2026-11-12 12:00+03', null,         null,  false, false, false, true,  null),
  (:A, 'o12', 'new',              '2026-11-12 12:00+03', null,         null,  false, false, true,  false, null),
  (:A, 'o13', 'pending_checkout', '2026-11-12 12:00+03', null,         null,  false, false, false, false, null),
  -- The list reads is_archived = false: a row with no value is not in it.
  (:A, 'o14', 'new',              '2026-11-12 12:00+03', null,         null,  null,  false, false, false, null),
  -- Postponed past the range: counted on the day it was placed.
  (:A, 'o15', 'new',              '2026-11-10 12:00+03', '2026-11-20', null,  false, false, false, false, null),
  -- Either side of the 800-day cap for a window ending 2026-11-14.
  (:A, 'o16', 'delivered',        '2024-09-05 12:00+03', null,         null,  false, false, false, false, null),
  (:A, 'o17', 'delivered',        '2024-09-06 12:00+03', null,         null,  false, false, false, false, null),
  (:B, 'b1',  'new',              '2026-11-10 12:00+03', null,         null,  false, false, false, false, null);

SELECT set_config('test.member_of', :A, false);
SET ROLE authenticated;

CREATE TEMP TABLE pairs AS
  SELECT (p ->> 'placed')::date AS placed, (p ->> 'scheduled')::date AS scheduled, (p ->> 'n')::int AS n
  FROM jsonb_array_elements(public.get_orders_list_days(:A, '2026-11-10', '2026-11-14')) p;

-- What the picker shows for [d1, d2]: every pair touching it, once.
CREATE FUNCTION pg_temp.picker(d1 date, d2 date) RETURNS int LANGUAGE sql AS $$
  SELECT coalesce(sum(n), 0)::int FROM pairs
  WHERE placed BETWEEN d1 AND d2 OR scheduled BETWEEN d1 AND d2;
$$;
-- What the list shows for [d1, d2], as listQuery and filterOrders build it.
CREATE FUNCTION pg_temp.list(d1 date, d2 date) RETURNS int LANGUAGE sql AS $$
  SELECT count(*)::int FROM public.orders o
  WHERE o.tenant_id = '40000000-0000-4000-8000-00000000000a'
    AND o.deleted_at IS NULL
    AND o.is_archived = false
    AND o.take_kind IS NULL
    AND ((o.created_at >= d1::timestamp AT TIME ZONE 'Asia/Baghdad'
          AND o.created_at < (d2 + 1)::timestamp AT TIME ZONE 'Asia/Baghdad')
         OR o.scheduled_date BETWEEN d1 AND d2);
$$;

-- 1. Each day, by name.
SELECT pg_temp.check(pg_temp.picker('2026-11-10', '2026-11-10') = 4, 'the 10th: o1, o2, o4, o15 (archived, trashed and taken orders left out)');
SELECT pg_temp.check(pg_temp.picker('2026-11-11', '2026-11-11') = 3, 'the 11th: o3 (00:30 Baghdad), o5 (postponed in), o6');
SELECT pg_temp.check(pg_temp.picker('2026-11-12', '2026-11-12') = 5, 'the 12th: o4 postponed in, a return, a replacement, a test order and an unfinished checkout');
SELECT pg_temp.check(pg_temp.picker('2026-11-13', '2026-11-13') = 0, 'a day with nothing');

-- 2. A range counts a postponed order once.
SELECT pg_temp.check(pg_temp.picker('2026-11-10', '2026-11-12') = 11, 'the 10th to the 12th: 11 orders, o4 once');
SELECT pg_temp.check(
  pg_temp.picker('2026-11-10', '2026-11-10') + pg_temp.picker('2026-11-11', '2026-11-11') + pg_temp.picker('2026-11-12', '2026-11-12') = 12,
  'adding up the days would count o4 twice: why the answer is pairs');

-- 3. For every day and range, the picker's number is the length of the list.
DO $$
DECLARE d1 date; d2 date;
BEGIN
  FOR d1 IN SELECT generate_series('2026-11-10'::date, '2026-11-14'::date, interval '1 day')::date LOOP
    FOR d2 IN SELECT generate_series(d1, '2026-11-14'::date, interval '1 day')::date LOOP
      PERFORM pg_temp.check(pg_temp.picker(d1, d2) = pg_temp.list(d1, d2), format('picker = list for %s..%s', d1, d2));
    END LOOP;
  END LOOP;
END $$;

-- 4. The pairs: a postponed order names both days; its own day is not repeated.
SELECT pg_temp.check(
  (SELECT n FROM pairs WHERE placed = '2026-11-10' AND scheduled = '2026-11-12') = 1
    AND (SELECT n FROM pairs WHERE placed = '2026-11-11' AND scheduled IS NULL) = 2
    AND NOT EXISTS (SELECT 1 FROM pairs WHERE scheduled = placed),
  'one row per (placed, scheduled) pair, scheduled empty when it is the same day');

-- 5. Row security: another shop's id answers nothing.
SELECT pg_temp.check(
  public.get_orders_list_days(:B, '2026-11-10', '2026-11-14') = '[]'::jsonb,
  'a member of one shop reads no other shop''s days');

-- 6. A reversed range is the same range; a far-off one is capped at 800 days.
SELECT pg_temp.check(
  public.get_orders_list_days(:A, '2026-11-14', '2026-11-10') = public.get_orders_list_days(:A, '2026-11-10', '2026-11-14'),
  'a reversed range reads the same days');
SELECT pg_temp.check(
  public.get_orders_list_days(:A, '2020-01-01', '2026-11-14') @> '[{"placed": "2024-09-06"}]'::jsonb
    AND NOT public.get_orders_list_days(:A, '2020-01-01', '2026-11-14') @> '[{"placed": "2024-09-05"}]'::jsonb,
  'a window is at most 800 days');

-- 7. The ads page's rule is unchanged: orders placed, archived ones in, tests and returns out.
SELECT pg_temp.check(
  (public.get_orders_per_day(:A, '2026-11-10', '2026-11-12') ->> '2026-11-10')::int = 5,
  'get_orders_per_day still counts orders placed on the 10th (o1, o2, o4, o7 archived, o15)');
RESET ROLE;

-- 8. Grants.
SELECT pg_temp.check(has_function_privilege('authenticated', 'public.get_orders_list_days(uuid, date, date)', 'EXECUTE'), 'a signed-in member may read the days');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.get_orders_list_days(uuid, date, date)', 'EXECUTE'), 'a signed-out caller may not');
SELECT pg_temp.check(NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.get_orders_list_days(uuid, date, date)'::regprocedure), 'runs as the caller, under row security');
