-- The money desk checks who the staff member is (security audit, week of 29
-- Nov, round 4: MD-01, MD-02).
--
-- MD-01 / MD-02: admin_force_unlock (1 to 90 free paid days), admin_extend_trial,
-- admin_trial_check_decide and the receipt desk's admin_topup_claim,
-- admin_topup_set_transfer_no and admin_topup_add_note took the staff
-- member's id (and, for the first three, the email for the staff log) from the
-- console as given. The service role could log anyone, or a staff member
-- removed since. Now the id must be an active admin_users row with a role
-- that may do it (the console's own matrix, lib/admin-permissions.ts:
-- manage_subscription is super admins only, extend_trial, review_trials and
-- check_payments are super admins and support staff), and the email in the
-- staff log is the one in admin_users. No id is refused: every console route
-- sends the signed-in staff member, and no job calls these. The wrappers
-- admin_force_unlock_once, admin_extend_trial_once and
-- admin_trial_check_decide_once only replay a stored answer or call these, so
-- every new action is checked here. The staff name on a claim or note stays
-- the console's (a label for the desk; the id behind it is checked).
-- The _actor_email parameters stay so the console's calls still match; the
-- value is no longer read.
--
-- Each body is the newest one in the migrations with those lines changed.
-- Grants are stated again.

CREATE OR REPLACE FUNCTION public.admin_force_unlock(_tenant_id uuid, _days integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _lock text;
    _sub_id uuid;
    _tenant public.tenants%ROWTYPE;
    _now timestamptz := now();
    _end timestamptz;
    _utc timestamp := now() AT TIME ZONE 'UTC';
    _sub_plan public.plan_tier;
    _log_id uuid;
    _email text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_force_unlock is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who unlocks comes from admin_users, never from the caller: an active
    -- super admin (the console's manage_subscription), and the staff log
    -- carries the email on file.
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 90 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 90' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);
    _end := _now + make_interval(days => _days);

    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));

    SELECT id, plan INTO _sub_id, _sub_plan FROM public.subscriptions
     WHERE tenant_id = _tenant_id ORDER BY created_at DESC LIMIT 1
       FOR UPDATE;

    SELECT * INTO _tenant FROM public.tenants WHERE id = _tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    SELECT l.reason INTO _lock FROM public.tenant_billing_lock(_tenant_id) l;
    IF _lock IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_locked');
    END IF;

    -- The lock sees through a pause (tenant_billing_lock), but unlocking must
    -- not end one: staff lift the pause first, on its own button.
    IF _tenant.status = 'limited' THEN
        RETURN jsonb_build_object('success', false, 'error', 'paused');
    END IF;

    IF _sub_id IS NULL THEN
        INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end)
        VALUES (_tenant_id, _tenant.plan, 'active', _now, _end)
        RETURNING id INTO _sub_id;
    ELSE
        UPDATE public.subscriptions
           SET status = 'active', current_period_start = _now,
               current_period_end = _end, updated_at = _now
         WHERE id = _sub_id;
    END IF;

    -- A locked shop that is not paused is trial or active (tenant_billing_lock),
    -- so this never lifts a pause or a suspension.
    UPDATE public.tenants SET status = 'active' WHERE id = _tenant_id;

    -- A new paid period starts the month's usage, as renewal does.
    INSERT INTO public.usage_tracking (tenant_id, year, month, orders_count, orders_charged, last_updated_at)
    VALUES (_tenant_id, extract(year FROM _utc)::int, extract(month FROM _utc)::int, 0, 0, _now)
    ON CONFLICT (tenant_id, year, month) DO UPDATE
        SET orders_count = 0, orders_charged = 0, last_updated_at = _now;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         CASE WHEN _admin_user_id IS NULL AND _email IS NULL THEN 'system' END,
         _tenant_id,
         'force_unlock',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'lock_reason', _lock,
             'previous_status', _tenant.status,
             'period_end', _end
         ))
    RETURNING id INTO _log_id;

    PERFORM public.record_free_days_gift(_log_id, _tenant_id, 'free_unlock', _days,
                                         coalesce(_sub_plan, _tenant.plan), _end, _admin_user_id);

    RETURN jsonb_build_object('success', true, 'tenant_id', _tenant_id, 'period_end', _end, 'lock_reason', _lock);
END;
$function$;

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
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin', 'support_staff']);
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

CREATE OR REPLACE FUNCTION public.admin_trial_check_decide(_tenant_id uuid, _decision text, _reason text, _days integer DEFAULT NULL::integer, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _verdict text;
    _extended jsonb;
    _ended boolean := false;
    _email text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_trial_check_decide is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who decides comes from admin_users, never from the caller: an active
    -- super admin or support staff (the console's review_trials).
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin', 'support_staff']);
    IF _decision IS NULL OR _decision NOT IN ('allow_trial', 'end_trial', 'checked') THEN
        RAISE EXCEPTION 'decision must be allow_trial, end_trial or checked' USING ERRCODE = '22023';
    END IF;
    IF _decision = 'allow_trial' AND (_days IS NULL OR _days < 1 OR _days > 90) THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 90' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    SELECT verdict INTO _verdict FROM public.trial_checks WHERE tenant_id = _tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    IF _decision = 'allow_trial' THEN
        _extended := public.admin_extend_trial(_tenant_id, _days, _why, _admin_user_id, _email, 'trial_check');
        IF (_extended->>'success')::boolean IS NOT TRUE THEN
            RETURN _extended;
        END IF;
    ELSIF _decision = 'end_trial' THEN
        IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = _tenant_id AND status = 'trial') THEN
            RETURN jsonb_build_object('success', false, 'error', 'not_trial');
        END IF;
        _ended := public.trial_check_end_trial(_tenant_id);
    END IF;

    UPDATE public.trial_checks
       SET staff_decision = _decision,
           staff_reason = _why,
           decided_by = _admin_user_id,
           decided_by_email = _email,
           decided_at = now(),
           trial_withheld_at = CASE
               WHEN _decision = 'allow_trial' THEN NULL
               WHEN _decision = 'end_trial' THEN coalesce(trial_withheld_at, now())
               ELSE trial_withheld_at
           END
     WHERE tenant_id = _tenant_id;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         CASE WHEN _admin_user_id IS NULL AND _email IS NULL THEN 'system' END,
         _tenant_id,
         'trial_check_' || _decision,
         jsonb_build_object('reason', _why, 'verdict', _verdict, 'days', _days, 'trial_ended_now', _ended));

    RETURN jsonb_build_object('success', true, 'tenant_id', _tenant_id, 'decision', _decision);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_topup_claim(
    _request_id uuid,
    _admin_id uuid,
    _admin_name text,
    _take_over boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _name text := btrim(coalesce(_admin_name, ''));
    _decided timestamptz;
    _check public.wallet_topup_checks%ROWTYPE;
    _now timestamptz := now();
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_claim is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _request_id IS NULL OR _admin_id IS NULL THEN
        RAISE EXCEPTION 'request and staff member required' USING ERRCODE = '22023';
    END IF;
    -- The staff member is read from admin_users, not taken on the console's
    -- word: an active super admin or support staff (check_payments).
    PERFORM public.staff_actor_email(_admin_id, ARRAY['super_admin', 'support_staff']);
    IF char_length(_name) NOT BETWEEN 1 AND 120 THEN
        RAISE EXCEPTION 'staff name must be 1 to 120 characters' USING ERRCODE = '22023';
    END IF;

    -- The receipt row first, as decide_wallet_topup_request locks it (FOR
    -- UPDATE), so a claim and a decision never cross, nor two claims. NO KEY
    -- UPDATE, not UPDATE: a new checks or notes row for this receipt takes
    -- KEY SHARE on it for its foreign key, and FOR UPDATE would block that.
    -- The 5-minute sweep would then wait on this claim while this claim's
    -- upsert waits on the sweep's new checks row: a deadlock.
    SELECT r.decided_at INTO _decided
      FROM public.wallet_topup_requests r
     WHERE r.id = _request_id
       FOR NO KEY UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _decided IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_decided');
    END IF;

    SELECT * INTO _check FROM public.wallet_topup_checks c WHERE c.request_id = _request_id FOR UPDATE;

    IF _check.claimed_by = _admin_id THEN
        RETURN jsonb_build_object('success', true, 'repeat', true,
                                  'claimed_name', _check.claimed_name, 'claimed_at', _check.claimed_at);
    END IF;
    IF _check.claimed_by IS NOT NULL AND NOT coalesce(_take_over, false) THEN
        RETURN jsonb_build_object('success', false, 'error', 'claimed',
                                  'claimed_name', _check.claimed_name, 'claimed_at', _check.claimed_at);
    END IF;

    INSERT INTO public.wallet_topup_checks (request_id, claimed_by, claimed_name, claimed_at)
    VALUES (_request_id, _admin_id, _name, _now)
    ON CONFLICT (request_id) DO UPDATE
       SET claimed_by = EXCLUDED.claimed_by,
           claimed_name = EXCLUDED.claimed_name,
           claimed_at = EXCLUDED.claimed_at;

    RETURN jsonb_build_object(
        'success', true,
        'claimed_name', _name,
        'claimed_at', _now,
        'previous_name', CASE WHEN _check.claimed_by IS NOT NULL THEN _check.claimed_name END);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_topup_set_transfer_no(
    _request_id uuid,
    _admin_id uuid,
    _transfer_no text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _no text := nullif(public.topup_transfer_no_clean(_transfer_no), '');
    _decided timestamptz;
    _now timestamptz := now();
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_set_transfer_no is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _request_id IS NULL OR _admin_id IS NULL THEN
        RAISE EXCEPTION 'request and staff member required' USING ERRCODE = '22023';
    END IF;
    -- The staff member is read from admin_users, not taken on the console's
    -- word: an active super admin or support staff (check_payments).
    PERFORM public.staff_actor_email(_admin_id, ARRAY['super_admin', 'support_staff']);
    IF _no IS NOT NULL AND _no !~ '^[0-9A-Z]{4,40}$' THEN
        RETURN jsonb_build_object('success', false, 'error', 'bad_number');
    END IF;

    -- As admin_topup_claim: NO KEY UPDATE, so the sweep's new checks rows
    -- are never blocked by it.
    SELECT r.decided_at INTO _decided
      FROM public.wallet_topup_requests r
     WHERE r.id = _request_id
       FOR NO KEY UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _decided IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_decided');
    END IF;

    INSERT INTO public.wallet_topup_checks (request_id, transfer_no, transfer_no_by, transfer_no_at)
    VALUES (_request_id, _no, CASE WHEN _no IS NOT NULL THEN _admin_id END, CASE WHEN _no IS NOT NULL THEN _now END)
    ON CONFLICT (request_id) DO UPDATE
       SET transfer_no = EXCLUDED.transfer_no,
           transfer_no_by = EXCLUDED.transfer_no_by,
           transfer_no_at = EXCLUDED.transfer_no_at;

    RETURN jsonb_build_object(
        'success', true,
        'transfer_no', _no,
        'repeats', public.topup_transfer_no_repeats(_request_id, _no));
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_topup_add_note(
    _request_id uuid,
    _admin_id uuid,
    _admin_name text,
    _body text,
    _client_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _name text := btrim(coalesce(_admin_name, ''));
    _text text := btrim(coalesce(_body, ''));
    _note public.wallet_topup_notes%ROWTYPE;
    _repeat boolean;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_add_note is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _request_id IS NULL OR _admin_id IS NULL OR _client_request_id IS NULL THEN
        RAISE EXCEPTION 'request, staff member and browser request id required' USING ERRCODE = '22023';
    END IF;
    -- The staff member is read from admin_users, not taken on the console's
    -- word: an active super admin or support staff (check_payments).
    PERFORM public.staff_actor_email(_admin_id, ARRAY['super_admin', 'support_staff']);
    IF char_length(_name) NOT BETWEEN 1 AND 120 THEN
        RAISE EXCEPTION 'staff name must be 1 to 120 characters' USING ERRCODE = '22023';
    END IF;
    IF char_length(_text) NOT BETWEEN 1 AND 500 THEN
        RETURN jsonb_build_object('success', false, 'error', 'bad_note');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.wallet_topup_requests r WHERE r.id = _request_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    INSERT INTO public.wallet_topup_notes (request_id, admin_user_id, admin_name, body, client_request_id)
    VALUES (_request_id, _admin_id, _name, _text, _client_request_id)
    ON CONFLICT (client_request_id) DO NOTHING
    RETURNING * INTO _note;
    _repeat := NOT FOUND;

    IF _repeat THEN
        -- This press was written before (or by its twin a moment ago).
        SELECT * INTO _note FROM public.wallet_topup_notes n WHERE n.client_request_id = _client_request_id;
        IF _note.request_id <> _request_id OR _note.admin_user_id IS DISTINCT FROM _admin_id THEN
            RETURN jsonb_build_object('success', false, 'error', 'request_reused');
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'repeat', _repeat,
        'note', jsonb_build_object('id', _note.id, 'admin_name', _note.admin_name,
                                   'body', _note.body, 'created_at', _note.created_at));
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_force_unlock(uuid, integer, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_force_unlock(uuid, integer, text, uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_extend_trial(uuid, integer, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_trial(uuid, integer, text, uuid, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_trial_check_decide(uuid, text, text, integer, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_trial_check_decide(uuid, text, text, integer, uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_topup_claim(uuid, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_claim(uuid, uuid, text, boolean) TO service_role;
REVOKE ALL ON FUNCTION public.admin_topup_set_transfer_no(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_set_transfer_no(uuid, uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_topup_add_note(uuid, uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_add_note(uuid, uuid, text, text, uuid) TO service_role;
