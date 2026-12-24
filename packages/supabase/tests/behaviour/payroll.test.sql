-- Behaviour test for public.run_payroll and public.void_payroll, run against
-- their newest definitions in packages/supabase/migrations (see run.sh).
-- Every check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Money rule under test:
--   gross = base + order bonus + pending performance bonuses
--   net   = max(0, gross + carried-in rest - absence - advances - penalties)
--   a shortfall becomes a new advance; a part payment leaves the rest owed.

\set ON_ERROR_STOP 1

-- Shop T: admin A, employees E1..E4. Shop T2: admin B, employee F. Viewer V in T.
INSERT INTO public.user_profiles (id, current_tenant_id) VALUES
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001'),
  ('f0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'admin'),
  ('10000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'admin'),
  ('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', 'viewer'),
  ('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'employee'),
  ('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'employee'),
  ('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000003', 'employee'),
  ('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000004', 'employee'),
  ('10000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 'employee');

CREATE FUNCTION pg_temp.act_as(p_user text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user)::text, false);
$$;

CREATE FUNCTION pg_temp.expect_error(p_sql text, p_state text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RAISE EXCEPTION 'FAIL %: expected SQLSTATE %, call succeeded', p_label, p_state;
EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE <> p_state THEN
    RAISE EXCEPTION 'FAIL %: expected SQLSTATE %, got % (%)', p_label, p_state, SQLSTATE, SQLERRM;
  END IF;
END;
$$;

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END;
$$;

SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000001');

-- ── 1. The full formula, and everything pending is consumed ──────────────────
INSERT INTO public.performance_bonuses (tenant_id, employee_id, amount) VALUES
  ('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 30000);
INSERT INTO public.salary_advances (tenant_id, employee_id, amount) VALUES
  ('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 100000);
INSERT INTO public.salary_penalties (tenant_id, employee_id, amount, reason) VALUES
  ('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 10000, 'late');
-- Another shop's pending rows for an employee of that shop must not leak in.
INSERT INTO public.salary_advances (tenant_id, employee_id, amount) VALUES
  ('10000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 999000);

CREATE TEMP TABLE r1 AS
SELECT * FROM public.run_payroll('e0000000-0000-4000-8000-000000000001', '2026-10-01', '2026-10-31',
                                 500000, 40, 20000, 1, 25000);
SELECT pg_temp.check((SELECT gross_salary = 550000 FROM r1), '1 gross = base + order bonus + bonuses');
SELECT pg_temp.check((SELECT net_salary = 415000 FROM r1), '1 net = gross - absence - advances - penalties');
SELECT pg_temp.check((SELECT advances_deducted = 100000 AND penalties_deducted = 10000
                             AND performance_bonuses_total = 30000 AND carried_in = 0 FROM r1), '1 breakdown stored');
SELECT pg_temp.check((SELECT tenant_id = '10000000-0000-4000-8000-000000000001' AND status = 'paid'
                             AND paid_by = 'a0000000-0000-4000-8000-000000000001' AND amount_paid IS NULL FROM r1), '1 record owner, status, payer');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.salary_advances
                                  WHERE employee_id = 'e0000000-0000-4000-8000-000000000001' AND NOT is_deducted), '1 advances consumed');
SELECT pg_temp.check((SELECT bool_and(payroll_id = (SELECT id FROM r1)) FROM public.salary_penalties
                       WHERE employee_id = 'e0000000-0000-4000-8000-000000000001'), '1 penalties tied to the record');
SELECT pg_temp.check((SELECT NOT is_deducted FROM public.salary_advances
                       WHERE employee_id = 'f0000000-0000-4000-8000-000000000001'), '1 other shop untouched');

-- ── 2. A second paid payroll over the same days is refused ───────────────────
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('e0000000-0000-4000-8000-000000000001', '2026-10-15', '2026-11-14', 500000, 0, 0, 0, 0)$q$,
                            '23P01', '2 overlapping period');

-- ── 3. Void hands everything back; the same month can then be paid again ─────
SELECT public.void_payroll((SELECT id FROM r1));
SELECT pg_temp.check((SELECT status = 'voided' FROM public.payroll_records WHERE id = (SELECT id FROM r1)), '3 record voided');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.salary_advances
                       WHERE employee_id = 'e0000000-0000-4000-8000-000000000001' AND NOT is_deducted AND payroll_id IS NULL), '3 advance pending again');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.performance_bonuses
                       WHERE employee_id = 'e0000000-0000-4000-8000-000000000001' AND NOT is_applied), '3 bonus pending again');
SELECT pg_temp.expect_error(format('SELECT public.void_payroll(%L)', (SELECT id FROM r1)), '22023', '3 void twice');
CREATE TEMP TABLE r1b AS
SELECT * FROM public.run_payroll('e0000000-0000-4000-8000-000000000001', '2026-10-01', '2026-10-31',
                                 500000, 40, 20000, 1, 25000);
SELECT pg_temp.check((SELECT net_salary = 415000 FROM r1b), '3 re-run gives the same net');

-- ── 4. Deductions above earnings carry over as a new advance ─────────────────
INSERT INTO public.salary_advances (tenant_id, employee_id, amount) VALUES
  ('10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 150000);
CREATE TEMP TABLE r2 AS
SELECT * FROM public.run_payroll('e0000000-0000-4000-8000-000000000002', '2026-10-01', '2026-10-31',
                                 100000, 0, 0, 0, 0);
SELECT pg_temp.check((SELECT net_salary = 0 FROM r2), '4 net never below zero');
SELECT pg_temp.check((SELECT amount = 50000 FROM public.salary_advances
                       WHERE carried_from_payroll_id = (SELECT id FROM r2) AND NOT is_deducted), '4 shortfall carried as advance');
CREATE TEMP TABLE r2b AS
SELECT * FROM public.run_payroll('e0000000-0000-4000-8000-000000000002', '2026-11-01', '2026-11-30',
                                 100000, 0, 0, 0, 0);
SELECT pg_temp.check((SELECT net_salary = 50000 AND advances_deducted = 50000 FROM r2b), '4 next month takes the carried advance');
SELECT pg_temp.expect_error(format('SELECT public.void_payroll(%L)', (SELECT id FROM r2)), '22023', '4 void the earlier one first is refused');

-- ── 5. A part payment leaves the rest owed into the next payroll ─────────────
CREATE TEMP TABLE r3 AS
SELECT * FROM public.run_payroll('e0000000-0000-4000-8000-000000000003', '2026-10-01', '2026-10-31',
                                 300000, 0, 0, 0, 0, NULL, 'cash', 250000);
SELECT pg_temp.check((SELECT net_salary = 300000 AND amount_paid = 250000 FROM r3), '5 part payment recorded');
SELECT pg_temp.check((SELECT amount = 50000 FROM public.performance_bonuses
                       WHERE carried_from_payroll_id = (SELECT id FROM r3) AND NOT is_applied), '5 rest owed');
CREATE TEMP TABLE r3b AS
SELECT * FROM public.run_payroll('e0000000-0000-4000-8000-000000000003', '2026-11-01', '2026-11-30',
                                 300000, 0, 0, 0, 0);
SELECT pg_temp.check((SELECT gross_salary = 300000 AND carried_in = 50000 AND net_salary = 350000 FROM r3b),
                     '5 rest paid next month, outside gross');
SELECT pg_temp.expect_error(format('SELECT public.void_payroll(%L)', (SELECT id FROM r3)), '22023', '5 void after rest was paid is refused');

-- ── 6. Bad inputs are refused ────────────────────────────────────────────────
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('e0000000-0000-4000-8000-000000000004', '2026-10-01', '2026-10-31', -1, 0, 0, 0, 0)$q$, '22023', '6 negative base');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('e0000000-0000-4000-8000-000000000004', '2026-10-31', '2026-10-01', 1, 0, 0, 0, 0)$q$, '22023', '6 reversed period');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('e0000000-0000-4000-8000-000000000004', '2026-10-01', '2026-10-31', 1000, 0, 0, 0, 0, NULL, 'cash', 1001)$q$, '22023', '6 paid more than net');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('e0000000-0000-4000-8000-000000000004', '2026-10-01', '2026-10-31', 1000, 0, 0, 0, 0, NULL, 'cash', 10.5)$q$, '22023', '6 fractional payment');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('f0000000-0000-4000-8000-000000000001', '2026-10-01', '2026-10-31', 1000, 0, 0, 0, 0)$q$, '42501', '6 employee of another shop');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.payroll_records WHERE employee_id = 'e0000000-0000-4000-8000-000000000004'), '6 nothing written');

-- ── 7. Only an admin of the active shop may run or void ──────────────────────
SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('e0000000-0000-4000-8000-000000000004', '2026-10-01', '2026-10-31', 1000, 0, 0, 0, 0)$q$, '42501', '7 viewer cannot run');
SELECT pg_temp.expect_error(format('SELECT public.void_payroll(%L)', (SELECT id FROM r1b)), '42501', '7 viewer cannot void');
SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000002');
SELECT pg_temp.expect_error(format('SELECT public.void_payroll(%L)', (SELECT id FROM r1b)), 'P0002', '7 other shop admin cannot see it');
SELECT pg_temp.check((SELECT status = 'paid' FROM public.payroll_records WHERE id = (SELECT id FROM r1b)), '7 record still paid');

-- ── 8. The orders each payroll paid (20261224163128) ─────────────────────────
-- Shop T, new employees E5 (paid by period before the list) and E6..E8.
INSERT INTO public.tenants VALUES ('10000000-0000-4000-8000-000000000001'), ('10000000-0000-4000-8000-000000000002');
INSERT INTO public.user_profiles (id, current_tenant_id)
SELECT ('e0000000-0000-4000-8000-00000000000' || n)::uuid, '10000000-0000-4000-8000-000000000001' FROM generate_series(5, 8) n;
INSERT INTO public.tenant_members (tenant_id, user_id, role)
SELECT '10000000-0000-4000-8000-000000000001', ('e0000000-0000-4000-8000-00000000000' || n)::uuid, 'employee' FROM generate_series(5, 8) n;
SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000001');

CREATE FUNCTION pg_temp.o(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('0a000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.e(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('e0000000-0000-4000-8000-00000000000' || n)::uuid $$;
-- Orders finished n days ago, Baghdad noon.
CREATE FUNCTION pg_temp.add_order(n int, p_days int, p_tenant uuid DEFAULT '10000000-0000-4000-8000-000000000001') RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.orders (id, tenant_id, completed_at, created_at)
  VALUES (pg_temp.o(n), p_tenant, ((now() AT TIME ZONE 'Asia/Baghdad')::date - p_days + time '12:00') AT TIME ZONE 'Asia/Baghdad', now() - interval '60 days');
$$;
CREATE FUNCTION pg_temp.d(p_days int) RETURNS date LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'Asia/Baghdad')::date - p_days $$;
CREATE FUNCTION pg_temp.has(p_key text, p_emp int, p_order int) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce(public.payroll_order_facts('10000000-0000-4000-8000-000000000001', pg_temp.d(30), pg_temp.d(0))
                  -> p_key -> pg_temp.e(p_emp)::text ? pg_temp.o(p_order)::text, false);
$$;
SELECT pg_temp.add_order(1, 20), pg_temp.add_order(2, 19), pg_temp.add_order(3, 9), pg_temp.add_order(4, 9),
       pg_temp.add_order(5, 3), pg_temp.add_order(9, 9, '10000000-0000-4000-8000-000000000002');

-- E6 is paid for orders 1 and 2; the record and the list agree.
CREATE TEMP TABLE r8 AS
SELECT * FROM public.run_payroll(pg_temp.e(6), pg_temp.d(21), pg_temp.d(11), 0, 2, 2000, 0, 0, NULL, 'cash', NULL,
                                 ARRAY[pg_temp.o(1), pg_temp.o(2)], 'all');
SELECT pg_temp.check((SELECT orders_counted = 'all' FROM r8), '8 record says how it counted');
SELECT pg_temp.check((SELECT count(*) = 2 FROM public.payroll_orders WHERE payroll_id = (SELECT id FROM r8) AND employee_id = pg_temp.e(6)), '8 one row per paid order');
SELECT pg_temp.check(pg_temp.has('settled', 6, 1) AND NOT pg_temp.has('settled', 7, 1), '8 paid to E6 only');
SELECT pg_temp.check(NOT pg_temp.has('late', 6, 1), '8 a paid order is not late');

-- PT-5: an order finished on a paid day after the payroll ran is still owed.
SELECT pg_temp.add_order(6, 11);
SELECT pg_temp.check(pg_temp.has('late', 6, 6) AND NOT pg_temp.has('settled', 6, 6), '8 late order on payday is owed');
SELECT pg_temp.check(NOT pg_temp.has('late', 6, 3), '8 an order after the last paid day is not late, it is in the next period');
UPDATE public.orders SET refund_status = 'refunded' WHERE id = pg_temp.o(6);
SELECT pg_temp.check(NOT pg_temp.has('late', 6, 6), '8 a refunded order is not owed');
UPDATE public.orders SET refund_status = 'none', take_kind = 'gift' WHERE id = pg_temp.o(6);
SELECT pg_temp.check(NOT pg_temp.has('late', 6, 6), '8 a gift is not owed');
UPDATE public.orders SET take_kind = NULL WHERE id = pg_temp.o(6);

-- PT-10: reopened and completed again in the next period, order 1 is not paid twice.
UPDATE public.orders SET completed_at = (pg_temp.d(5) + time '12:00') AT TIME ZONE 'Asia/Baghdad' WHERE id = pg_temp.o(1);
SELECT pg_temp.check(pg_temp.has('settled', 6, 1), '8 completed again, still paid');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll(pg_temp.e(6), pg_temp.d(10), pg_temp.d(0), 0, 1, 1000, 0, 0, NULL, 'cash', NULL, ARRAY[pg_temp.o(1)], 'all')$q$,
                            '55000', '8 a paid order is refused');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.payroll_records WHERE employee_id = pg_temp.e(6)), '8 the refused run wrote nothing');

-- Wrong lists are refused.
SELECT pg_temp.expect_error($q$SELECT public.run_payroll(pg_temp.e(7), pg_temp.d(10), pg_temp.d(0), 0, 2, 0, 0, 0, NULL, 'cash', NULL, ARRAY[pg_temp.o(3)], 'all')$q$, '22023', '8 count and list differ');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll(pg_temp.e(7), pg_temp.d(10), pg_temp.d(0), 0, 2, 0, 0, 0, NULL, 'cash', NULL, ARRAY[pg_temp.o(3), pg_temp.o(3)], 'all')$q$, '22023', '8 the same order twice');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll(pg_temp.e(7), pg_temp.d(10), pg_temp.d(0), 0, 1, 0, 0, 0, NULL, 'cash', NULL, ARRAY[pg_temp.o(3)], 'mine')$q$, '22023', '8 unknown rule');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll(pg_temp.e(7), pg_temp.d(10), pg_temp.d(0), 0, 1, 0, 0, 0, NULL, 'cash', NULL, ARRAY[pg_temp.o(9)], 'all')$q$, '55000', '8 an order of another shop');
UPDATE public.orders SET status = 'in_transit' WHERE id = pg_temp.o(3);
SELECT pg_temp.expect_error($q$SELECT public.run_payroll(pg_temp.e(7), pg_temp.d(10), pg_temp.d(0), 0, 1, 0, 0, 0, NULL, 'cash', NULL, ARRAY[pg_temp.o(3)], 'all')$q$, '55000', '8 an order that is not completed');
UPDATE public.orders SET status = 'completed' WHERE id = pg_temp.o(3);

-- The next payroll takes the late one along; voiding it gives both back.
CREATE TEMP TABLE r8b AS
SELECT * FROM public.run_payroll(pg_temp.e(6), pg_temp.d(10), pg_temp.d(0), 0, 2, 2000, 0, 0, NULL, 'cash', NULL,
                                 ARRAY[pg_temp.o(3), pg_temp.o(6)], 'all');
SELECT pg_temp.check(pg_temp.has('settled', 6, 6) AND NOT pg_temp.has('late', 6, 6), '8 late order now paid');
SELECT pg_temp.check(pg_temp.has('late', 6, 4), '8 an order left out of the list stays owed');
SELECT public.void_payroll((SELECT id FROM r8b));
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.payroll_orders WHERE payroll_id = (SELECT id FROM r8b)), '8 void releases its orders');
SELECT pg_temp.check(pg_temp.has('late', 6, 6) AND NOT pg_temp.has('settled', 6, 3) AND pg_temp.has('settled', 6, 2), '8 only its own orders');

-- ── 9. Payrolls from before the list: their days stay paid whole ─────────────
SELECT public.run_payroll(pg_temp.e(5), pg_temp.d(21), pg_temp.d(11), 0, 2, 2000, 0, 0);
SELECT pg_temp.check((SELECT orders_counted IS NULL FROM public.payroll_records WHERE employee_id = pg_temp.e(5)), '9 a run without a list stays a period record');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.payroll_orders WHERE employee_id = pg_temp.e(5)), '9 and writes no list');
SELECT pg_temp.check(pg_temp.has('settled', 5, 2) AND pg_temp.has('settled', 5, 6), '9 every order of those days is paid');
SELECT pg_temp.check(NOT pg_temp.has('late', 5, 2) AND NOT pg_temp.has('late', 5, 6), '9 none of them is owed');
-- Order 1 was first completed inside those days, then again later.
SELECT pg_temp.check(NOT pg_temp.has('settled', 5, 1), '9 no trace of the first completion');
INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_at)
SELECT pg_temp.o(1), 'delivered', 'completed', (pg_temp.d(20) + time '12:00') AT TIME ZONE 'Asia/Baghdad';
SELECT pg_temp.check(pg_temp.has('settled', 5, 1), '9 completed again, still paid by the old payroll');
SELECT pg_temp.expect_error($q$SELECT public.run_payroll(pg_temp.e(5), pg_temp.d(10), pg_temp.d(0), 0, 1, 1000, 0, 0, NULL, 'cash', NULL, ARRAY[pg_temp.o(1)], 'all')$q$, '55000', '9 and refused in a new one');
-- Orders from before the first payroll with a list never appear.
SELECT public.run_payroll(pg_temp.e(7), pg_temp.d(4), pg_temp.d(1), 0, 1, 1000, 0, 0, NULL, 'cash', NULL, ARRAY[pg_temp.o(5)], 'all');
SELECT pg_temp.check(NOT pg_temp.has('late', 7, 3) AND NOT pg_temp.has('late', 7, 2), '9 nothing older than the first listed payroll');

-- ── 10. Counted by who moved it last ─────────────────────────────────────────
SELECT public.run_payroll(pg_temp.e(8), pg_temp.d(10), pg_temp.d(2), 0, 1, 1000, 0, 0, NULL, 'cash', NULL, ARRAY[pg_temp.o(3)], 'last_touched');
SELECT pg_temp.check(pg_temp.has('settled', 8, 4) AND NOT pg_temp.has('late', 8, 4), '10 another person''s order is not owed to E8');
SELECT pg_temp.check(NOT pg_temp.has('settled', 6, 4), '10 and still open for the others');

-- ── 11. Returns after payday, till days, and who may read ────────────────────
INSERT INTO public.orders (id, tenant_id, status, is_return, original_order_id, created_at) VALUES
  (pg_temp.o(20), '10000000-0000-4000-8000-000000000001', 'refunded', true, pg_temp.o(2), now() + interval '1 hour'),
  (pg_temp.o(21), '10000000-0000-4000-8000-000000000001', 'refund_failed', true, pg_temp.o(2), now() + interval '1 hour'),
  (pg_temp.o(24), '10000000-0000-4000-8000-000000000001', 'cancelled', true, pg_temp.o(2), now() + interval '1 hour'),
  (pg_temp.o(22), '10000000-0000-4000-8000-000000000001', 'refunded', true, pg_temp.o(2), now() - interval '5 days'),
  (pg_temp.o(23), '10000000-0000-4000-8000-000000000001', 'refunded', true, pg_temp.o(4), now() + interval '1 hour');
SELECT pg_temp.check(pg_temp.has('returned', 6, 20), '11 a return after payday shows');
SELECT pg_temp.check(NOT pg_temp.has('returned', 6, 21) AND NOT pg_temp.has('returned', 6, 24) AND NOT pg_temp.has('returned', 6, 22), '11 not a failed one, not one from before the payroll');
SELECT pg_temp.check(NOT pg_temp.has('returned', 6, 23) AND NOT pg_temp.has('returned', 8, 23), '11 not for an order they were not paid for');
INSERT INTO public.till_clock VALUES
  ('10000000-0000-4000-8000-000000000001', pg_temp.e(8), (pg_temp.d(3) + time '01:00') AT TIME ZONE 'Asia/Baghdad', NULL),
  ('10000000-0000-4000-8000-000000000002', pg_temp.e(8), (pg_temp.d(4) + time '10:00') AT TIME ZONE 'Asia/Baghdad', NULL);
INSERT INTO public.orders (tenant_id, till_session_id, entered_by, created_at, completed_at) VALUES
  ('10000000-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.e(8), (pg_temp.d(2) + time '23:30') AT TIME ZONE 'Asia/Baghdad', now());
SELECT pg_temp.check((SELECT public.payroll_order_facts('10000000-0000-4000-8000-000000000001', pg_temp.d(30), pg_temp.d(0)) -> 'till_days' -> pg_temp.e(8)::text)
                     = jsonb_build_array(pg_temp.d(3), pg_temp.d(2)), '11 clock-ins and till sales by Baghdad day, this shop only');

SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000003');
SELECT pg_temp.check(pg_temp.has('settled', 6, 2), '11 someone who may see money may read');
SELECT pg_temp.act_as('e0000000-0000-4000-8000-000000000006');
SELECT pg_temp.expect_error($q$SELECT pg_temp.has('settled', 6, 2)$q$, '42501', '11 an employee may not');
SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000002');
SELECT pg_temp.expect_error($q$SELECT pg_temp.has('settled', 6, 2)$q$, '42501', '11 nor another shop''s admin');
SELECT pg_temp.check(NOT has_table_privilege('authenticated', 'public.payroll_orders', 'SELECT,INSERT,UPDATE,DELETE')
                     AND NOT has_table_privilege('anon', 'public.payroll_orders', 'SELECT,INSERT,UPDATE,DELETE'), '11 the list is for functions only');
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.payroll_settled_orders(uuid, uuid[])', 'EXECUTE')
                     AND NOT has_function_privilege('anon', 'public.payroll_order_facts(uuid, date, date)', 'EXECUTE')
                     AND has_function_privilege('authenticated', 'public.payroll_order_facts(uuid, date, date)', 'EXECUTE'), '11 function rights');

-- ── 12. Payroll is a paid tool, and closes while the shop has not paid ─────────
SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
SET test.plan = 'starter';
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('e0000000-0000-4000-8000-000000000004', '2026-10-01', '2026-10-31', 1000, 0, 0, 0, 0)$q$, 'P0001', '12 not on the Start plan');
RESET test.plan;
SET test.locked = 'yes';
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('e0000000-0000-4000-8000-000000000004', '2026-10-01', '2026-10-31', 1000, 0, 0, 0, 0)$q$, '42501', '12 not while unpaid');
RESET test.locked;
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.payroll_records WHERE employee_id = 'e0000000-0000-4000-8000-000000000004'), '12 nothing written');

-- ── 13. The server has no shop of its own to pay ──────────────────────────────
SELECT set_config('request.jwt.claims', '{}', false);
BEGIN;
SET LOCAL ROLE service_role;
SELECT pg_temp.expect_error($q$SELECT public.run_payroll('e0000000-0000-4000-8000-000000000004', '2026-10-01', '2026-10-31', 1000, 0, 0, 0, 0)$q$, '42501', '13 no signed-in person');
COMMIT;

SELECT 'payroll: all checks passed' AS result;
