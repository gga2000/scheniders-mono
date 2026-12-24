-- Money audit round 1: what a shop is told and charged for its plan (B6, B8,
-- B9, B14, B16).
--
-- 1. subscription_month_left: the plan's price buys 30 days, so the part of it
--    an upgrade or add-on pays is the days left over 30, whatever the length
--    of the period. Over the period's own length, a shop on 3 free days paid a
--    whole month's difference for 3 days, and one with 45 of 60 days left paid
--    for 22.
-- 2. subscription_price_at: the month's price on a given day. The renewal
--    charges the price in force when the month starts, the same day its order
--    fee is read at.
-- 3. qi_auto_refill_due and admin_subscription_states ask the price the
--    renewal will take: the waiting plan, with add-ons.
-- 4. billing_lock_status and change_plan say the order fee the shop pays now
--    (plan_order_fee), not the list's: a new fee starts at its next renewal.
--
-- No row changes. Rollback: the bodies from 20261116042723 (1, change_plan),
-- 20261119073654 (renewal), 20261115232622 (refill), 20261213193249 (states)
-- and 20261116103536 (lock status), then drop the two new functions.

CREATE OR REPLACE FUNCTION public.subscription_month_left(_sub public.subscriptions, _now timestamptz)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    -- More than 1 when staff added days: they are paid for too.
    SELECT greatest(0, extract(epoch FROM _sub.current_period_end - _now) / extract(epoch FROM interval '30 days'));
$function$;

REVOKE ALL ON FUNCTION public.subscription_month_left(public.subscriptions, timestamptz) FROM PUBLIC, anon, authenticated;

-- A plan's monthly price on a day; today's when the history does not reach it.
CREATE OR REPLACE FUNCTION public.plan_base_price_at(_plan public.plan_tier, _at timestamptz)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT coalesce(
        (SELECT h.base_price_iqd
           FROM public.plan_price_history h
          WHERE h.plan = _plan
            AND h.valid_from <= _at
          ORDER BY h.valid_from DESC, h.id DESC
          LIMIT 1),
        (SELECT pl.base_price_iqd FROM public.plan_limits pl WHERE pl.plan = _plan))::numeric;
$function$;

REVOKE ALL ON FUNCTION public.plan_base_price_at(public.plan_tier, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_base_price_at(public.plan_tier, timestamptz) TO service_role;

-- subscription_price_iqd (plan and add-ons today) with the plan's price of a given day.
CREATE OR REPLACE FUNCTION public.subscription_price_at(_tenant_id uuid, _plan public.plan_tier, _at timestamptz)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT public.subscription_price_iqd(_tenant_id, _plan)
         - public.plan_base_price_at(_plan, now())
         + public.plan_base_price_at(_plan, _at);
$function$;

REVOKE ALL ON FUNCTION public.subscription_price_at(uuid, public.plan_tier, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.subscription_price_at(uuid, public.plan_tier, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.renew_subscription_core(_subscription_id uuid, _expected_period_end timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _sub public.subscriptions%ROWTYPE;
    _tenant_plan text;
    _tenant_status text;
    _demo boolean;
    _plan public.plan_tier;
    _plan_changed boolean;
    _price numeric;
    _balance numeric;
    _reference text;
    _charge jsonb;
    _start timestamptz;
    _now timestamptz := now();
    _utc timestamp := now() AT TIME ZONE 'UTC';
BEGIN
    SELECT * INTO _sub FROM public.subscriptions WHERE id = _subscription_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'outcome', 'error', 'error', 'Subscription not found');
    END IF;

    IF _sub.status NOT IN ('active', 'trialing')
       OR _sub.current_period_end IS DISTINCT FROM _expected_period_end
       OR _sub.current_period_end > _now THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'already_processed', 'plan', _sub.plan);
    END IF;

    SELECT t.plan::text, t.status::text, coalesce(t.is_demo, false)
      INTO _tenant_plan, _tenant_status, _demo
      FROM public.tenants t WHERE t.id = _sub.tenant_id FOR UPDATE;
    IF _tenant_plan = 'internal' OR _sub.plan::text = 'internal' THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'exempt', 'plan', coalesce(_tenant_plan, _sub.plan::text));
    END IF;

    IF _tenant_status IS DISTINCT FROM 'trial' AND _tenant_status IS DISTINCT FROM 'active' THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'on_hold', 'plan', _sub.plan,
                                  'error', 'Shop is ' || coalesce(_tenant_status, 'missing') || ': not charged');
    END IF;

    -- Renewal off (staff, the shop's Renewal row): the month ends and is not
    -- charged. past_due locks the shop like an unpaid month, and no job
    -- charges it (settle_billing_lock answers not_renewed) until the shop
    -- pays from its lock screen, which turns renewal back on
    -- (pay_billing_lock), or staff turn renewal on. The demo store renews at
    -- no charge whatever the switch says (B13).
    IF NOT _sub.auto_renew AND NOT _demo THEN
        UPDATE public.subscriptions SET status = 'past_due', updated_at = _now WHERE id = _sub.id;
        RETURN jsonb_build_object('success', true, 'outcome', 'not_renewed', 'plan', _sub.plan,
                                  'error', 'Renewal is off: not charged');
    END IF;

    _plan_changed := _sub.pending_plan IS NOT NULL;
    _plan := coalesce(_sub.pending_plan, _sub.plan);

    IF _plan_changed THEN
        UPDATE public.subscriptions
           SET plan = _plan, pending_plan = NULL, plan_change_at = NULL, updated_at = _now
         WHERE id = _sub.id;
        UPDATE public.tenants SET plan = _plan WHERE id = _sub.tenant_id;
        DELETE FROM public.tenant_addons a
         USING public.plan_limits pl
         WHERE a.tenant_id = _sub.tenant_id
           AND pl.plan = _plan
           AND (   (a.kind = 'extra_member' AND pl.extra_member_price_iqd IS NULL)
                OR (a.kind = 'pos_branch' AND pl.pos_branch_price_iqd IS NULL)
                OR (a.kind = 'extra_brand' AND pl.extra_brand_price_iqd IS NULL));
    END IF;

    -- The new month continues from where the last one ended when the renewal
    -- comes less than a day after that end. The renewal job runs once a day
    -- (03:00 UTC), so most renewals come some hours late, and each month began
    -- at its renewal: about half the months ran 31 days for the price of 30.
    -- A month paid more than a day late (a shop locked longer than that)
    -- starts when it is paid. In whole seconds, as the charge's reference
    -- writes the end, so paid_plan_months reads the same month from the ledger.
    -- The price is the one in force on that day, as its order fee is
    -- (plan_order_fee): a price change in the hours between reaches neither.
    _start := CASE WHEN date_trunc('second', _sub.current_period_end) > _now - interval '1 day'
                   THEN date_trunc('second', _sub.current_period_end)
                   ELSE _now END;

    -- The demo store (B13) is never charged, so its month is never short and
    -- the shop is never locked in front of a customer.
    _price := CASE WHEN _demo THEN 0
                   ELSE coalesce(public.subscription_price_at(_sub.tenant_id, _plan, _start), 0) END;

    IF _price > 0 THEN
        -- The month is paid from money the shop has: the -10,000 overdraft of
        -- charge_wallet_core is for per-order fees only.
        SELECT w.balance_iqd INTO _balance FROM public.wallet w WHERE w.tenant_id = _sub.tenant_id FOR UPDATE;
        IF coalesce(_balance, 0) < _price THEN
            _charge := jsonb_build_object('success', false, 'error', 'Insufficient balance', 'balance', coalesce(_balance, 0));
        ELSE
            _reference := 'subscription:' || _sub.id::text || ':'
                          || to_char(_sub.current_period_end AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS');
            _charge := public.charge_wallet_core(_sub.tenant_id, _price, 'Monthly subscription - ' || _plan::text || ' plan', _reference);
        END IF;

        IF coalesce((_charge->>'success')::boolean, false) IS NOT TRUE THEN
            UPDATE public.subscriptions SET status = 'past_due', updated_at = _now WHERE id = _sub.id;
            RETURN jsonb_build_object('success', true, 'outcome', 'locked', 'plan', _plan,
                                      'error', coalesce(_charge->>'error', 'Charge failed'));
        END IF;
    END IF;

    UPDATE public.subscriptions
       SET status = 'active', current_period_start = _start,
           current_period_end = _start + interval '30 days', updated_at = _now
     WHERE id = _sub.id;

    UPDATE public.tenants SET status = 'active'
     WHERE id = _sub.tenant_id AND status IN ('trial', 'active');

    INSERT INTO public.usage_tracking (tenant_id, year, month, orders_count, orders_charged, last_updated_at)
    VALUES (_sub.tenant_id, extract(year FROM _utc)::int, extract(month FROM _utc)::int, 0, 0, _now)
    ON CONFLICT (tenant_id, year, month) DO UPDATE
        SET orders_count = 0, orders_charged = 0, last_updated_at = _now;

    RETURN jsonb_build_object('success', true,
        'outcome', CASE WHEN _plan_changed THEN 'plan_changed' ELSE 'renewed' END,
        'plan', _plan, 'charged', _price)
        || CASE WHEN _demo THEN jsonb_build_object('demo', true) ELSE '{}'::jsonb END;
END;
$function$;

REVOKE ALL ON FUNCTION public.renew_subscription_core(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renew_subscription_core(uuid, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.qi_auto_refill_due()
RETURNS TABLE (tenant_id uuid, token text, amount_iqd integer, requested_by uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH s AS (
        SELECT c.tenant_id, c.token, c.saved_by, c.refill_amount_iqd, c.refill_below_iqd,
               w.balance_iqd,
               -- What the renewal will take: the waiting plan if there is one, with add-ons.
               c.refill_below_iqd + CASE WHEN sub.current_period_end < now() + interval '1 day'
                                         THEN coalesce(public.subscription_price_iqd(c.tenant_id, coalesce(sub.pending_plan, sub.plan)), 0) ELSE 0 END AS need,
               (t.status <> 'trial' OR sub.current_period_end < now() + interval '1 day') AS billable
          FROM public.qi_saved_cards c
          JOIN public.tenants t ON t.id = c.tenant_id
          JOIN public.wallet w ON w.tenant_id = c.tenant_id
          LEFT JOIN public.subscriptions sub ON sub.tenant_id = c.tenant_id AND sub.status IN ('active', 'trialing', 'past_due')
         WHERE c.auto_refill
           AND c.token_type = 'AUTH'
           AND (c.valid_to IS NULL OR c.valid_to > now())
           AND coalesce(t.plan::text, '') <> 'internal'
           AND (c.failures = 0 OR c.last_attempt_at IS NULL OR c.last_attempt_at < now() - interval '6 hours')
           AND EXISTS (
               SELECT 1 FROM public.tenant_members tm
                 JOIN public.user_profiles up ON up.id = tm.user_id
                WHERE tm.tenant_id = c.tenant_id AND tm.user_id = c.saved_by
                  AND tm.role = 'admin' AND tm.status = 'active' AND coalesce(up.is_active, true))
           AND NOT EXISTS (
               SELECT 1 FROM public.qi_payments q
                WHERE q.tenant_id = c.tenant_id AND q.kind = 'auto_refill'
                  AND (q.status = 'created' OR (q.status = 'success' AND q.settled_at > now() - interval '1 hour')))
    )
    SELECT s.tenant_id, s.token,
           greatest(s.refill_amount_iqd, (ceil((s.need - s.balance_iqd) / 1000.0) * 1000)::integer),
           s.saved_by
      FROM s
     WHERE s.billable AND s.balance_iqd < s.need;
$function$;

REVOKE ALL ON FUNCTION public.qi_auto_refill_due() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qi_auto_refill_due() TO service_role;

-- admin_subscription_states runs as its caller, the service role.
GRANT EXECUTE ON FUNCTION public.subscription_price_iqd(uuid, public.plan_tier) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_subscription_states(_now timestamptz DEFAULT now())
RETURNS TABLE (
    tenant_id uuid,
    state text,
    urgency integer,
    due_at timestamptz,
    plan_price_iqd integer,
    wallet_iqd numeric,
    short_iqd numeric,
    renews_at timestamptz,
    auto_renew boolean,
    pending_plan text,
    lock_since timestamptz,
    paying_since timestamptz,
    paid_now boolean
)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH paid AS (
        SELECT p.tenant_id, min(p.paid_at) AS first_paid_at, max(p.paid_until) AS paid_until
          FROM public.paid_plan_months() p
         GROUP BY p.tenant_id
    ),
    facts AS (
        SELECT t.id,
               t.plan,
               t.trial_ends_at,
               public.tenant_effective_status(t.status, t.restrictions) AS status,
               l.reason AS lock_reason,
               l.since AS lock_since,
               s.current_period_end,
               s.auto_renew,
               s.pending_plan::text AS pending_plan,
               coalesce(w.balance_iqd, 0) AS wallet_iqd,
               -- What the next month takes: the plan the shop moves to, when one waits, with add-ons.
               coalesce(public.subscription_price_iqd(t.id, coalesce(s.pending_plan, t.plan)), 0)::integer AS plan_price_iqd,
               paid.first_paid_at,
               paid.paid_until
          FROM public.tenants t
          LEFT JOIN LATERAL public.tenant_billing_lock(t.id) l ON true
          LEFT JOIN LATERAL (
                SELECT sub.current_period_end, sub.auto_renew, sub.pending_plan
                  FROM public.subscriptions sub
                 WHERE sub.tenant_id = t.id
                 ORDER BY sub.created_at DESC
                 LIMIT 1
          ) s ON true
          LEFT JOIN public.wallet w ON w.tenant_id = t.id
          LEFT JOIN paid ON paid.tenant_id = t.id
         WHERE NOT t.is_demo
           AND NOT t.is_prospect
    ),
    named AS (
        SELECT f.*,
               CASE
                   WHEN f.status = 'cancelled' THEN 'left'
                   WHEN f.status = 'suspended' THEN 'on_hold'
                   WHEN f.plan = 'internal' THEN 'internal'
                   WHEN f.lock_reason = 'unpaid' THEN 'unpaid_locked'
                   WHEN f.lock_reason = 'trial_ended' THEN 'trial_unpaid'
                   WHEN f.status = 'trial'
                        AND f.trial_ends_at IS NOT NULL
                        AND (f.trial_ends_at AT TIME ZONE 'Asia/Baghdad')::date <= (_now AT TIME ZONE 'Asia/Baghdad')::date + 3
                        THEN 'trial_ending'
                   WHEN f.status = 'trial' THEN 'trial'
                   WHEN f.auto_renew IS FALSE THEN 'renewal_off'
                   WHEN f.current_period_end <= _now + interval '7 days' AND f.wallet_iqd < f.plan_price_iqd THEN 'renew_short'
                   WHEN f.paid_until > _now THEN 'paying'
                   ELSE 'free'
               END AS state
          FROM facts f
    )
    SELECT n.id,
           n.state,
           CASE n.state
               WHEN 'unpaid_locked' THEN 1
               WHEN 'trial_unpaid' THEN 2
               WHEN 'renew_short' THEN 3
               WHEN 'trial_ending' THEN 4
               WHEN 'renewal_off' THEN 5
               WHEN 'trial' THEN 6
               WHEN 'free' THEN 7
               WHEN 'paying' THEN 8
               WHEN 'on_hold' THEN 9
               WHEN 'internal' THEN 10
               ELSE 11
           END,
           -- The day the state's clock points at: when the lock began, the trial ends, the month renews.
           CASE
               WHEN n.state IN ('unpaid_locked', 'trial_unpaid') THEN n.lock_since
               WHEN n.state IN ('trial_ending', 'trial') THEN n.trial_ends_at
               ELSE n.current_period_end
           END,
           n.plan_price_iqd,
           n.wallet_iqd,
           greatest(n.plan_price_iqd - n.wallet_iqd, 0),
           CASE WHEN n.status = 'active' THEN n.current_period_end END,
           n.auto_renew,
           n.pending_plan,
           n.lock_since,
           n.first_paid_at,
           coalesce(n.paid_until > _now, false)
      FROM named n
$function$;

REVOKE ALL ON FUNCTION public.admin_subscription_states(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_subscription_states(timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.change_plan(p_tenant_id uuid, p_plan public.plan_tier, p_apply boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _sub public.subscriptions%ROWTYPE;
    _tenant public.tenants%ROWTYPE;
    _target public.plan_limits%ROWTYPE;
    _current_base numeric;
    _now timestamptz := now();
    _paid_month boolean;
    _kind text;
    _seat_limit integer;
    _seats_used integer;
    _branch_limit integer;
    _branches_used integer;
    _old_price numeric;
    _new_price numeric;
    _charge numeric := 0;
    _effective timestamptz;
    _balance numeric;
    _res jsonb;
    _quote jsonb;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_tenant_id IS NULL OR NOT coalesce(public.is_tenant_admin(p_tenant_id), false) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    IF p_plan IS NULL THEN
        RAISE EXCEPTION 'plan required' USING ERRCODE = '22023';
    END IF;

    -- Lock order as renewal and the billing lock: advisory, subscription, tenant, wallet.
    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || p_tenant_id::text));
    SELECT * INTO _sub FROM public.subscriptions
     WHERE tenant_id = p_tenant_id ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    SELECT * INTO _tenant FROM public.tenants WHERE id = p_tenant_id FOR UPDATE;

    IF _tenant.plan = 'internal' THEN
        RETURN jsonb_build_object('success', false, 'error', 'exempt');
    END IF;
    IF _sub.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_subscription');
    END IF;
    IF _tenant.status NOT IN ('trial', 'active') THEN
        RETURN jsonb_build_object('success', false, 'error', 'on_hold');
    END IF;
    SELECT * INTO _target FROM public.plan_limits WHERE plan = p_plan AND self_serve;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_offered');
    END IF;

    -- The team and the active POS branches must fit the new plan.
    _seat_limit := public.plan_seat_limit(p_tenant_id, p_plan);
    _seats_used := public.team_seats_used(p_tenant_id, NULL);
    IF _seat_limit IS NOT NULL AND _seats_used > _seat_limit THEN
        RETURN jsonb_build_object('success', false, 'error', 'too_many_members',
                                  'seats_used', _seats_used, 'seat_limit', _seat_limit, 'plan', p_plan);
    END IF;
    _branch_limit := public.plan_branch_limit(p_tenant_id, p_plan);
    SELECT count(*) INTO _branches_used FROM public.shops s WHERE s.tenant_id = p_tenant_id AND s.is_active;
    IF _branch_limit IS NOT NULL AND _branches_used > _branch_limit THEN
        RETURN jsonb_build_object('success', false, 'error', 'too_many_branches',
                                  'branches_used', _branches_used, 'branch_limit', _branch_limit, 'plan', p_plan);
    END IF;

    _paid_month := _tenant.status = 'active'
               AND _sub.status = 'active'
               AND _sub.current_period_end > _now
               AND NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(p_tenant_id));
    _new_price := coalesce(public.subscription_price_iqd(p_tenant_id, p_plan), 0);
    SELECT pl.base_price_iqd INTO _current_base FROM public.plan_limits pl WHERE pl.plan = _sub.plan;

    IF NOT _paid_month THEN
        -- Trial or lock: the plan the next payment buys.
        _kind := 'pick';
    ELSIF p_plan = _sub.plan THEN
        -- Staying: a downgrade waiting for the renewal is called off.
        _kind := 'keep';
    ELSIF _target.base_price_iqd > coalesce(_current_base, 0) THEN
        _kind := 'upgrade';
        _effective := _now;
        _old_price := coalesce(public.subscription_price_iqd(p_tenant_id, _sub.plan), 0);
        IF _new_price > _old_price THEN
            _charge := ceil((_new_price - _old_price) * public.subscription_month_left(_sub, _now));
        END IF;
    ELSE
        _kind := 'downgrade';
        _effective := _sub.current_period_end;
    END IF;

    SELECT w.balance_iqd INTO _balance FROM public.wallet w WHERE w.tenant_id = p_tenant_id;
    _quote := jsonb_build_object(
        'success', true,
        'kind', _kind,
        'plan', p_plan,
        'current_plan', _sub.plan,
        'pending_plan', _sub.pending_plan,
        'monthly_iqd', _new_price,
        -- In a paid month the fee stays the one in force when the month started;
        -- a plan that starts with the next payment comes with today's.
        'order_fee_iqd', CASE WHEN _kind IN ('keep', 'upgrade') THEN public.plan_order_fee(p_tenant_id, p_plan)
                              ELSE _target.order_price_iqd END,
        'charge_now_iqd', _charge,
        'effective_at', _effective,
        'period_end', _sub.current_period_end,
        'seat_limit', _seat_limit,
        'seats_used', _seats_used,
        'balance_iqd', coalesce(_balance, 0),
        'balance_ok', coalesce(_balance, 0) >= _charge);
    IF NOT p_apply THEN
        RETURN _quote;
    END IF;

    IF _charge > 0 THEN
        SELECT w.balance_iqd INTO _balance FROM public.wallet w WHERE w.tenant_id = p_tenant_id FOR UPDATE;
        IF coalesce(_balance, 0) < _charge THEN
            RETURN jsonb_build_object('success', false, 'error', 'insufficient_balance',
                                      'charge_now_iqd', _charge, 'balance_iqd', coalesce(_balance, 0));
        END IF;
        _res := public.charge_wallet_core(p_tenant_id, _charge,
            'Plan upgrade to ' || p_plan::text || ' plan (rest of this month)',
            'plan_change:' || _sub.id::text || ':' || to_char(_now AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS.US'));
        IF coalesce((_res->>'success')::boolean, false) IS NOT TRUE THEN
            RETURN jsonb_build_object('success', false, 'error', 'charge_failed');
        END IF;
    END IF;

    UPDATE public.subscriptions
       SET plan = CASE WHEN _kind = 'upgrade' THEN p_plan ELSE plan END,
           pending_plan = CASE WHEN _kind IN ('pick', 'downgrade') AND p_plan <> plan THEN p_plan END,
           plan_change_at = CASE WHEN _kind = 'downgrade' THEN _sub.current_period_end END,
           updated_at = _now
     WHERE id = _sub.id;
    IF _kind = 'upgrade' THEN
        UPDATE public.tenants SET plan = p_plan WHERE id = p_tenant_id;
    END IF;

    RETURN _quote || jsonb_build_object('applied', true, 'charged_iqd', _charge);
END;
$function$;

REVOKE ALL ON FUNCTION public.change_plan(uuid, public.plan_tier, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.change_plan(uuid, public.plan_tier, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.billing_lock_status(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _admin boolean;
    _balance numeric;
    _daily integer;
    _snapshot jsonb;
    _previous boolean := false;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;

    -- Money is for the shop's admins only.
    _admin := coalesce(public.is_tenant_admin(p_tenant_id), false);
    IF _admin THEN
        SELECT w.balance_iqd INTO _balance FROM public.wallet w WHERE w.tenant_id = p_tenant_id;
        _daily := public.wallet_daily_spend_iqd(p_tenant_id);
    END IF;

    _snapshot := public.billing_lock_snapshot(p_tenant_id);
    IF _snapshot->>'reason' = 'trial_ended' THEN
        _previous := EXISTS (
            SELECT 1 FROM public.trial_checks c
             WHERE c.tenant_id = p_tenant_id
               AND c.trial_withheld_at IS NOT NULL
               AND c.staff_decision IS DISTINCT FROM 'allow_trial');
    END IF;

    RETURN _snapshot
        -- What charge_delivered_order takes for this shop's next delivered order.
        || jsonb_build_object('order_fee_iqd', (SELECT public.plan_order_fee(t.id, t.plan) FROM public.tenants t WHERE t.id = p_tenant_id),
                              'balance_iqd', _balance, 'daily_spend_iqd', _daily, 'can_pay', _admin,
                              'previous_store', _previous);
END;
$function$;

REVOKE ALL ON FUNCTION public.billing_lock_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.billing_lock_status(uuid) TO authenticated;
