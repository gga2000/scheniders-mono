-- Behaviour test for a shop's records (get_shop_records).
-- Every check raises on a wrong result.
--
-- Rules under test:
--   an order counts on the Baghdad day it came in, up to yesterday;
--   archived, deleted, unfinished, practice, returned, replaced and handed-out
--   orders never count, nor do three or more brought in on one instant;
--   of two equal records the older one stands; the week starts on Saturday;
--   nobody reads another shop's.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.is(p_got text, p_want text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;
CREATE FUNCTION pg_temp.day() RETURNS date LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'Asia/Baghdad')::date $$;
-- A Baghdad clock time, so many days ago.
CREATE FUNCTION pg_temp.ago(p_days int, p_time interval) RETURNS timestamptz LANGUAGE sql STABLE AS $$
    SELECT (pg_temp.day() - p_days + p_time) AT TIME ZONE 'Asia/Baghdad'
$$;

\set A '''40000000-0000-4000-8000-00000000000a'''
\set B '''40000000-0000-4000-8000-00000000000b'''
\set NEW '''40000000-0000-4000-8000-00000000000c'''

-- 400 days ago: 6 orders between 17:00 and 18:00 and 2 at 23:59, the best hour and day.
INSERT INTO public.orders (tenant_id, created_at) SELECT :A, pg_temp.ago(400, interval '17 hours' + n * interval '7 minutes') FROM generate_series(1, 6) n;
INSERT INTO public.orders (tenant_id, created_at) SELECT :A, pg_temp.ago(400, interval '23 hours 59 minutes' + n * interval '1 second') FROM generate_series(1, 2) n;
-- 10 days ago: as many, in one hour less full; and yesterday 3.
INSERT INTO public.orders (tenant_id, created_at) SELECT :A, pg_temp.ago(10, interval '9 hours' + n * interval '30 minutes') FROM generate_series(1, 8) n;
INSERT INTO public.orders (tenant_id, created_at) SELECT :A, pg_temp.ago(1, interval '12 hours' + n * interval '1 minute') FROM generate_series(1, 3) n;
-- Today is not a record yet, however good.
INSERT INTO public.orders (tenant_id, created_at) SELECT :A, pg_temp.ago(0, n * interval '1 second') FROM generate_series(0, 19) n;
-- A list brought in from elsewhere: 40 on one instant. Two on one instant are two shoppers.
INSERT INTO public.orders (tenant_id, created_at) SELECT :A, pg_temp.ago(5, interval '14 hours') FROM generate_series(1, 40) n;
INSERT INTO public.orders (tenant_id, created_at) SELECT :A, pg_temp.ago(6, interval '14 hours') FROM generate_series(1, 2) n;
INSERT INTO public.orders (tenant_id, created_at, status, deleted_at, is_archived, is_return, is_test, is_replacement, take_kind)
SELECT :A, pg_temp.ago(500, n * interval '1 minute'), CASE n % 7 WHEN 1 THEN 'pending_checkout' ELSE 'new' END,
       CASE n % 7 WHEN 2 THEN now() END, n % 7 = 3, n % 7 = 4, n % 7 = 5, n % 7 = 6, CASE n % 7 WHEN 0 THEN 'stock' END
  FROM generate_series(1, 35) AS n;
INSERT INTO public.orders (tenant_id, created_at) SELECT :B, pg_temp.ago(3, n * interval '1 minute') FROM generate_series(1, 9) n;

SET test.member_of = '40000000-0000-4000-8000-00000000000a';
SET ROLE authenticated;

CREATE TEMP TABLE r AS SELECT public.get_shop_records(:A) AS r;
SELECT pg_temp.is(r->>'until', (pg_temp.day() - 1)::text, 'ends yesterday') FROM r;
SELECT pg_temp.is(r->>'since', (pg_temp.day() - 400)::text, 'the first day that counts') FROM r;
SELECT pg_temp.is(r->>'from', (date_trunc('month', pg_temp.day()) - interval '2 months')::date::text, 'days start two months before this one') FROM r;
SELECT pg_temp.is(jsonb_array_length(r->'days')::text, (pg_temp.day() - (r->>'from')::date)::text, 'one number for each day up to yesterday') FROM r;
SELECT pg_temp.is(r->'days'->>-1, '3', 'yesterday') FROM r;
SELECT pg_temp.is(r->'days'->>-2, '0', 'a day with no order') FROM r;
SELECT pg_temp.is(r->'days'->>-5, '0', 'a list brought in on one instant') FROM r;
SELECT pg_temp.is(r->'days'->>-6, '2', 'two on one instant are two shoppers') FROM r;
SELECT pg_temp.is(r->'hour'->>'day', (pg_temp.day() - 400)::text, 'the day of the best hour') FROM r;
SELECT pg_temp.is(r->'hour'->>'hour', '17', 'the best hour') FROM r;
SELECT pg_temp.is(r->'hour'->>'orders', '6', 'orders in the best hour') FROM r;
SELECT pg_temp.is(r->'hour'->>'hours', '[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6, 0, 0, 0, 0, 0, 2]', 'its day by hour') FROM r;
SELECT pg_temp.is(r->>'day', jsonb_build_object('day', pg_temp.day() - 400, 'orders', 8)::text, 'the older of two equal days') FROM r;
SELECT pg_temp.is(EXTRACT(dow FROM (r->'week'->>'day')::date)::text, '6', 'the week starts on Saturday') FROM r;
SELECT pg_temp.is((SELECT sum(v::int) FROM jsonb_array_elements_text(r->'week'->'days') v)::text, r->'week'->>'orders', 'the week is the sum of its days') FROM r;
SELECT pg_temp.is(jsonb_array_length(r->'week'->'days')::text, '7', 'seven days') FROM r;
SELECT pg_temp.is(right(r->'month'->>'day', 2), '01', 'the month is named by its first day') FROM r;

-- A shop with no orders has no records, and no error.
SET test.member_of = '40000000-0000-4000-8000-00000000000c';
SELECT pg_temp.is((x->>'since') || (x->>'hour') || (x->>'day') || (x->>'week') || (x->>'month'), NULL, 'an empty shop') FROM (SELECT public.get_shop_records(:NEW) AS x) q;

DO $$
BEGIN
    PERFORM public.get_shop_records('40000000-0000-4000-8000-00000000000b');
    RAISE EXCEPTION 'FAIL: read another shop''s records';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;
SELECT pg_temp.is(has_function_privilege('anon', 'public.get_shop_records(uuid)', 'execute')::text, 'false', 'anon may not call it');
