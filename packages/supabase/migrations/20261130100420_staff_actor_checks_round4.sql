-- Security round 4 (30 Nov), staff N2 / B-02: the staff tools that still
-- took the staff member, and what that member may do, from the console.
--
-- decide_wallet_topup_request (_may_add_more), admin_add_lock_orders
-- (_may_grant_unpaid), admin_update_shop, admin_whatsapp_pause,
-- support_view_start, support_view_end and admin_topup_wallet logged the
-- staff id and email the route sent, and trusted the route's privilege
-- flags. The service role could log anyone, or a staff member removed
-- since, and set a flag for a support login. 20261129213657 fixed four
-- other tools the same way; these follow it:
--   * the id must be an active admin_users row in a role that may do it (the
--     console's matrix, apps/admin/lib/admin-permissions.ts), through
--     staff_actor_email; an unknown, removed or wrong-role id is refused
--     with 42501, and no id at all is refused too (every console route sends
--     the signed-in staff member, and no job calls these);
--   * the email in the staff log is the one in admin_users, not the caller's;
--   * a privilege flag counts only when the console sets it AND admin_users
--     says super admin (passed flag AND the SQL check), so the console
--     deployed today, which sets the flags for super admins only, works as
--     before.
-- Roles, as the console routes check them:
--   decide_wallet_topup_request   check_payments: super admins, support staff;
--                                 more than the receipt: super admins
--   admin_add_lock_orders         extend_trial: super admins, support staff;
--                                 an unpaid month: super admins
--   admin_update_shop             change_plan / bulk_action: super admins
--   admin_whatsapp_pause          pause_whatsapp: super admins
--   support_view_start / _end     handle_support: super admins, support staff
--   admin_topup_wallet            see below
-- admin_topup_wallet also credits a shop's own Qi card payment
-- (settle_qi_payment): there the actor is the shop member who paid, or no one
-- for an auto refill, never staff. A 'qi_payment:<id>' reference must name
-- that payment of this shop, with the same payer and amount, still 'created'
-- (settle_qi_payment credits before it closes the payment). A
-- 'topup_request:<id>' reference is a receipt staff are deciding
-- (decide_wallet_topup_request, which holds it locked): it must name that
-- shop's receipt, still open; either staff role may credit up to the
-- receipt's amount, and only a super admin more than that. Any other
-- top-up has no receipt (topUpWallet): super admins only (the console's
-- /api/billing/topup and bulk top-up, both super admins only). Those three
-- are every caller (live, 30 Nov).
--
-- Each body is the live definition (pg_get_functiondef, 30 Nov) with those
-- lines changed; the strict service-role check stays where a function had
-- it, and the search path and grants are stated again as live. Signatures
-- are unchanged: _actor_email and p_actor_email are still taken, and ignored.

-- decide_wallet_topup_request ------------------------------------------------
CREATE OR REPLACE FUNCTION public.decide_wallet_topup_request(_request_id uuid, _approve boolean, _admin_id uuid, _amount integer DEFAULT NULL::integer, _reason text DEFAULT NULL::text, _may_add_more boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _req public.wallet_topup_requests%ROWTYPE;
    _credit integer;
    _why text := nullif(btrim(_reason), '');
    _topup jsonb;
    _no integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'decide_wallet_topup_request is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _admin_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'admin_required');
    END IF;
    -- Who decides comes from admin_users, never from the caller (B-02).
    PERFORM public.staff_actor_email(_admin_id, ARRAY['super_admin', 'support_staff']);
    -- More than the receipt is a plain top-up: the console's flag and
    -- admin_users must both say super admin.
    _may_add_more := _may_add_more IS TRUE AND EXISTS (
        SELECT 1 FROM public.admin_users a
         WHERE a.user_id = _admin_id AND a.is_active AND a.admin_role = 'super_admin');

    SELECT * INTO _req FROM public.wallet_topup_requests WHERE id = _request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _req.decided_at IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_decided', 'outcome', _req.outcome);
    END IF;

    IF _approve THEN
        _credit := coalesce(_amount, _req.amount_iqd);
        IF _credit NOT BETWEEN 1000 AND 10000000 THEN
            RETURN jsonb_build_object('success', false, 'error', 'bad_amount');
        END IF;
        -- More than the shop said it sent is a plain top-up: super admins only.
        IF _credit > _req.amount_iqd AND _may_add_more IS NOT TRUE THEN
            RETURN jsonb_build_object('success', false, 'error', 'over_asked');
        END IF;
        _topup := public.admin_topup_wallet(
            _req.tenant_id, _credit,
            CASE _req.method WHEN 'zain_cash' THEN 'Top-up by Zain Cash' ELSE 'Top-up by Qi' END,
            _admin_id, _req.method, 'topup_request:' || _req.id::text);
        IF coalesce((_topup->>'success')::boolean, false) IS NOT TRUE THEN
            RETURN jsonb_build_object('success', false, 'error', coalesce(_topup->>'error', 'topup_failed'));
        END IF;
        _no := nextval('public.payment_receipt_no_seq');
    ELSIF _why IS NULL OR char_length(_why) NOT BETWEEN 3 AND 300 THEN
        RETURN jsonb_build_object('success', false, 'error', 'reason_required');
    END IF;

    UPDATE public.wallet_topup_requests
       SET decided_at = now(), decided_by = _admin_id,
           outcome = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
           credited_iqd = CASE WHEN _approve THEN _credit END,
           receipt_no = _no,
           reject_reason = CASE WHEN _approve THEN NULL ELSE _why END
     WHERE id = _req.id;

    INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
    VALUES (_req.tenant_id,
            CASE WHEN _approve THEN 'wallet.topup_approved' ELSE 'wallet.topup_rejected' END,
            'finance', 'tenant', NULL,
            CASE WHEN _approve
                 THEN jsonb_build_object('amount', _credit, 'asked', _req.amount_iqd, 'receipt_no', _no)
                 ELSE jsonb_build_object('amount', _req.amount_iqd, 'reason', _why) END,
            'high', 'wallet.topup:' || _req.id::text);

    RETURN jsonb_build_object(
        'success', true,
        'outcome', CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
        'credited', _credit,
        'receipt_no', _no,
        'new_balance', _topup->'new_balance');
END;
$function$;

REVOKE ALL ON FUNCTION public.decide_wallet_topup_request(uuid, boolean, uuid, integer, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_wallet_topup_request(uuid, boolean, uuid, integer, text, boolean) TO service_role;

-- admin_topup_wallet ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_topup_wallet(_tenant_id uuid, _amount numeric, _description text DEFAULT 'Admin top-up'::text, _created_by uuid DEFAULT NULL::uuid, _payment_method text DEFAULT 'manual'::text, _reference_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _wallet_id uuid;
    _new_balance numeric;
    _existing_balance numeric;
    _asked integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_wallet is service-role only' USING ERRCODE = '42501';
    END IF;

    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _amount IS NULL OR _amount <= 0 OR _amount > 10000000 OR _amount <> trunc(_amount) THEN
        RAISE EXCEPTION 'amount must be a whole IQD amount between 1 and 10,000,000' USING ERRCODE = '22023';
    END IF;

    -- Who added the money (B-02). A shop's own card payment names its payer
    -- on the payment row; a receipt staff checked, either staff role up to
    -- the receipt's amount; a top-up with no receipt, super admins only.
    IF starts_with(_reference_id, 'qi_payment:') THEN
        -- settle_qi_payment holds the payment locked and calls this before it
        -- moves the payment out of 'created': a settled, failed or canceled
        -- payment is never credited here.
        IF NOT EXISTS (
            SELECT 1 FROM public.qi_payments q
             WHERE q.id = (substring(_reference_id FROM
                       '^qi_payment:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'))::uuid
               AND q.tenant_id = _tenant_id
               AND q.amount_iqd = _amount
               AND q.requested_by IS NOT DISTINCT FROM _created_by
               AND q.status = 'created'
        ) THEN
            RAISE EXCEPTION 'no such card payment for this shop' USING ERRCODE = '42501';
        END IF;
    ELSIF starts_with(_reference_id, 'topup_request:') THEN
        SELECT r.amount_iqd INTO _asked
          FROM public.wallet_topup_requests r
         WHERE r.id = (substring(_reference_id FROM
                   '^topup_request:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'))::uuid
           AND r.tenant_id = _tenant_id
           AND r.decided_at IS NULL;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'no such open receipt for this shop' USING ERRCODE = '42501';
        END IF;
        -- More than the shop said it sent is a plain top-up: a super admin's
        -- (decide_wallet_topup_request's over_asked rule, held here too).
        PERFORM public.staff_actor_email(_created_by,
            CASE WHEN _amount > _asked THEN ARRAY['super_admin']
                 ELSE ARRAY['super_admin', 'support_staff'] END);
    ELSE
        PERFORM public.staff_actor_email(_created_by, ARRAY['super_admin']);
    END IF;

    -- Row lock first: concurrent calls with the same key serialize here, so the
    -- second one sees the first one's ledger row.
    SELECT id INTO _wallet_id
      FROM public.wallet
     WHERE tenant_id = _tenant_id
       FOR UPDATE;

    IF _wallet_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No wallet found');
    END IF;

    IF _reference_id IS NOT NULL THEN
        SELECT balance_after_iqd INTO _existing_balance
          FROM public.wallet_transactions
         WHERE tenant_id = _tenant_id
           AND type = 'topup'
           AND reference_id = _reference_id
         LIMIT 1;
        IF FOUND THEN
            RETURN jsonb_build_object('success', true, 'new_balance', _existing_balance, 'duplicate', true);
        END IF;
    END IF;

    UPDATE public.wallet
       SET balance_iqd = balance_iqd + _amount,
           total_topped_up_iqd = total_topped_up_iqd + _amount,
           updated_at = now()
     WHERE id = _wallet_id
    RETURNING balance_iqd INTO _new_balance;

    INSERT INTO public.wallet_transactions
        (tenant_id, type, amount_iqd, balance_after_iqd, description, payment_method, created_by, reference_id)
    VALUES
        (_tenant_id, 'topup', _amount, _new_balance,
         coalesce(nullif(btrim(_description), ''), 'Admin top-up'),
         coalesce(_payment_method, 'manual'), _created_by, _reference_id);

    RETURN jsonb_build_object('success', true, 'new_balance', _new_balance);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_topup_wallet(uuid, numeric, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_wallet(uuid, numeric, text, uuid, text, text) TO service_role;

-- admin_add_lock_orders ------------------------------------------------------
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
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin', 'support_staff']);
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
    -- Room at the end of a trial is support's to give; an unpaid month is not.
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

REVOKE ALL ON FUNCTION public.admin_add_lock_orders(uuid, integer, text, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_lock_orders(uuid, integer, text, uuid, text, boolean) TO service_role;

-- admin_update_shop ----------------------------------------------------------
-- SECURITY INVOKER as live; staff_actor_email (definer) is service-role only,
-- so a call from any other role is refused there too.
CREATE OR REPLACE FUNCTION public.admin_update_shop(_tenant_id uuid, _status tenant_status DEFAULT NULL::tenant_status, _plan plan_tier DEFAULT NULL::plan_tier, _auto_renew boolean DEFAULT NULL::boolean, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _source text DEFAULT 'single'::text, _reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
    _sub_id uuid;
    _sub_status public.subscription_status;
    _sub_plan public.plan_tier;
    _sub_pending public.plan_tier;
    _sub_auto boolean;
    _sub_period_end timestamptz;
    _shop_id uuid;
    _shop_status public.tenant_status;
    _shop_plan public.plan_tier;
    _trial_ends_at timestamptz;
    _is_demo boolean;
    _new_status public.tenant_status;
    _email text;
    _actions text[] := ARRAY[]::text[];
    _details jsonb[] := ARRAY[]::jsonb[];
    _why text;
    _trial_unpaid boolean;
BEGIN
    -- Who did it comes from admin_users, never from the caller (B-02).
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _status IS NULL AND _plan IS NULL AND _auto_renew IS NULL THEN
        RAISE EXCEPTION 'nothing to change' USING ERRCODE = '22023';
    END IF;
    -- Staff's own words for the change, 3 to 500 characters when given.
    IF _reason IS NOT NULL THEN
        _why := public.admin_billing_reason(_reason);
    END IF;

    -- Lock order as renewal, the billing lock and change_plan.
    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));
    SELECT s.id, s.status, s.plan, s.pending_plan, s.auto_renew, s.current_period_end
      INTO _sub_id, _sub_status, _sub_plan, _sub_pending, _sub_auto, _sub_period_end
      FROM public.subscriptions s
     WHERE s.tenant_id = _tenant_id
     ORDER BY s.created_at DESC
     LIMIT 1
       FOR UPDATE;
    SELECT t.id, t.status, t.plan, t.is_demo, t.trial_ends_at
      INTO _shop_id, _shop_status, _shop_plan, _is_demo, _trial_ends_at
      FROM public.tenants t
     WHERE t.id = _tenant_id
       FOR UPDATE;

    IF _shop_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    -- Every check comes before the first write: a refusal changes nothing.
    _new_status := coalesce(_status, _shop_status);
    IF _new_status <> _shop_status THEN
        IF _is_demo THEN
            RETURN jsonb_build_object('success', false, 'error', 'demo_store');
        END IF;
        IF _new_status = 'limited' THEN
            RETURN jsonb_build_object('success', false, 'error', 'use_pause');
        END IF;
        IF _shop_status = 'limited' THEN
            RETURN jsonb_build_object('success', false, 'error', 'paused');
        END IF;
        -- A trial opens by paying or by convert-trial, never by a status
        -- step: a locked trial's subscription is 'past_due', not 'trialing'.
        IF _new_status = 'active' AND _shop_status = 'trial' THEN
            RETURN jsonb_build_object('success', false, 'error', 'still_trial');
        END IF;
        -- A trial that was never paid: still running, or locked with its
        -- period ending at its trial end. Back from hold or cancelled it is a
        -- trial again, whether staff pick Trial or Active.
        _trial_unpaid := coalesce(
               _sub_status = 'trialing'
            OR (    _sub_status = 'past_due'
                AND _trial_ends_at IS NOT NULL
                AND _sub_period_end = _trial_ends_at),
            false);
        IF _new_status = 'active' AND _trial_unpaid THEN
            _new_status := 'trial';
        ELSIF _new_status = 'trial' AND _sub_id IS NOT NULL AND NOT _trial_unpaid THEN
            RETURN jsonb_build_object('success', false, 'error', 'not_trialing');
        END IF;
    END IF;
    IF _auto_renew IS NOT NULL AND _sub_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_subscription');
    END IF;
    -- A paid plan needs a subscription renewal bills: 'active' or 'trialing'
    -- ('past_due' is paid by the next top-up). The house tier is never billed.
    IF _plan IS NOT NULL AND _plan <> 'internal'
       AND (_plan <> _shop_plan OR (_sub_id IS NOT NULL AND _plan <> _sub_plan)) THEN
        IF _sub_id IS NULL THEN
            RETURN jsonb_build_object('success', false, 'error', 'no_subscription');
        END IF;
        IF _sub_status NOT IN ('trialing', 'active', 'past_due') THEN
            RETURN jsonb_build_object('success', false, 'error', 'subscription_ended');
        END IF;
    END IF;

    IF _new_status <> _shop_status THEN
        UPDATE public.tenants SET status = _new_status WHERE id = _tenant_id;
        _actions := _actions || 'status_change'::text;
        _details := _details || jsonb_build_object('status', _new_status, 'previous_status', _shop_status);
    END IF;

    -- A shop and a subscription that disagree are brought back together too.
    IF _plan IS NOT NULL AND (_plan <> _shop_plan OR (_sub_id IS NOT NULL AND _plan <> _sub_plan)) THEN
        UPDATE public.tenants SET plan = _plan WHERE id = _tenant_id AND plan <> _plan;
        UPDATE public.subscriptions SET plan = _plan, updated_at = now() WHERE id = _sub_id AND plan <> _plan;
        _actions := _actions || 'plan_change'::text;
        _details := _details || jsonb_build_object(
            'plan', _plan,
            'previous_plan', _shop_plan,
            'previous_subscription_plan', _sub_plan,
            'pending_plan', _sub_pending);
    END IF;

    IF _auto_renew IS NOT NULL AND _auto_renew <> _sub_auto THEN
        UPDATE public.subscriptions SET auto_renew = _auto_renew, updated_at = now() WHERE id = _sub_id;
        _actions := _actions || 'auto_renew_toggle'::text;
        _details := _details || jsonb_build_object('auto_renew', _auto_renew);
    END IF;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, tenant_id, action, details)
    SELECT _admin_user_id,
           _email,
           _tenant_id,
           e.action,
           e.details
             || jsonb_build_object('source', coalesce(nullif(btrim(_source), ''), 'single'))
             || CASE WHEN _why IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('reason', _why) END
      FROM unnest(_actions, _details) AS e(action, details);

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _tenant_id,
        'status', _new_status,
        'plan', coalesce(_plan, _shop_plan),
        'auto_renew', coalesce(_auto_renew, _sub_auto),
        'pending_plan', _sub_pending,
        'changed', to_jsonb(_actions)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_update_shop(uuid, public.tenant_status, public.plan_tier, boolean, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_shop(uuid, public.tenant_status, public.plan_tier, boolean, uuid, text, text, text) TO service_role;

-- admin_whatsapp_pause -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_whatsapp_pause(p_tenant_id uuid, p_pause boolean, p_admin_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row public.whatsapp_sender_pauses%ROWTYPE;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_whatsapp_pause is service-role only' USING ERRCODE = '42501';
    END IF;
    IF p_admin_id IS NULL THEN
        RAISE EXCEPTION 'a staff member is required' USING ERRCODE = '22023';
    END IF;
    -- An active super admin, from admin_users (B-02): every shop sends from
    -- one number, so pausing or resuming one is theirs only.
    PERFORM public.staff_actor_email(p_admin_id, ARRAY['super_admin']);
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant_id) THEN
        RAISE EXCEPTION 'no such shop' USING ERRCODE = 'P0002';
    END IF;

    IF p_pause THEN
        INSERT INTO public.whatsapp_sender_pauses AS p (tenant_id, paused_at, reason, detail, paused_by)
        VALUES (p_tenant_id, now(), 'staff', '{}'::jsonb, p_admin_id)
        ON CONFLICT (tenant_id) DO UPDATE
           SET paused_at = excluded.paused_at, reason = excluded.reason, detail = excluded.detail,
               paused_by = excluded.paused_by, resumed_at = NULL, resumed_by = NULL
         WHERE p.resumed_at IS NOT NULL;
    ELSE
        UPDATE public.whatsapp_sender_pauses
           SET resumed_at = now(), resumed_by = p_admin_id
         WHERE tenant_id = p_tenant_id AND resumed_at IS NULL;
    END IF;

    SELECT * INTO _row FROM public.whatsapp_sender_pauses WHERE tenant_id = p_tenant_id;
    RETURN jsonb_build_object(
        'tenant_id', p_tenant_id,
        'paused', FOUND AND _row.resumed_at IS NULL,
        'reason', CASE WHEN FOUND AND _row.resumed_at IS NULL THEN _row.reason END,
        'paused_at', CASE WHEN FOUND AND _row.resumed_at IS NULL THEN _row.paused_at END
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_whatsapp_pause(uuid, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_whatsapp_pause(uuid, boolean, uuid) TO service_role;

-- support_view_start ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.support_view_start(p_admin_id uuid, p_viewer_user_id uuid, p_tenant_id uuid, p_actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_now timestamptz := clock_timestamp();
    v_session public.support_view_sessions;
    v_email text;
BEGIN
    -- Who looks comes from admin_users, never from the caller (B-02).
    v_email := public.staff_actor_email(p_admin_id, ARRAY['super_admin', 'support_staff']);
    IF cardinality(public.support_view_unguarded_tables()) > 0 THEN
        RAISE EXCEPTION 'support_view_unguarded' USING errcode = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.support_viewer_users v
                   WHERE v.user_id = p_viewer_user_id AND v.admin_id = p_admin_id) THEN
        RAISE EXCEPTION 'support_view_not_your_viewer' USING errcode = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant_id) THEN
        RAISE EXCEPTION 'support_shop_not_found' USING errcode = 'P0001';
    END IF;

    -- A look that already ran out ends at its own end, as support_view_end
    -- closes it; only a look still running ends now.
    UPDATE public.support_view_sessions s SET ended_at = LEAST(s.expires_at, v_now)
    WHERE s.admin_id = p_admin_id AND s.ended_at IS NULL;

    -- Every sign-in the viewer holds now is from before this look: none of
    -- them may read it. The look's own link signs in after this. Only an
    -- account the console made as a viewer is ever signed out here.
    DELETE FROM auth.sessions a
    USING auth.users u
    WHERE a.user_id = p_viewer_user_id
      AND u.id = a.user_id
      AND u.raw_app_meta_data ->> 'support_viewer' = 'true';

    INSERT INTO public.support_view_sessions (admin_id, viewer_user_id, tenant_id, started_at, expires_at)
    VALUES (p_admin_id, p_viewer_user_id, p_tenant_id, v_now, v_now + interval '30 minutes')
    RETURNING * INTO v_session;

    UPDATE public.user_profiles p SET current_tenant_id = p_tenant_id, updated_at = v_now
    WHERE p.id = p_viewer_user_id;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, v_email, p_tenant_id, 'support_view',
            jsonb_build_object('session_id', v_session.id));

    RETURN jsonb_build_object('session_id', v_session.id, 'expires_at', v_session.expires_at);
END;
$function$;

REVOKE ALL ON FUNCTION public.support_view_start(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_view_start(uuid, uuid, uuid, text) TO service_role;

-- support_view_end -----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.support_view_end(p_admin_id uuid, p_actor_email text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_now timestamptz := clock_timestamp();
    v_ended integer;
    v_email text;
BEGIN
    -- Who ends it comes from admin_users, never from the caller (B-02).
    v_email := public.staff_actor_email(p_admin_id, ARRAY['super_admin', 'support_staff']);

    -- Run out on their own: closed at their end, by nobody.
    UPDATE public.support_view_sessions s SET ended_at = s.expires_at
    WHERE s.admin_id = p_admin_id AND s.ended_at IS NULL AND s.expires_at <= v_now;

    WITH ended AS (
        UPDATE public.support_view_sessions s SET ended_at = v_now
        WHERE s.admin_id = p_admin_id AND s.ended_at IS NULL AND s.expires_at > v_now
        RETURNING 1
    )
    SELECT count(*)::integer INTO v_ended FROM ended;

    -- The look's window signs out with the look, whether it was still running
    -- or had run out: no look is open for this viewer after this.
    DELETE FROM auth.sessions a
    USING public.support_viewer_users v, auth.users u
    WHERE v.admin_id = p_admin_id
      AND a.user_id = v.user_id
      AND u.id = v.user_id
      AND u.raw_app_meta_data ->> 'support_viewer' = 'true';

    IF v_ended > 0 THEN
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
        VALUES (p_admin_id, v_email, 'support_view_end', jsonb_build_object('ended', v_ended));
    END IF;

    RETURN v_ended;
END;
$function$;

REVOKE ALL ON FUNCTION public.support_view_end(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_view_end(uuid, text) TO service_role;
