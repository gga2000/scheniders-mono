-- Merchant app security audit, 24 Dec 2026, round 2: the database part.
-- Functions that existed start from the text that was live that day.
SET LOCAL lock_timeout = '3s';

-- 1. Pay by "last touched" counts activity_logs rows named order.status_change,
--    and the browser writes those rows. The database now remembers who really
--    changed a status, and takes such a row only from that person, with the
--    time of the real change. Sending it again changes nothing.
ALTER TABLE public.order_status_history ADD COLUMN IF NOT EXISTS changed_by_id uuid;
COMMENT ON COLUMN public.order_status_history.changed_by_id IS
    'The signed-in person who made the change; null for the server, jobs and rows before 24 Dec 2026.';

CREATE OR REPLACE FUNCTION public.log_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_uid   uuid := auth.uid();
    v_actor text;
BEGIN
    IF NEW.tenant_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- The signed-in user wins; then a name the same UPDATE wrote; then System
    -- (service-role routes such as the delivery import, and cron work).
    IF v_uid IS NOT NULL THEN
        SELECT nullif(btrim(up.display_name), '') INTO v_actor
        FROM public.user_profiles up WHERE up.id = v_uid;
        IF v_actor IS NULL THEN
            SELECT u.email INTO v_actor FROM auth.users u WHERE u.id = v_uid;
        END IF;
    END IF;
    IF v_actor IS NULL
       AND NEW.last_status_changed_by_name IS DISTINCT FROM OLD.last_status_changed_by_name THEN
        v_actor := nullif(btrim(NEW.last_status_changed_by_name), '');
    END IF;

    INSERT INTO public.order_status_history (
        order_id, from_status, to_status, changed_by, changed_at, notes, tenant_id, changed_by_id
    ) VALUES (
        NEW.id,
        OLD.status,
        NEW.status,
        coalesce(v_actor, 'System'),
        now(),
        CASE WHEN NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
             THEN nullif(btrim(NEW.rejection_reason), '') END,
        NEW.tenant_id,
        v_uid
    );

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.activity_logs_stamp_time()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_changed_at timestamptz;
BEGIN
    IF coalesce(auth.role(), 'service_role') = 'service_role' THEN
        RETURN NEW;
    END IF;
    NEW.created_at := now();
    IF NEW.action = 'order.status_change' THEN
        SELECT max(h.changed_at) INTO v_changed_at
          FROM public.order_status_history h
         -- Cast the text, not the column, so the order index is used.
         WHERE h.order_id = CASE WHEN NEW.entity_id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN NEW.entity_id::uuid END
           AND h.tenant_id = NEW.tenant_id
           AND h.changed_by_id = auth.uid();
        IF v_changed_at IS NULL THEN
            RAISE EXCEPTION 'this person did not change the status of this order' USING ERRCODE = '42501';
        END IF;
        NEW.created_at := v_changed_at;
    END IF;
    RETURN NEW;
END;
$function$;

-- The history itself: only the database and the server write it. A browser
-- with orders.edit could add rows under any name.
REVOKE INSERT, UPDATE, DELETE ON public.order_status_history FROM anon, authenticated;

-- 2. Payroll is a paid tool and closes while the shop has not paid. Until now
--    only the screen said so.

CREATE OR REPLACE FUNCTION public.run_payroll(p_employee_id uuid, p_period_start date, p_period_end date, p_base_salary numeric, p_completed_orders_count integer, p_order_bonus numeric, p_absence_days integer, p_absence_deduction numeric, p_notes text DEFAULT NULL::text, p_payment_method text DEFAULT 'cash'::text, p_amount_paid numeric DEFAULT NULL::numeric)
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
        gross_salary, carried_in, net_salary, amount_paid, status, paid_at, paid_by, notes, payment_method
    ) VALUES (
        v_tenant, p_employee_id, p_period_start, p_period_end, p_base_salary,
        p_completed_orders_count, p_order_bonus, v_bon,
        v_adv, v_pen, p_absence_days, p_absence_deduction,
        v_gross, v_carry, v_net,
        CASE WHEN p_amount_paid IS NULL OR p_amount_paid = v_net THEN NULL ELSE p_amount_paid END,
        'paid', now(), auth.uid(), p_notes, p_payment_method
    ) RETURNING * INTO v_record;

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

-- 3. Written by the server only: the permissions action checks the plan, and
--    the Al-Waseet map is shared by every shop on that account.
REVOKE INSERT, UPDATE, DELETE ON public.user_permissions FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.waseet_city_mappings FROM anon, authenticated;

-- 4. Alerts tell "my own change" by the person's name, so a teammate who took
--    the owner's name silenced the owner's alerts, and "Automation" passed for
--    the customer.
CREATE OR REPLACE FUNCTION public.user_profiles_name_is_own()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_name text := lower(btrim(NEW.display_name));
BEGIN
    -- auth.role(), not current_user: this function runs as its owner.
    IF auth.role() IS DISTINCT FROM 'authenticated' OR nullif(v_name, '') IS NULL THEN
        RETURN NEW;
    END IF;
    IF v_name IN ('automation', 'system') OR EXISTS (
        SELECT 1
          FROM public.tenant_members me
          JOIN public.tenant_members other ON other.tenant_id = me.tenant_id AND other.user_id <> me.user_id
          JOIN public.user_profiles up ON up.id = other.user_id
         WHERE me.user_id = NEW.id AND me.status = 'active' AND other.status = 'active'
           AND lower(btrim(up.display_name)) = v_name
    ) THEN
        RAISE EXCEPTION 'someone on the team already uses this name' USING ERRCODE = '23505', HINT = 'NAME_TAKEN';
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.user_profiles_name_is_own() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_user_profiles_name_is_own
    BEFORE UPDATE OF display_name ON public.user_profiles
    FOR EACH ROW WHEN (NEW.display_name IS DISTINCT FROM OLD.display_name)
    EXECUTE FUNCTION public.user_profiles_name_is_own();
