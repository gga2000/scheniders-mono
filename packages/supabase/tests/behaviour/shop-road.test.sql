-- Behaviour test for a shop's road (get_shop_road, store_stages) and its month
-- goal (store_month_goals). Every check raises on a wrong result.
--
-- Rules under test:
--   only delivered and completed orders build the shop: deleted, practice,
--   returned, replaced and handed-out ones never, archived ones do;
--   a stage is reached by the delivery that makes the number, on its day, and is
--   never taken away again;
--   a member reads the road and cannot write a stage; nobody reads another shop's;
--   only the shop's managers set the month's goal, and a goal in sales is seen
--   only by people who may see the shop's money.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.is(p_got text, p_want text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;
CREATE FUNCTION pg_temp.refused(p_sql text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RAISE EXCEPTION 'FAIL %: was allowed', p_label;
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

\set A '''40000000-0000-4000-8000-00000000000a'''
\set B '''40000000-0000-4000-8000-00000000000b'''
\set NEW '''40000000-0000-4000-8000-00000000000c'''
INSERT INTO public.tenants VALUES (:A), (:B), (:NEW);

-- 26 delivered orders, one a day from 1 January, the third marked completed only, the fourth archived.
INSERT INTO public.orders (tenant_id, status, delivered_at, completed_at, is_archived)
SELECT :A, CASE n WHEN 3 THEN 'completed' ELSE 'delivered' END,
       CASE WHEN n <> 3 THEN timestamptz '2026-01-01 12:00+03' + (n - 1) * interval '1 day' END,
       CASE WHEN n = 3 THEN timestamptz '2026-01-03 12:00+03' END, n = 4
  FROM generate_series(1, 26) AS n;
-- None of these was delivered to a customer who ordered.
INSERT INTO public.orders (tenant_id, status, delivered_at, deleted_at, is_test, is_return, is_replacement, take_kind)
SELECT :A, CASE n WHEN 1 THEN 'rejected' ELSE 'delivered' END, timestamptz '2025-12-01 12:00+03',
       CASE n WHEN 2 THEN now() END, n = 3, n = 4, n = 5, CASE n WHEN 6 THEN 'stock' END
  FROM generate_series(1, 6) AS n;
INSERT INTO public.orders (tenant_id, delivered_at) VALUES (:B, now());

SET test.member_of = '40000000-0000-4000-8000-00000000000a';
SET ROLE authenticated;

-- 1. The road ----------------------------------------------------------------
CREATE TEMP TABLE r AS SELECT public.get_shop_road(:A) AS r;
SELECT pg_temp.is(r->>'delivered', '26', 'delivered orders') FROM r;
SELECT pg_temp.is((SELECT string_agg(s->>'at', ' ' ORDER BY n) FROM jsonb_array_elements(r->'stages') WITH ORDINALITY AS x(s, n)),
                  '1 25 100 500 1000 5000 10000', 'the order that starts each stage') FROM r;
SELECT pg_temp.is((SELECT string_agg(((s->>'reached_at')::timestamptz AT TIME ZONE 'Asia/Baghdad')::date::text, ' ' ORDER BY n)
                     FROM jsonb_array_elements(r->'stages') WITH ORDINALITY AS x(s, n)),
                  '2026-01-01 2026-01-25', 'reached by the first and the 25th delivery, on their days') FROM r;
SELECT pg_temp.is((SELECT count(*) FROM public.store_stages)::text, '2', 'both are written down');

-- 2. It never goes down, and is noticed once ----------------------------------
RESET ROLE;
UPDATE public.store_stages SET noticed_at = '2026-02-01';
UPDATE public.orders SET status = 'returned' WHERE tenant_id = :A AND delivered_at > timestamptz '2026-01-10 13:00+03';
SET ROLE authenticated;
CREATE TEMP TABLE later AS SELECT public.get_shop_road(:A) AS r;
SELECT pg_temp.is(r->>'delivered', '10', 'a wave of returns lowers the count') FROM later;
SELECT pg_temp.is((r->'stages'->1->>'noticed_at')::timestamptz::date::text, '2026-02-01', 'and leaves the stage as it was') FROM later;

-- 3. Who may do what ---------------------------------------------------------
SELECT pg_temp.refused(format('INSERT INTO public.store_stages (tenant_id, stage, reached_at) VALUES (%L, 7, now())', :A), 'a member writes a stage');
SELECT pg_temp.refused(format('SELECT public.get_shop_road(%L)', :B), 'a member reads another shop''s road');
RESET ROLE;
SELECT pg_temp.is((SELECT count(*) FROM public.store_stages WHERE tenant_id = :B)::text, '0', 'and nothing was written for it');
SELECT pg_temp.is(has_function_privilege('anon', 'public.get_shop_road(uuid)', 'execute')::text, 'false', 'anon may not call it');
SELECT pg_temp.is(has_table_privilege('anon', 'public.store_stages', 'select')::text, 'false', 'anon may not read stages');
SELECT pg_temp.is(has_table_privilege('anon', 'public.store_month_goals', 'select')::text, 'false', 'anon may not read goals');

-- 4. A shop with nothing delivered yet ----------------------------------------
SET test.member_of = '40000000-0000-4000-8000-00000000000c';
SET ROLE authenticated;
SELECT pg_temp.is((x->>'delivered') || (x->'stages'->0->>'at') || COALESCE(x->'stages'->0->>'reached_at', ' not yet'), '01 not yet', 'a new shop')
  FROM (SELECT public.get_shop_road(:NEW) AS x) q;

-- 5. The month's goal ---------------------------------------------------------
SET test.member_of = '40000000-0000-4000-8000-00000000000a';
SELECT pg_temp.refused(format('INSERT INTO public.store_month_goals (tenant_id, kind, amount) VALUES (%L, ''orders'', 500)', :A), 'an employee sets the goal');
SET test.admin_of = '40000000-0000-4000-8000-00000000000a';
SELECT pg_temp.refused(format('INSERT INTO public.store_month_goals (tenant_id, kind, amount) VALUES (%L, ''sales'', 5000000)', :A), 'a manager with no right to the money sets a goal in sales');
SET test.money_of = '40000000-0000-4000-8000-00000000000a';
INSERT INTO public.store_month_goals (tenant_id, kind, amount) VALUES (:A, 'orders', 500);
INSERT INTO public.store_month_goals (tenant_id, kind, amount) VALUES (:A, 'sales', 5000000)
    ON CONFLICT (tenant_id) DO UPDATE SET kind = EXCLUDED.kind, amount = EXCLUDED.amount;
SELECT pg_temp.is((SELECT kind || amount FROM public.store_month_goals), 'sales5000000', 'the owner reads a goal in sales');
SELECT pg_temp.refused(format('INSERT INTO public.store_month_goals (tenant_id, kind, amount) VALUES (%L, ''orders'', 500)', :B), 'a goal for another shop');

SET test.admin_of = '';
SET test.money_of = '';
SELECT pg_temp.is((SELECT count(*) FROM public.store_month_goals)::text, '0', 'an employee without the money right does not see it');
RESET ROLE;
UPDATE public.store_month_goals SET kind = 'orders', amount = 600;
SET ROLE authenticated;
SELECT pg_temp.is((SELECT amount FROM public.store_month_goals)::text, '600', 'and sees a goal in orders');
SET test.member_of = '40000000-0000-4000-8000-00000000000b';
SELECT pg_temp.is((SELECT count(*) FROM public.store_month_goals)::text, '0', 'another shop sees nothing');
RESET ROLE;
DO $$
BEGIN
  INSERT INTO public.store_month_goals (tenant_id, kind, amount) VALUES ('40000000-0000-4000-8000-00000000000b', 'orders', 100001);
  RAISE EXCEPTION 'FAIL a goal of 100,001 orders was allowed';
EXCEPTION WHEN check_violation THEN NULL;
END $$;
