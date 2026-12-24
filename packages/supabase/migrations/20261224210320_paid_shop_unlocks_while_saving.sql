-- A shop that pays is unlocked at once, also while something of its own is
-- being saved.
--
-- Money into the wallet of a locked shop pays its month in the same
-- transaction (settle_billing_lock). That step never waits: when another
-- transaction holds the shop's row it answers "busy" and the hourly job tries
-- again. It asked for the row with FOR UPDATE, which clashes even with the
-- key-share lock every INSERT into a table that points at tenants takes (an
-- order, a product, a cart). So a shop that paid while any such row was being
-- saved stayed locked, its money in the wallet, for up to an hour.
--
-- FOR NO KEY UPDATE is the lock an ordinary UPDATE takes. It still keeps out
-- every other settle, renewal, pause and plan change, and lets those inserts
-- through. Neither function changes tenants.id or another key of the row.
-- renew_subscription_core locks the same row right after, so it asks for the
-- same lock: with FOR UPDATE there the credit would wait for those inserts.
--
-- Only the row lock changes; the rest of both bodies is as in 20261129213537
-- and 20261224162337. No row changes. Rollback: those two bodies.

-- public.settle_billing_lock from 20261129213537_internal_helpers_check_caller.sql
CREATE OR REPLACE FUNCTION public.settle_billing_lock(_tenant_id uuid, _wait boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _sub_id uuid;
    _sub public.subscriptions%ROWTYPE;
    _tenant public.tenants%ROWTYPE;
    _now timestamptz := now();
BEGIN
    -- Our server, a job with no JWT, or someone in this shop (its lock
    -- screen, a credit to its own wallet). Never another shop.
    IF NOT public.is_internal_caller() THEN
        IF NOT EXISTS (SELECT 1 FROM public.get_user_tenant_ids() AS m(id) WHERE m.id = _tenant_id) THEN
            RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
        END IF;
    END IF;

    IF _wait THEN
        PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));
    ELSIF NOT pg_try_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text)) THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'busy');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(_tenant_id)) THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'not_locked');
    END IF;

    SELECT id INTO _sub_id FROM public.subscriptions
     WHERE tenant_id = _tenant_id ORDER BY created_at DESC LIMIT 1;

    IF _sub_id IS NULL THEN
        -- A trial that never had a subscription row: give it one, due now.
        INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end)
        SELECT t.id, t.plan, 'trialing', coalesce(t.trial_ends_at, _now), least(coalesce(t.trial_ends_at, _now), _now)
          FROM public.tenants t WHERE t.id = _tenant_id
        RETURNING * INTO _sub;
    ELSIF _wait THEN
        SELECT * INTO _sub FROM public.subscriptions WHERE id = _sub_id FOR UPDATE;
    ELSE
        SELECT * INTO _sub FROM public.subscriptions WHERE id = _sub_id FOR UPDATE SKIP LOCKED;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('success', true, 'outcome', 'busy');
        END IF;
    END IF;

    IF _wait THEN
        SELECT * INTO _tenant FROM public.tenants WHERE id = _tenant_id FOR NO KEY UPDATE;
    ELSE
        -- NO KEY: an order or product being saved holds this row's key and must not read as busy.
        SELECT * INTO _tenant FROM public.tenants WHERE id = _tenant_id FOR NO KEY UPDATE SKIP LOCKED;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('success', true, 'outcome', 'busy');
        END IF;
    END IF;

    -- Re-checked under the locks.
    IF NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(_tenant_id)) THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'not_locked');
    END IF;

    -- A paused shop is not charged until the pause lifts, so the renewal would
    -- answer on_hold. Change nothing: the lock stays until the month is paid.
    IF _tenant.status = 'limited' THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'on_hold', 'plan', _sub.plan,
                                  'error', 'Shop is paused: not charged until the pause lifts');
    END IF;

    -- Renewal off: no job charges the month (renew_subscription_core answers
    -- not_renewed), so a wallet credit, the hourly job or a lifted pause
    -- changes nothing. The shop paying from its lock screen turns renewal
    -- back on first (pay_billing_lock). Never the demo store, as in the
    -- renewal.
    IF NOT _sub.auto_renew AND NOT coalesce(_tenant.is_demo, false) THEN
        RETURN jsonb_build_object('success', true, 'outcome', 'not_renewed', 'plan', _sub.plan,
                                  'error', 'Renewal is off: not charged');
    END IF;

    -- The unpaid period becomes payable again; renew_subscription_core either
    -- charges it (and opens the next month) or puts it back to past_due.
    IF _sub.status = 'past_due' THEN
        _sub.status := (CASE WHEN public.tenant_effective_status(_tenant.status, _tenant.restrictions) = 'trial'
                             THEN 'trialing' ELSE 'active' END)::public.subscription_status;
        UPDATE public.subscriptions SET status = _sub.status, updated_at = _now WHERE id = _sub.id;
    END IF;
    IF _sub.current_period_end > _now THEN
        _sub.current_period_end := _now;
        UPDATE public.subscriptions SET current_period_end = _now, updated_at = _now WHERE id = _sub.id;
    END IF;

    RETURN public.renew_subscription_core(_sub.id, _sub.current_period_end);
END;
$function$;
REVOKE ALL ON FUNCTION public.settle_billing_lock(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_billing_lock(uuid, boolean) TO service_role;

-- public.renew_subscription_core from 20261224162337_plan_prices_and_fees_as_charged.sql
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
      FROM public.tenants t WHERE t.id = _sub.tenant_id FOR NO KEY UPDATE;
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
