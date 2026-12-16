-- Only a super admin gives a shop trial days or extra store orders (Ali, 16
-- Dec 2026: "only me", confirmed "yes sure"). Until now support staff could
-- do both (the console's extend_trial). The admin app takes extend_trial away
-- from support staff in the same release; these two functions check the
-- same thing themselves, from admin_users, so a support login refused by the
-- app is refused here too. Each body is the latest one unchanged except for
-- the roles list given to staff_actor_email. admin_trial_check_decide's
-- "give the trial back" goes through admin_extend_trial, so it follows.

-- admin_extend_trial as in 20261130045642_money_desk_staff_checks.sql
CREATE OR REPLACE FUNCTION public.admin_extend_trial(
    _tenant_id uuid,
    _days integer,
    _reason text,
    _admin_user_id uuid DEFAULT NULL,
    _actor_email text DEFAULT NULL,
    _source text DEFAULT 'single'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _status text;
    _old_end timestamptz;
    _new_end timestamptz;
    _was_locked boolean;
    _subs integer;
    _plan public.plan_tier;
    _trial_plan public.plan_tier;
    _log_id uuid;
    _email text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_extend_trial is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who extends comes from admin_users, never from the caller: an active
    -- super admin or support staff (the console's extend_trial), and the
    -- staff log carries the email on file.
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 90 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 90' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));

    -- Subscription rows first, tenant row second (renew_subscription_core's
    -- order). past_due is what the hourly job leaves on a trial that ended
    -- unpaid; it is revived below, for a shop still on trial only.
    PERFORM 1
       FROM public.subscriptions
      WHERE tenant_id = _tenant_id
        AND status IN ('trialing', 'past_due')
      ORDER BY id
        FOR UPDATE;

    SELECT status::text, trial_ends_at, plan
      INTO _status, _old_end, _plan
      FROM public.tenants
     WHERE id = _tenant_id
       FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    -- Only a shop still on trial: moving a paused, suspended or paid shop's
    -- date would be a way around that state.
    IF _status <> 'trial' THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_trial');
    END IF;

    _was_locked := EXISTS (SELECT 1 FROM public.tenant_billing_lock(_tenant_id));
    _new_end := greatest(coalesce(_old_end, now()), now()) + make_interval(days => _days);

    UPDATE public.tenants
       SET trial_ends_at = _new_end
     WHERE id = _tenant_id;

    UPDATE public.subscriptions
       SET status = 'trialing',
           current_period_end = _new_end,
           updated_at = now()
     WHERE tenant_id = _tenant_id
       AND status IN ('trialing', 'past_due');
    GET DIAGNOSTICS _subs = ROW_COUNT;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         CASE WHEN _admin_user_id IS NULL AND _email IS NULL THEN 'system' END,
         _tenant_id,
         'extend_trial',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'was_locked', _was_locked,
             'previous_trial_ends_at', _old_end,
             'new_trial_ends_at', _new_end,
             'subscriptions_moved', _subs,
             'source', coalesce(nullif(btrim(_source), ''), 'single')
         ))
    RETURNING id INTO _log_id;

    -- Valued at the plan the trial becomes, per day: renewal charges the
    -- trial's subscription at coalesce(pending_plan, plan) when it ends. A
    -- trial with no subscription row is charged at the shop's plan.
    SELECT coalesce(s.pending_plan, s.plan) INTO _trial_plan
      FROM public.subscriptions s
     WHERE s.tenant_id = _tenant_id
       AND s.status IN ('trialing', 'past_due')
     ORDER BY s.created_at DESC
     LIMIT 1;
    PERFORM public.record_free_days_gift(_log_id, _tenant_id, 'trial_days', _days, coalesce(_trial_plan, _plan),
                                         _new_end, _admin_user_id);

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _tenant_id,
        'trial_ends_at', _new_end,
        'was_locked', _was_locked,
        'subscriptions_moved', _subs
    );
END;
$function$;

-- admin_add_lock_orders as in 20261130031531_staff_actor_checks_round4.sql
CREATE OR REPLACE FUNCTION public.admin_add_lock_orders(_tenant_id uuid, _orders integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _may_grant_unpaid boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _email text;
    _since timestamptz;
    _lock_reason text;
    _found boolean;
    _lock_since timestamptz;
    _left integer;
    _before integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_add_lock_orders is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _orders IS NULL OR _orders < 1 OR _orders > 1000 THEN
        RAISE EXCEPTION 'orders must be a whole number between 1 and 1000' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);
    -- Who did it comes from admin_users, never from the caller (B-02).
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    -- An unpaid month needs a super admin: the console's flag and admin_users both.
    _may_grant_unpaid := _may_grant_unpaid IS TRUE AND EXISTS (
        SELECT 1 FROM public.admin_users a
         WHERE a.user_id = _admin_user_id AND a.is_active AND a.admin_role = 'super_admin');

    -- The tenant row is what take_lock_order_slot locks, so a checkout taking
    -- a slot and this grant never interleave.
    SELECT t.lock_since, t.lock_orders_left INTO _lock_since, _left
      FROM public.tenants t WHERE t.id = _tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    SELECT l.since, l.reason, true INTO _since, _lock_reason, _found FROM public.tenant_billing_lock(_tenant_id) l;
    IF _found IS NOT TRUE THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_locked');
    END IF;
    -- Only a super admin gets here (above). An unpaid month also needs the console's flag.
    IF _lock_reason = 'unpaid' AND _may_grant_unpaid IS NOT TRUE THEN
        RETURN jsonb_build_object('success', false, 'error', 'unpaid_lock');
    END IF;

    -- The counter belongs to this lock period, or starts at the allowance
    -- (take_lock_order_slot's rule).
    IF _lock_since IS DISTINCT FROM _since OR _left IS NULL THEN
        SELECT coalesce(pl.lock_order_allowance, 0) INTO _left
          FROM public.tenants t
          LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
         WHERE t.id = _tenant_id;
    END IF;
    _before := _left;
    _left := _left + _orders;

    UPDATE public.tenants
       SET lock_since = _since, lock_orders_left = _left
     WHERE id = _tenant_id;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         _tenant_id,
         'add_lock_orders',
         jsonb_build_object(
             'orders', _orders,
             'reason', _why,
             'lock_reason', _lock_reason,
             'lock_since', _since,
             'orders_left_before', _before,
             'orders_left', _left
         ));

    RETURN jsonb_build_object('success', true, 'tenant_id', _tenant_id, 'orders_left', _left);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_extend_trial(uuid, integer, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_trial(uuid, integer, text, uuid, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_add_lock_orders(uuid, integer, text, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_lock_orders(uuid, integer, text, uuid, text, boolean) TO service_role;
