-- Payroll keeps the list of orders it paid (money audit round 1: PT-5, PT-7
-- option B, PT-10; the reads for PT-9, PT-12 and PT-13).
--
-- A payroll stored only its days and an order count. An order completed later
-- on payday was paid by nobody, and one reopened and completed again was paid
-- twice. Now each payroll writes one row per order it paid, per employee, and
-- an order counts for a person's pay when it is completed and not yet paid to
-- that person.
--
-- Payrolls from before this have no list: payroll_records.orders_counted stays
-- NULL for them and their days keep counting as paid whole, so none of their
-- orders can be paid again. No row is backfilled.

CREATE TABLE public.payroll_orders (
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    employee_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    order_id    uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    payroll_id  uuid NOT NULL REFERENCES public.payroll_records(id) ON DELETE CASCADE,
    -- One order pays one person once.
    PRIMARY KEY (employee_id, order_id)
);
CREATE INDEX payroll_orders_order_idx ON public.payroll_orders (order_id);
CREATE INDEX payroll_orders_payroll_idx ON public.payroll_orders (payroll_id);
CREATE INDEX payroll_orders_tenant_idx ON public.payroll_orders (tenant_id);

COMMENT ON TABLE public.payroll_orders IS
    'The orders each payroll paid, per employee. Written by run_payroll, released by void_payroll, read through payroll_order_facts.';

ALTER TABLE public.payroll_orders ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: functions only.
REVOKE ALL ON public.payroll_orders FROM PUBLIC, anon, authenticated;

ALTER TABLE public.payroll_records
    ADD COLUMN orders_counted text CHECK (orders_counted IN ('all', 'last_touched'));
COMMENT ON COLUMN public.payroll_records.orders_counted IS
    'How the listed orders were picked: all of the shop''s, or those this person moved last. NULL: a payroll with no order list, its days count as paid whole.';

-- Of the given orders, the ones each employee has nothing more coming for.
--   paid = true   a payroll paid them: listed, or completed on a day of a
--                 payroll that has no list (also when completed again since)
--   paid = false  counted for someone else: completed inside a payroll of this
--                 person that counted only the orders they moved last
CREATE FUNCTION public.payroll_settled_orders(_tenant uuid, _orders uuid[])
RETURNS TABLE (employee_id uuid, order_id uuid, paid_at timestamptz, paid boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    WITH done AS (
        SELECT o.id AS order_id, o.completed_at AS at
          FROM public.orders o
         WHERE o.tenant_id = _tenant AND o.id = ANY (_orders) AND o.completed_at IS NOT NULL
        UNION
        SELECT h.order_id, h.changed_at
          FROM public.order_status_history h
          JOIN public.orders o ON o.id = h.order_id AND o.tenant_id = _tenant
         WHERE h.order_id = ANY (_orders) AND h.to_status = 'completed'
    )
    SELECT po.employee_id, po.order_id, r.paid_at, true
      FROM public.payroll_orders po
      JOIN public.payroll_records r ON r.id = po.payroll_id
     WHERE po.tenant_id = _tenant AND po.order_id = ANY (_orders)
    UNION
    SELECT r.employee_id, d.order_id, r.paid_at, r.orders_counted IS NULL
      FROM public.payroll_records r
      JOIN done d ON d.at >= (r.period_start::timestamp AT TIME ZONE 'Asia/Baghdad')
                 AND d.at < ((r.period_end + 1)::timestamp AT TIME ZONE 'Asia/Baghdad')
     WHERE r.tenant_id = _tenant AND r.status = 'paid'
       AND (r.orders_counted IS NULL OR (r.orders_counted = 'last_touched' AND d.at <= r.paid_at));
$function$;
REVOKE ALL ON FUNCTION public.payroll_settled_orders(uuid, uuid[]) FROM PUBLIC, anon, authenticated;

-- What /salaries needs to know per employee, for orders completed on the
-- Baghdad days p_from..p_to and those with the courier now. Each key maps an
-- employee id to a list:
--   settled   order ids already paid to them, or counted for someone else
--   late      order ids completed on or before their last paid day and still
--             unpaid: finished after the payroll ran, or on days no payroll
--             covers any more. Never older than the payrolls without a list,
--             nor than the first payroll with one, nor than their join day.
--   returned  return order ids made after the payroll that paid the original
--   till_days days they clocked in or sold at a till
CREATE FUNCTION public.payroll_order_facts(p_tenant_id uuid, p_from date, p_to date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_from timestamptz := p_from::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_to timestamptz := (p_to + 1)::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_settled jsonb;
    v_late jsonb;
    v_returned jsonb;
    v_till jsonb;
BEGIN
    -- The page's own rule (route-permissions: /salaries).
    IF NOT public.has_tenant_permission(p_tenant_id, 'system.financials.view') THEN
        RAISE EXCEPTION 'not allowed to see payroll' USING ERRCODE = '42501';
    END IF;

    SELECT coalesce(jsonb_object_agg(x.employee_id, x.ids), '{}') INTO v_settled FROM (
        SELECT s.employee_id, jsonb_agg(DISTINCT s.order_id) AS ids
          FROM public.payroll_settled_orders(p_tenant_id, ARRAY(
                   SELECT o.id FROM public.orders o
                    WHERE o.tenant_id = p_tenant_id AND o.deleted_at IS NULL
                      AND (o.status IN ('in_transit', 'delivered')
                           OR (o.status = 'completed' AND o.completed_at >= v_from AND o.completed_at < v_to)))) s
         GROUP BY s.employee_id) x;

    WITH paid_until AS (
        SELECT r.employee_id,
               max(r.period_end) FILTER (WHERE r.status = 'paid') AS last_day,
               max(r.period_end) FILTER (WHERE r.status = 'paid' AND r.orders_counted IS NULL) AS last_unlisted_day,
               min(r.period_start) FILTER (WHERE r.orders_counted IS NOT NULL) AS first_listed_day
          FROM public.payroll_records r
         WHERE r.tenant_id = p_tenant_id
         GROUP BY r.employee_id
    ), look AS (
        SELECT p.employee_id,
               greatest(coalesce(p.last_unlisted_day + 1, p.first_listed_day),
                        (coalesce(tm.joined_at, tm.invited_at) AT TIME ZONE 'Asia/Baghdad')::date)::timestamp AT TIME ZONE 'Asia/Baghdad' AS from_at,
               (p.last_day + 1)::timestamp AT TIME ZONE 'Asia/Baghdad' AS to_at
          FROM paid_until p
          JOIN public.tenant_members tm ON tm.tenant_id = p_tenant_id AND tm.user_id = p.employee_id AND tm.status = 'active'
         WHERE p.last_day IS NOT NULL
    ), unlisted AS (
        SELECT l.employee_id, o.id
          FROM look l
          JOIN public.orders o ON o.tenant_id = p_tenant_id AND o.status = 'completed'
                              AND o.completed_at >= l.from_at AND o.completed_at < l.to_at
         WHERE o.deleted_at IS NULL AND NOT coalesce(o.is_test, false) AND o.take_kind IS NULL
           AND NOT coalesce(o.is_return, false) AND NOT coalesce(o.is_replacement, false)
           AND coalesce(o.refund_status, 'none') NOT IN ('refunded', 'pending')
           AND NOT EXISTS (SELECT 1 FROM public.payroll_orders po WHERE po.employee_id = l.employee_id AND po.order_id = o.id)
    ), settled AS (
        SELECT s.employee_id, s.order_id
          FROM public.payroll_settled_orders(p_tenant_id, ARRAY(SELECT DISTINCT u.id FROM unlisted u)) s
    )
    SELECT coalesce(jsonb_object_agg(x.employee_id, x.ids), '{}') INTO v_late FROM (
        SELECT u.employee_id, jsonb_agg(u.id) AS ids
          FROM unlisted u
         WHERE NOT EXISTS (SELECT 1 FROM settled s WHERE s.employee_id = u.employee_id AND s.order_id = u.id)
         GROUP BY u.employee_id) x;

    -- A refund that failed or was refused is not a return (use-salaries: refundedOriginals).
    WITH back AS (
        SELECT o.id, o.original_order_id, o.created_at
          FROM public.orders o
         WHERE o.tenant_id = p_tenant_id AND o.is_return AND o.original_order_id IS NOT NULL
           AND o.deleted_at IS NULL AND NOT coalesce(o.is_test, false)
           AND o.status NOT IN ('refund_failed', 'rejected')
    )
    SELECT coalesce(jsonb_object_agg(x.employee_id, x.ids), '{}') INTO v_returned FROM (
        SELECT s.employee_id, jsonb_agg(DISTINCT b.id) AS ids
          FROM public.payroll_settled_orders(p_tenant_id, ARRAY(SELECT DISTINCT back.original_order_id FROM back)) s
          JOIN back b ON b.original_order_id = s.order_id AND b.created_at > s.paid_at
         WHERE s.paid
         GROUP BY s.employee_id) x;

    SELECT coalesce(jsonb_object_agg(x.user_id, x.days), '{}') INTO v_till FROM (
        SELECT d.user_id, jsonb_agg(DISTINCT d.day) AS days
          FROM (SELECT c.user_id, (c.clock_in AT TIME ZONE 'Asia/Baghdad')::date AS day
                  FROM public.till_clock c
                 WHERE c.tenant_id = p_tenant_id AND c.clock_in >= v_from AND c.clock_in < v_to
                UNION
                SELECT o.entered_by, (o.created_at AT TIME ZONE 'Asia/Baghdad')::date
                  FROM public.orders o
                 WHERE o.tenant_id = p_tenant_id AND o.till_session_id IS NOT NULL AND o.entered_by IS NOT NULL
                   AND o.created_at >= v_from AND o.created_at < v_to) d
         GROUP BY d.user_id) x;

    RETURN jsonb_build_object('settled', v_settled, 'late', v_late, 'returned', v_returned, 'till_days', v_till);
END;
$function$;
REVOKE ALL ON FUNCTION public.payroll_order_facts(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.payroll_order_facts(uuid, date, date) TO authenticated;

-- run_payroll takes the paid orders; the old arguments still work.
DROP FUNCTION public.run_payroll(uuid, date, date, numeric, integer, numeric, integer, numeric, text, text, numeric);
CREATE OR REPLACE FUNCTION public.run_payroll(p_employee_id uuid, p_period_start date, p_period_end date, p_base_salary numeric, p_completed_orders_count integer, p_order_bonus numeric, p_absence_days integer, p_absence_deduction numeric, p_notes text DEFAULT NULL::text, p_payment_method text DEFAULT 'cash'::text, p_amount_paid numeric DEFAULT NULL::numeric, p_order_ids uuid[] DEFAULT NULL::uuid[], p_orders_counted text DEFAULT 'all'::text)
 RETURNS payroll_records
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_adv numeric;
    v_pen numeric;
    v_bon numeric;
    v_carry numeric;
    v_gross numeric;
    v_raw_net numeric;
    v_net numeric;
    v_record public.payroll_records;
    v_orders uuid[];
BEGIN
    IF NOT public.is_tenant_admin(v_tenant) THEN
        RAISE EXCEPTION 'admins only' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM public.tenant_billing_lock(v_tenant)) THEN
        RAISE EXCEPTION 'billing_locked' USING ERRCODE = '42501', HINT = 'Pay the subscription to run payroll.';
    END IF;
    IF NOT public.tenant_has_feature(v_tenant, 'payroll') THEN
        RAISE EXCEPTION 'plan_locked_payroll' USING ERRCODE = 'P0001', HINT = 'Payroll opens on the Team plan.';
    END IF;
    IF p_period_end < p_period_start THEN
        RAISE EXCEPTION 'invalid period' USING ERRCODE = '22023';
    END IF;
    IF least(p_base_salary, p_order_bonus, p_absence_deduction) < 0
       OR least(p_completed_orders_count, p_absence_days) < 0 THEN
        RAISE EXCEPTION 'negative payroll amounts' USING ERRCODE = '22023';
    END IF;
    IF p_amount_paid IS NOT NULL AND (p_amount_paid < 0 OR p_amount_paid <> round(p_amount_paid)) THEN
        RAISE EXCEPTION 'amount paid must be a whole, non-negative amount' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.tenant_members tm
         WHERE tm.tenant_id = v_tenant AND tm.user_id = p_employee_id
    ) THEN
        RAISE EXCEPTION 'employee is not a member of this store' USING ERRCODE = '42501';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended(v_tenant::text || p_employee_id::text, 0));

    IF EXISTS (
        SELECT 1 FROM public.payroll_records r
         WHERE r.tenant_id = v_tenant AND r.employee_id = p_employee_id
           AND r.status = 'paid'
           AND r.period_start <= p_period_end AND r.period_end >= p_period_start
    ) THEN
        RAISE EXCEPTION 'overlaps an existing paid payroll' USING ERRCODE = '23P01';
    END IF;

    -- The orders this payroll pays for. Without a list (a page loaded before the
    -- ledger) the record stays a period record: its days count as paid whole.
    IF p_order_ids IS NOT NULL THEN
        IF p_orders_counted IS NULL OR p_orders_counted NOT IN ('all', 'last_touched') THEN
            RAISE EXCEPTION 'unknown order rule' USING ERRCODE = '22023';
        END IF;
        SELECT coalesce(array_agg(DISTINCT x), '{}') INTO v_orders FROM unnest(p_order_ids) AS x;
        IF cardinality(v_orders) <> cardinality(p_order_ids) OR cardinality(v_orders) <> p_completed_orders_count THEN
            RAISE EXCEPTION 'the order list does not match the order count' USING ERRCODE = '22023';
        END IF;
        -- Something changed since the page counted: an order was reopened,
        -- trashed or paid by another payroll. The page reloads and counts again.
        IF (SELECT count(*) FROM public.orders o
             WHERE o.id = ANY (v_orders) AND o.tenant_id = v_tenant
               AND o.status = 'completed' AND o.completed_at IS NOT NULL AND o.deleted_at IS NULL
               AND NOT coalesce(o.is_test, false) AND NOT coalesce(o.is_return, false)
               AND NOT coalesce(o.is_replacement, false) AND o.take_kind IS NULL) <> cardinality(v_orders)
           OR EXISTS (SELECT 1 FROM public.payroll_settled_orders(v_tenant, v_orders) s
                       WHERE s.employee_id = p_employee_id) THEN
            RAISE EXCEPTION 'payroll_orders_changed' USING ERRCODE = '55000';
        END IF;
    END IF;

    SELECT coalesce(sum(amount), 0) INTO v_adv FROM public.salary_advances
     WHERE tenant_id = v_tenant AND employee_id = p_employee_id AND NOT is_deducted;
    SELECT coalesce(sum(amount), 0) INTO v_pen FROM public.salary_penalties
     WHERE tenant_id = v_tenant AND employee_id = p_employee_id AND NOT is_applied;
    SELECT coalesce(sum(amount), 0) INTO v_bon FROM public.performance_bonuses
     WHERE tenant_id = v_tenant AND employee_id = p_employee_id AND NOT is_applied
       AND carried_from_payroll_id IS NULL;
    SELECT coalesce(sum(amount), 0) INTO v_carry FROM public.performance_bonuses
     WHERE tenant_id = v_tenant AND employee_id = p_employee_id AND NOT is_applied
       AND carried_from_payroll_id IS NOT NULL;

    v_gross := p_base_salary + p_order_bonus + v_bon;
    v_raw_net := v_gross + v_carry - p_absence_deduction - v_adv - v_pen;
    v_net := greatest(0, v_raw_net);

    IF p_amount_paid IS NOT NULL AND p_amount_paid > v_net THEN
        RAISE EXCEPTION 'amount paid is more than the net payable' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.payroll_records (
        tenant_id, employee_id, period_start, period_end, base_salary,
        completed_orders_count, order_bonus, performance_bonuses_total,
        advances_deducted, penalties_deducted, absence_days, absence_deduction,
        gross_salary, carried_in, net_salary, amount_paid, status, paid_at, paid_by, notes, payment_method, orders_counted
    ) VALUES (
        v_tenant, p_employee_id, p_period_start, p_period_end, p_base_salary,
        p_completed_orders_count, p_order_bonus, v_bon,
        v_adv, v_pen, p_absence_days, p_absence_deduction,
        v_gross, v_carry, v_net,
        CASE WHEN p_amount_paid IS NULL OR p_amount_paid = v_net THEN NULL ELSE p_amount_paid END,
        'paid', now(), auth.uid(), p_notes, p_payment_method,
        CASE WHEN p_order_ids IS NOT NULL THEN p_orders_counted END
    ) RETURNING * INTO v_record;

    INSERT INTO public.payroll_orders (tenant_id, employee_id, order_id, payroll_id)
    SELECT v_tenant, p_employee_id, x, v_record.id FROM unnest(v_orders) AS x;

    UPDATE public.salary_advances SET is_deducted = true, payroll_id = v_record.id
     WHERE tenant_id = v_tenant AND employee_id = p_employee_id AND NOT is_deducted;
    UPDATE public.salary_penalties SET is_applied = true, payroll_id = v_record.id
     WHERE tenant_id = v_tenant AND employee_id = p_employee_id AND NOT is_applied;
    UPDATE public.performance_bonuses SET is_applied = true, payroll_id = v_record.id
     WHERE tenant_id = v_tenant AND employee_id = p_employee_id AND NOT is_applied;

    -- Deductions that exceed what was earned are carried to the next payroll as a new
    -- pending advance instead of being forgiven. Voiding the record deletes it again.
    IF v_raw_net < 0 THEN
        INSERT INTO public.salary_advances (tenant_id, employee_id, amount, reason, created_by, is_deducted, carried_from_payroll_id)
        VALUES (v_tenant, p_employee_id, -v_raw_net,
                'Carried over from payroll ending ' || p_period_end, auth.uid(), false, v_record.id);
    END IF;

    -- Part-payment: what was not handed over is still owed and joins the next payroll.
    IF p_amount_paid IS NOT NULL AND p_amount_paid < v_net THEN
        INSERT INTO public.performance_bonuses (tenant_id, employee_id, amount, reason, created_by, is_applied, carried_from_payroll_id)
        VALUES (v_tenant, p_employee_id, v_net - p_amount_paid,
                'Still owed from payroll ending ' || p_period_end, auth.uid(), false, v_record.id);
    END IF;

    RETURN v_record;
END;
$function$;
REVOKE ALL ON FUNCTION public.run_payroll(uuid, date, date, numeric, integer, numeric, integer, numeric, text, text, numeric, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.run_payroll(uuid, date, date, numeric, integer, numeric, integer, numeric, text, text, numeric, uuid[], text) TO authenticated;

CREATE OR REPLACE FUNCTION public.void_payroll(p_record_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_status text;
    v_employee uuid;
BEGIN
    IF NOT public.is_tenant_admin(v_tenant) THEN
        RAISE EXCEPTION 'admins only' USING ERRCODE = '42501';
    END IF;

    -- Same per-employee lock run_payroll takes before it reads or writes anything, and
    -- taken BEFORE the row lock below so the two functions cannot deadlock.
    SELECT employee_id INTO v_employee FROM public.payroll_records
     WHERE id = p_record_id AND tenant_id = v_tenant;
    IF v_employee IS NULL THEN
        RAISE EXCEPTION 'payroll record not found' USING ERRCODE = 'P0002';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(v_tenant::text || v_employee::text, 0));

    SELECT status INTO v_status FROM public.payroll_records
     WHERE id = p_record_id AND tenant_id = v_tenant FOR UPDATE;
    IF v_status IS NULL THEN
        RAISE EXCEPTION 'payroll record not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'paid' THEN
        RAISE EXCEPTION 'only a paid payroll can be voided' USING ERRCODE = '22023';
    END IF;
    -- Its unpaid rest was already paid out by a later payroll: void that one first.
    IF EXISTS (
        SELECT 1 FROM public.performance_bonuses
         WHERE tenant_id = v_tenant AND carried_from_payroll_id = p_record_id AND is_applied
    ) THEN
        RAISE EXCEPTION 'its unpaid rest was paid in a later payroll; void that payroll first' USING ERRCODE = '22023';
    END IF;
    -- Its shortfall was already deducted by a later payroll: voiding this one alone would
    -- hand its advances back while the carry stays deducted, taking the debt twice.
    IF EXISTS (
        SELECT 1 FROM public.salary_advances
         WHERE tenant_id = v_tenant AND carried_from_payroll_id = p_record_id AND is_deducted
    ) THEN
        RAISE EXCEPTION 'its shortfall was deducted in a later payroll; void that payroll first' USING ERRCODE = '22023';
    END IF;

    -- Carry-overs created by run_payroll: still pending and tied to this record.
    DELETE FROM public.salary_advances
     WHERE tenant_id = v_tenant AND carried_from_payroll_id = p_record_id AND NOT is_deducted;
    DELETE FROM public.performance_bonuses
     WHERE tenant_id = v_tenant AND carried_from_payroll_id = p_record_id AND NOT is_applied;

    UPDATE public.salary_advances SET is_deducted = false, payroll_id = NULL
     WHERE tenant_id = v_tenant AND payroll_id = p_record_id;
    UPDATE public.salary_penalties SET is_applied = false, payroll_id = NULL
     WHERE tenant_id = v_tenant AND payroll_id = p_record_id;
    UPDATE public.performance_bonuses SET is_applied = false, payroll_id = NULL
     WHERE tenant_id = v_tenant AND payroll_id = p_record_id;

    -- The orders it paid for are unpaid again.
    DELETE FROM public.payroll_orders WHERE tenant_id = v_tenant AND payroll_id = p_record_id;

    UPDATE public.payroll_records SET status = 'voided'
     WHERE id = p_record_id AND tenant_id = v_tenant;
END;
$function$;
