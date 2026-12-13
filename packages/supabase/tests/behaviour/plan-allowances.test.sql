-- Start's monthly allowances (plans phase 2, round 5): 10 chat photos read
-- into orders and 4 Prime statements a Baghdad month; Team and trials have
-- no limit. S: a paying Start shop. T: a Team shop. R: Start on trial.

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.raised(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE _state text; _msg text;
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS _state = RETURNED_SQLSTATE, _msg = MESSAGE_TEXT;
  RETURN _state || '/' || _msg;
END $$;

INSERT INTO public.tenants (id, plan, status) VALUES
  ('60000000-0000-4000-8000-000000000001', 'starter', 'active'),
  ('60000000-0000-4000-8000-000000000002', 'growth', 'active'),
  ('60000000-0000-4000-8000-000000000003', 'starter', 'trial');

-- 1. The numbers: Start has 10 reads and 4 statements, the rest none.
SELECT pg_temp.check((SELECT monthly_screenshot_reads = 10 AND monthly_prime_statements = 4 FROM public.plan_limits WHERE plan = 'starter'), 'Start has 10 reads and 4 statements');
SELECT pg_temp.check((SELECT bool_and(monthly_screenshot_reads IS NULL AND monthly_prime_statements IS NULL) FROM public.plan_limits WHERE plan <> 'starter'), 'other plans have no limit');
SELECT pg_temp.check((SELECT min_plan = 'growth' FROM public.plan_features WHERE feature_key = 'orders.screenshots'), 'orders.screenshots opens on Team');
SELECT pg_temp.check((SELECT min_plan = 'growth' FROM public.plan_features WHERE feature_key = 'prime.statements'), 'prime.statements opens on Team');
SELECT pg_temp.check(public.plan_month_start() = date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad', 'the month starts in Baghdad');

-- 2. Start takes 10 reads, the 11th is refused and nothing more is counted.
SELECT public.take_screenshot_read('60000000-0000-4000-8000-000000000001') FROM generate_series(1, 9);
SELECT pg_temp.check((public.take_screenshot_read('60000000-0000-4000-8000-000000000001')->>'used')::int = 10, 'the 10th read is taken');
SELECT pg_temp.check(
  public.take_screenshot_read('60000000-0000-4000-8000-000000000001') @> '{"allowed": false, "used": 10, "limit": 10}',
  'the 11th read is refused with the numbers');
SELECT pg_temp.check((SELECT used FROM public.plan_usage WHERE tenant_id = '60000000-0000-4000-8000-000000000001') = 10, 'a refused read is not counted');
SELECT pg_temp.check(public.plan_allowance('60000000-0000-4000-8000-000000000001', 'screenshot_reads') = '{"kind": "screenshot_reads", "used": 10, "limit": 10}', 'the allowance reads 10 of 10');

-- 3. A read that never happened is given back; never below zero.
SELECT public.give_back_screenshot_read('60000000-0000-4000-8000-000000000001', public.plan_month_start()::date);
SELECT pg_temp.check((public.take_screenshot_read('60000000-0000-4000-8000-000000000001')->>'allowed')::boolean, 'a given-back read can be taken again');
SELECT public.give_back_screenshot_read('60000000-0000-4000-8000-000000000002', public.plan_month_start()::date);
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.plan_usage WHERE tenant_id = '60000000-0000-4000-8000-000000000002'), 'giving back nothing writes nothing');

-- 4. Last month's reads do not count.
UPDATE public.plan_usage SET month = (public.plan_month_start() - interval '1 day')::date WHERE tenant_id = '60000000-0000-4000-8000-000000000001';
SELECT pg_temp.check(public.take_screenshot_read('60000000-0000-4000-8000-000000000001') @> '{"allowed": true, "used": 1}', 'a new month starts at zero');

-- 5. Team and a Start shop on trial have no limit, and are still counted.
SELECT public.take_screenshot_read('60000000-0000-4000-8000-000000000002') FROM generate_series(1, 12);
SELECT pg_temp.check(public.take_screenshot_read('60000000-0000-4000-8000-000000000002') @> '{"allowed": true, "used": 13}', 'Team reads past 10');
SELECT pg_temp.check(public.plan_allowance('60000000-0000-4000-8000-000000000002', 'screenshot_reads')->'limit' = 'null', 'Team has no limit');
SELECT public.take_screenshot_read('60000000-0000-4000-8000-000000000003') FROM generate_series(1, 11);
SELECT pg_temp.check((public.take_screenshot_read('60000000-0000-4000-8000-000000000003')->>'allowed')::boolean, 'Start on trial reads as Team');

-- 6. Statements: Start imports 4 a month; an undone one gives its place back;
--    the 5th is refused; Team imports any number.
-- One from last month does not count.
INSERT INTO public.delivery_imports (tenant_id, receipt_number, status, created_at)
VALUES ('60000000-0000-4000-8000-000000000001', 'OLD', 'confirmed', public.plan_month_start() - interval '1 hour');
INSERT INTO public.delivery_imports (tenant_id, receipt_number, status)
SELECT '60000000-0000-4000-8000-000000000001', 'R' || g, 'confirmed' FROM generate_series(1, 4) g;
SELECT pg_temp.check(public.plan_allowance('60000000-0000-4000-8000-000000000001', 'prime_statements') = '{"kind": "prime_statements", "used": 4, "limit": 4}', 'the allowance reads 4 of 4');
SELECT pg_temp.check(
  pg_temp.raised($$INSERT INTO public.delivery_imports (tenant_id, receipt_number, status) VALUES ('60000000-0000-4000-8000-000000000001', 'R5', 'confirmed')$$) = 'P0001/plan_limit_statements',
  'the 5th statement is refused');
UPDATE public.delivery_imports SET status = 'cancelled' WHERE receipt_number = 'R4';
INSERT INTO public.delivery_imports (tenant_id, receipt_number, status) VALUES ('60000000-0000-4000-8000-000000000001', 'R4', 'confirmed');
SELECT pg_temp.check((SELECT count(*) FROM public.delivery_imports WHERE receipt_number = 'R4') = 2, 'an undone import gives its place back');
INSERT INTO public.delivery_imports (tenant_id, receipt_number, status)
SELECT '60000000-0000-4000-8000-000000000002', 'T' || g, 'confirmed' FROM generate_series(1, 6) g;
SELECT pg_temp.check((SELECT count(*) FROM public.delivery_imports WHERE tenant_id = '60000000-0000-4000-8000-000000000002') = 6, 'Team imports any number');

-- 7. Who may read and who may count.
SELECT set_config('test.role', 'authenticated', false);
SELECT set_config('test.member_of', '60000000-0000-4000-8000-000000000001', false);
SELECT pg_temp.check((public.plan_allowance('60000000-0000-4000-8000-000000000001', 'prime_statements')->>'used')::int = 4, 'a member reads their shop''s allowance');
SELECT pg_temp.check(pg_temp.raised($$SELECT public.plan_allowance('60000000-0000-4000-8000-000000000002', 'screenshot_reads')$$) LIKE '42501/%', 'another shop''s allowance is refused');
SELECT pg_temp.check(pg_temp.raised($$SELECT public.take_screenshot_read('60000000-0000-4000-8000-000000000001')$$) LIKE '42501/%', 'a signed-in user cannot take a read');
SELECT pg_temp.check(pg_temp.raised($$SELECT public.give_back_screenshot_read('60000000-0000-4000-8000-000000000001', current_date)$$) LIKE '42501/%', 'a signed-in user cannot give one back');
SELECT set_config('test.role', '', false);
SELECT set_config('test.member_of', '', false);
SELECT pg_temp.check(pg_temp.raised($$SELECT public.plan_allowance('60000000-0000-4000-8000-000000000001', 'other')$$) LIKE '22023/%', 'an unknown allowance is refused');

-- 8. Grants: members read the counter, only the server writes it or counts.
SELECT pg_temp.check(has_table_privilege('authenticated', 'public.plan_usage', 'SELECT'), 'members may read the counter');
SELECT pg_temp.check(NOT has_table_privilege('authenticated', 'public.plan_usage', 'INSERT,UPDATE,DELETE'), 'members may not write the counter');
SELECT pg_temp.check(NOT has_table_privilege('anon', 'public.plan_usage', 'SELECT'), 'anon reads nothing');
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.take_screenshot_read(uuid)', 'EXECUTE'), 'members cannot call take');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.plan_allowance(uuid, text)', 'EXECUTE'), 'anon cannot read allowances');
SELECT pg_temp.check((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.plan_usage'::regclass), 'the counter has row level security');
