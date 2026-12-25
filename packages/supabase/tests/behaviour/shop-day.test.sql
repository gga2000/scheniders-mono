-- Behaviour test for a shop's day and its goal (get_shop_day, store_goals).
-- Every check raises on a wrong result.
--
-- Rules under test:
--   an order counts on the Baghdad day it came in; archived, deleted, unfinished,
--   practice, returned, replaced and handed-out orders never count;
--   the goal is reached by the order that makes the number, at its time;
--   the first order ever is named only while it is under two days old, and an
--   older order takes that away even when it was archived;
--   members read the goal, only the shop's managers write it, and nobody reads
--   or writes another shop's.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.is(p_got text, p_want text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;
-- Midnight in Baghdad, today: times are counted from here, so the hour the test runs at does not matter.
CREATE FUNCTION pg_temp.today() RETURNS timestamptz LANGUAGE sql STABLE AS $$
    SELECT (now() AT TIME ZONE 'Asia/Baghdad')::date::timestamp AT TIME ZONE 'Asia/Baghdad'
$$;

\set A '''40000000-0000-4000-8000-00000000000a'''
\set B '''40000000-0000-4000-8000-00000000000b'''
\set NEW '''40000000-0000-4000-8000-00000000000c'''
\set SLEEPY '''40000000-0000-4000-8000-00000000000d'''
INSERT INTO public.tenants VALUES (:A), (:B), (:NEW), (:SLEEPY);

INSERT INTO public.orders (tenant_id, order_id, created_at) VALUES
    (:A, 'a1', pg_temp.today() + interval '5 minutes'),
    (:A, 'a2', pg_temp.today() + interval '9 hours 10 minutes'),
    (:A, 'a3', pg_temp.today() + interval '9 hours 50 minutes'),
    -- 23:59 yesterday, and the first and last days of the two weeks before.
    (:A, 'a4', pg_temp.today() - interval '1 minute'),
    (:A, 'a5', pg_temp.today() - interval '14 days'),
    (:A, 'a6', pg_temp.today() - interval '14 days 1 minute'),
    (:B, 'b1', pg_temp.today() + interval '9 hours');
INSERT INTO public.orders (tenant_id, order_id, created_at, status, deleted_at, is_archived, is_return, is_test, is_replacement, take_kind)
SELECT :A, 'no-' || n, pg_temp.today() + interval '9 hours', CASE n WHEN 1 THEN 'pending_checkout' ELSE 'new' END,
       CASE n WHEN 2 THEN now() END, n = 3, n = 4, n = 5, n = 6, CASE n WHEN 7 THEN 'stock' END
  FROM generate_series(1, 7) AS n;
INSERT INTO public.store_goals (tenant_id, daily_orders) VALUES (:A, 2), (:B, 9);

SET test.member_of = '40000000-0000-4000-8000-00000000000a';
SET ROLE authenticated;

-- 1. The day -----------------------------------------------------------------
CREATE TEMP TABLE a AS SELECT public.get_shop_day(:A) AS d;
SELECT pg_temp.is(d->>'day', (now() AT TIME ZONE 'Asia/Baghdad')::date::text, 'the Baghdad day') FROM a;
SELECT pg_temp.is(d->>'orders', '3', 'orders that came in today') FROM a;
SELECT pg_temp.is(d->>'hours', '[1, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]', 'by hour') FROM a;
SELECT pg_temp.is(d->>'before', '[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]', 'the two weeks before, oldest first') FROM a;
SELECT pg_temp.is(d->>'goal', '2', 'the goal') FROM a;
SELECT pg_temp.is(((d->>'reached_at')::timestamptz - pg_temp.today())::text, '09:10:00', 'reached by the second order') FROM a;
SELECT pg_temp.is(((d->>'last_order_at')::timestamptz - pg_temp.today())::text, '09:50:00', 'the last order') FROM a;
SELECT pg_temp.is(d->>'first_order', NULL, 'a shop with older orders has no first order to show') FROM a;

-- 2. Who may do what ---------------------------------------------------------
SELECT pg_temp.is((SELECT string_agg(daily_orders::text, ',') FROM public.store_goals), '2', 'a member reads only their shop''s goal');
UPDATE public.store_goals SET daily_orders = 1;
DELETE FROM public.store_goals;
SELECT pg_temp.is((SELECT string_agg(daily_orders::text, ',') FROM public.store_goals), '2', 'a member who is no manager changes nothing');
DO $$
BEGIN
    INSERT INTO public.store_goals VALUES ('40000000-0000-4000-8000-00000000000c', 5);
    RAISE EXCEPTION 'FAIL a goal can be set without managing the shop';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
DO $$
BEGIN
    PERFORM public.get_shop_day('40000000-0000-4000-8000-00000000000b');
    RAISE EXCEPTION 'FAIL another shop''s day can be read';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
SET test.admin_of = '40000000-0000-4000-8000-00000000000a';
UPDATE public.store_goals SET daily_orders = 4;
SELECT pg_temp.is(public.get_shop_day(:A)->>'reached_at', NULL, 'a manager raised the goal: not reached yet');
DO $$
BEGIN
    UPDATE public.store_goals SET tenant_id = '40000000-0000-4000-8000-00000000000c';
    RAISE EXCEPTION 'FAIL a manager can hand their goal to another shop';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
DO $$
BEGIN
    UPDATE public.store_goals SET daily_orders = 0;
    RAISE EXCEPTION 'FAIL a goal of nothing is accepted';
EXCEPTION WHEN check_violation THEN NULL;
END $$;
RESET ROLE;
SELECT pg_temp.is((SELECT daily_orders::text FROM public.store_goals WHERE tenant_id = :B), '9', 'the other shop''s goal is untouched');
SELECT pg_temp.is(has_function_privilege('anon', 'public.get_shop_day(uuid)', 'EXECUTE')::text, 'false', 'anon may not run it');
SELECT pg_temp.is(has_table_privilege('anon', 'public.store_goals', 'SELECT')::text, 'false', 'anon may not read goals');

-- 3. The first order ever ----------------------------------------------------
INSERT INTO public.orders (tenant_id, order_id, customer_name, city, price, created_at, is_test) VALUES
    (:NEW, 'practice', 'Test', 'Baghdad', 1000, now() - interval '30 days', true),
    (:NEW, 'n1', 'Zainab', 'Baghdad', 25000, now() - interval '20 hours', false),
    (:NEW, 'n2', 'Ali', 'Basra', 40000, now() - interval '1 hour', false);
SET test.member_of = '40000000-0000-4000-8000-00000000000c';
SET ROLE authenticated;
SELECT pg_temp.is((SELECT concat_ws('/', f->>'order_id', f->>'customer', f->>'city', f->>'price') FROM (SELECT public.get_shop_day(:NEW)->'first_order' AS f) x), 'n1/Zainab/Baghdad/25000', 'the first real order');
SELECT pg_temp.is(public.get_shop_day(:NEW)->>'goal', NULL, 'no goal set');
RESET ROLE;
INSERT INTO public.orders (tenant_id, order_id, created_at, is_archived) VALUES (:NEW, 'old', now() - interval '90 days', true);
SET ROLE authenticated;
SELECT pg_temp.is(public.get_shop_day(:NEW)->>'first_order', NULL, 'an old archived order means the shop is not new');
RESET ROLE;

-- 4. A shop quiet for longer than two weeks -----------------------------------
INSERT INTO public.orders (tenant_id, order_id, created_at) VALUES (:SLEEPY, 'q1', pg_temp.today() - interval '40 days'), (:SLEEPY, 'q2', pg_temp.today() - interval '30 days');
SET test.member_of = '40000000-0000-4000-8000-00000000000d';
SET ROLE authenticated;
SELECT pg_temp.is((pg_temp.today() - (public.get_shop_day(:SLEEPY)->>'last_order_at')::timestamptz)::text, '30 days', 'the last order is still found');
RESET ROLE;
