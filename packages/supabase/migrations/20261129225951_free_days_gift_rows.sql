-- Staff money desk, part 1 (fee audit thread, Ali's yes 29 Nov: g3, g4, k3,
-- r2, r4): free days go in the ledger.
--
-- APPLY ONLY AFTER, and together with 20261129223100:
--   1. the staff console build that knows the money check's three gift kinds
--      (apps/admin/lib/money-check.ts) is live: its schema refuses a kind it
--      does not know, so the Money check page and the hourly job would fail;
--   2. the merchant app build that words gift rows (Billing and the wallet:
--      "هدية من فيرمي", days, worth, end date) is live: the backfill below
--      writes a row on a live shop at once, which an older build would show
--      as a 0 IQD charge in English.
--
-- Fee audit F-03 (P1): staff gave free time (a longer trial, free days on a
-- paid month, a free unlock, a trial turned into a paid month) and it was
-- written only in the staff log. The wallet ledger, the shop's history and
-- the money check could not see it, and nobody could say what it was worth.
--
-- Now each of the four staff steps writes, in the same transaction as the
-- change itself, one wallet_transactions row of the new type 'gift':
--   amount_iqd     0, so the balance, the wallet_sum check and the billing
--                  lock trigger (amount_iqd > 0) are untouched: free days
--                  are time, not money
--   gift_kind      trial_days | month_days | free_unlock | paid_month
--   gift_days      the days given
--   gift_worth_iqd the plan's monthly price (with add-ons, at that moment)
--                  / 30 x days; prices are not versioned, so it is frozen here
--   gift_until     the new end of the trial or the paid period
--   reference_id   'gift:<admin_activity_logs.id>' of the staff step, whose
--                  details keep the staff reason (never shown to the shop)
-- The shop can read the row (wallet_transactions RLS), so it carries no
-- staff wording: the merchant app words it from the gift_* columns.
--
-- Revenue stays paid money: admin_income_facts reads only charge and refund
-- rows, and the top-up figures only 'topup' rows, so gifts sit beside them.
--
-- Earlier staff steps get their gift row now (created_at = the step's time),
-- so the ledger holds every free day these four staff steps ever gave. Other
-- free time is not a gift row (the approved scope names these four steps):
-- the first month of a lead's store (convert_lead_atomic, which the money
-- check already reads as month_from_lead), free lock orders
-- (admin_add_lock_orders) and plan changes (admin_update_shop).
--
-- A gift row is a staff step, not the shop at work: the Merchants list's
-- "last active" (admin_merchant_list_stats.last_wallet_at) leaves it out
-- (20261129223200).
--
-- admin_money_check gains three kinds:
--   gift_without_step  a gift row with no matching staff step
--   gift_wrong_days    a gift row whose days differ from its staff step
--   step_without_gift  a staff step that gave free time with no gift row
--
-- admin_given_away_months (Revenue page, r2) and admin_gift_desk (the money
-- desk's Give tab) read the gift rows. Service role only.

-- ---------------------------------------------------------------------------
-- The ledger learns the gift row
-- ---------------------------------------------------------------------------

ALTER TABLE public.wallet_transactions DROP CONSTRAINT wallet_transactions_type_check;
ALTER TABLE public.wallet_transactions
    ADD CONSTRAINT wallet_transactions_type_check
    CHECK (type IN ('topup', 'charge', 'refund', 'adjustment', 'gift'));

ALTER TABLE public.wallet_transactions
    ADD COLUMN gift_kind text,
    ADD COLUMN gift_days integer,
    ADD COLUMN gift_worth_iqd integer,
    ADD COLUMN gift_until timestamptz;

COMMENT ON COLUMN public.wallet_transactions.gift_kind IS 'Gift rows only: trial_days, month_days, free_unlock or paid_month.';
COMMENT ON COLUMN public.wallet_transactions.gift_days IS 'Gift rows only: free days given.';
COMMENT ON COLUMN public.wallet_transactions.gift_worth_iqd IS 'Gift rows only: plan price / 30 x days when given.';
COMMENT ON COLUMN public.wallet_transactions.gift_until IS 'Gift rows only: the new end of the trial or paid period.';

-- A CHECK passes on NULL, so a gift row with a missing kind, days, worth or
-- reference would slip through a plain AND: the coalesce makes it fail.
ALTER TABLE public.wallet_transactions
    ADD CONSTRAINT wallet_transactions_gift_shape CHECK (
        CASE WHEN type = 'gift' THEN
             coalesce(
                 amount_iqd = 0
             AND gift_kind IN ('trial_days', 'month_days', 'free_unlock', 'paid_month')
             AND gift_days BETWEEN 1 AND 365
             AND gift_worth_iqd >= 0
             AND gift_until IS NOT NULL
             AND reference_id LIKE 'gift:%', false)
        ELSE gift_kind IS NULL AND gift_days IS NULL AND gift_worth_iqd IS NULL AND gift_until IS NULL
        END);

-- One gift row per staff step.
CREATE UNIQUE INDEX uq_wallet_tx_gift ON public.wallet_transactions (reference_id) WHERE type = 'gift';

-- The Give tab's latest gifts, Today's top-ups and gifts and Revenue's given
-- away read the ledger by type and time across shops; the other indexes all
-- lead with the shop.
CREATE INDEX idx_wallet_tx_type_created ON public.wallet_transactions (type, created_at DESC);

-- ---------------------------------------------------------------------------
-- The one writer: called by the four staff steps after their log row
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.record_free_days_gift(
    _log_id uuid,
    _tenant_id uuid,
    _kind text,
    _days integer,
    _plan public.plan_tier,
    _until timestamptz,
    _admin_user_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _worth integer;
    _balance numeric;
BEGIN
    IF _log_id IS NULL OR _tenant_id IS NULL THEN
        RAISE EXCEPTION 'a gift row needs its staff step and shop' USING ERRCODE = '22023';
    END IF;

    _worth := greatest(round(coalesce(public.subscription_price_iqd(_tenant_id, _plan), 0) * _days / 30.0), 0)::integer;

    -- The balance is read, not locked. A gift moves no money (amount 0), so
    -- there is nothing to hold still. Locking it here would cross the fee
    -- charge and the top-up (charge_usage_fee, admin_topup_wallet): they lock
    -- the wallet first and then write a ledger row, whose shop key waits on
    -- the tenant row the staff step already holds. The two would deadlock.
    -- balance_after can only miss a fee that commits in the same instant.
    SELECT w.balance_iqd INTO _balance FROM public.wallet w WHERE w.tenant_id = _tenant_id;

    INSERT INTO public.wallet_transactions
        (tenant_id, type, amount_iqd, balance_after_iqd, description, reference_id, created_by,
         gift_kind, gift_days, gift_worth_iqd, gift_until)
    VALUES
        (_tenant_id, 'gift', 0, coalesce(_balance, 0),
         CASE _kind
             WHEN 'trial_days' THEN 'Gift: ' || _days || ' free trial day' || CASE WHEN _days = 1 THEN '' ELSE 's' END
             WHEN 'month_days' THEN 'Gift: ' || _days || ' free day' || CASE WHEN _days = 1 THEN '' ELSE 's' END || ' on the paid plan'
             WHEN 'free_unlock' THEN 'Gift: unlocked free for ' || _days || ' day' || CASE WHEN _days = 1 THEN '' ELSE 's' END
             WHEN 'paid_month' THEN 'Gift: trial turned into ' || _days || ' free paid day' || CASE WHEN _days = 1 THEN '' ELSE 's' END
         END,
         'gift:' || _log_id::text, _admin_user_id,
         _kind, _days, _worth, _until);

    RETURN _worth;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_free_days_gift(uuid, uuid, text, integer, public.plan_tier, timestamptz, uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_free_days_gift(uuid, uuid, text, integer, public.plan_tier, timestamptz, uuid)
    TO service_role;

-- ---------------------------------------------------------------------------
-- The four staff steps: unchanged, plus RETURNING id on their log row and the
-- gift row after it
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_convert_trial(
    _tenant_id uuid,
    _days integer,
    _reason text,
    _admin_user_id uuid DEFAULT NULL,
    _actor_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _why text;
    _sub_id uuid;
    _sub_status public.subscription_status;
    _renewal_was_off boolean := false;
    _end timestamptz;
    _new_end timestamptz;
    _shop_status public.tenant_status;
    _plan public.plan_tier;
    _is_demo boolean;
    _is_prospect boolean;
    _email text;
    _log_id uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_convert_trial is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who did it comes from admin_users, never from the caller (B-02).
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 365 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 365' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));
    SELECT s.id, s.status, s.current_period_end, NOT s.auto_renew INTO _sub_id, _sub_status, _end, _renewal_was_off
      FROM public.subscriptions s
     WHERE s.tenant_id = _tenant_id
       FOR UPDATE;
    SELECT t.status, t.plan, t.is_demo, t.is_prospect INTO _shop_status, _plan, _is_demo, _is_prospect
      FROM public.tenants t
     WHERE t.id = _tenant_id
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    -- Every check comes before the first write: a refusal changes nothing.
    IF _is_demo THEN
        RETURN jsonb_build_object('success', false, 'error', 'demo_store');
    END IF;
    -- A lead's pre-built store is converted with the lead (convert_lead_atomic),
    -- which refuses a store that is no longer on its prospect trial.
    IF _is_prospect THEN
        RETURN jsonb_build_object('success', false, 'error', 'prospect_store');
    END IF;
    IF _shop_status = 'limited' THEN
        RETURN jsonb_build_object('success', false, 'error', 'paused');
    END IF;
    IF _shop_status <> 'trial' THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_trial', 'status', _shop_status);
    END IF;

    _new_end := now() + make_interval(days => _days);

    UPDATE public.tenants SET status = 'active', updated_at = now() WHERE id = _tenant_id;

    IF _sub_id IS NULL THEN
        INSERT INTO public.subscriptions
            (tenant_id, plan, status, current_period_start, current_period_end, auto_renew)
        VALUES
            (_tenant_id, _plan, 'active', now(), _new_end, true);
    ELSE
        UPDATE public.subscriptions
           SET plan = _plan, status = 'active', current_period_start = now(),
               current_period_end = _new_end, auto_renew = true, updated_at = now()
         WHERE id = _sub_id;
    END IF;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         CASE WHEN _admin_user_id IS NULL AND _email IS NULL THEN 'system' END,
         _tenant_id,
         'convert_trial',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'plan', _plan,
             'previous_subscription_status', _sub_status,
             'previous_period_end', _end,
             'current_period_end', _new_end
         )
         -- Free time is paid time: renewal comes on with it. When staff had
         -- turned it off, the row says so, as pay_billing_lock's does.
         || CASE WHEN _renewal_was_off THEN jsonb_build_object('auto_renew_turned_on', true) ELSE '{}'::jsonb END)
    RETURNING id INTO _log_id;

    -- The free paid days are a gift on the ledger, worth the plan's price.
    PERFORM public.record_free_days_gift(_log_id, _tenant_id, 'paid_month', _days, _plan, _new_end, _admin_user_id);

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _tenant_id,
        'status', 'active',
        'current_period_end', _new_end);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_extend_subscription(
    _tenant_id uuid,
    _days integer,
    _reason text,
    _admin_user_id uuid DEFAULT NULL::uuid,
    _actor_email text DEFAULT NULL::text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _sub_id uuid;
    _sub_status public.subscription_status;
    _end timestamptz;
    _new_end timestamptz;
    _new_sub_status public.subscription_status;
    _shop_status public.tenant_status;
    _is_demo boolean;
    _email text;
    _plan public.plan_tier;
    _log_id uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_extend_subscription is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Who did it comes from admin_users, never from the caller (B-02).
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 365 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 365' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    -- Lock order as renewal, the billing lock, change_plan and admin_update_shop.
    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));
    SELECT s.id, s.status, s.current_period_end, s.plan INTO _sub_id, _sub_status, _end, _plan
      FROM public.subscriptions s
     WHERE s.tenant_id = _tenant_id
     ORDER BY s.created_at DESC
     LIMIT 1
       FOR UPDATE;
    SELECT t.status, t.is_demo INTO _shop_status, _is_demo
      FROM public.tenants t
     WHERE t.id = _tenant_id
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    -- Every check comes before the first write: a refusal changes nothing.
    IF _sub_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_subscription');
    END IF;
    IF _is_demo THEN
        RETURN jsonb_build_object('success', false, 'error', 'demo_store');
    END IF;
    IF _shop_status = 'limited' THEN
        RETURN jsonb_build_object('success', false, 'error', 'paused');
    END IF;
    IF _shop_status = 'trial' OR _sub_status = 'trialing' THEN
        RETURN jsonb_build_object('success', false, 'error', 'still_trial');
    END IF;
    IF _shop_status <> 'active' THEN
        -- Suspended or cancelled: bring the shop back first, as its own logged step.
        RETURN jsonb_build_object('success', false, 'error', 'not_active', 'status', _shop_status);
    END IF;

    _new_end := greatest(coalesce(_end, now()), now()) + make_interval(days => _days);
    -- Paid through the new end; a cancelled renewal stays cancelled.
    _new_sub_status := CASE WHEN _sub_status IN ('past_due', 'incomplete') THEN 'active' ELSE _sub_status END;

    UPDATE public.subscriptions
       SET current_period_end = _new_end, status = _new_sub_status, updated_at = now()
     WHERE id = _sub_id;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         CASE WHEN _admin_user_id IS NULL AND _email IS NULL THEN 'system' END,
         _tenant_id,
         'extend_subscription',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'previous_period_end', _end,
             'current_period_end', _new_end,
             'subscription_status', _new_sub_status,
             'previous_subscription_status', _sub_status
         ))
    RETURNING id INTO _log_id;

    PERFORM public.record_free_days_gift(_log_id, _tenant_id, 'month_days', _days, _plan, _new_end, _admin_user_id);

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _tenant_id,
        'current_period_end', _new_end,
        'status', _new_sub_status);
END;
$function$;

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
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_force_unlock is service-role only' USING ERRCODE = '42501';
    END IF;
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
         nullif(btrim(_actor_email), ''),
         CASE WHEN _admin_user_id IS NULL AND nullif(btrim(_actor_email), '') IS NULL THEN 'system' END,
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
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_extend_trial is service-role only' USING ERRCODE = '42501';
    END IF;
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
         nullif(btrim(_actor_email), ''),
         CASE WHEN _admin_user_id IS NULL AND nullif(btrim(_actor_email), '') IS NULL THEN 'system' END,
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

-- ---------------------------------------------------------------------------
-- Earlier staff steps get their gift row, at the step's own time
-- ---------------------------------------------------------------------------

INSERT INTO public.wallet_transactions
    (tenant_id, type, amount_iqd, balance_after_iqd, description, reference_id, created_by, created_at,
     gift_kind, gift_days, gift_worth_iqd, gift_until)
SELECT a.tenant_id, 'gift', 0,
       coalesce((SELECT sum(x.amount_iqd) FROM public.wallet_transactions x
                  WHERE x.tenant_id = a.tenant_id AND x.created_at <= a.created_at), 0),
       CASE k.kind
           WHEN 'trial_days' THEN 'Gift: ' || k.days || ' free trial day' || CASE WHEN k.days = 1 THEN '' ELSE 's' END
           WHEN 'month_days' THEN 'Gift: ' || k.days || ' free day' || CASE WHEN k.days = 1 THEN '' ELSE 's' END || ' on the paid plan'
           WHEN 'free_unlock' THEN 'Gift: unlocked free for ' || k.days || ' day' || CASE WHEN k.days = 1 THEN '' ELSE 's' END
           WHEN 'paid_month' THEN 'Gift: trial turned into ' || k.days || ' free paid day' || CASE WHEN k.days = 1 THEN '' ELSE 's' END
       END,
       'gift:' || a.id::text,
       CASE WHEN EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.admin_user_id) THEN a.admin_user_id END,
       a.created_at,
       k.kind, k.days,
       greatest(round(coalesce(public.subscription_price_iqd(a.tenant_id,
                    CASE WHEN a.action = 'convert_trial' AND (a.details ->> 'plan') IN
                              ('starter', 'growth', 'professional', 'enterprise', 'internal')
                         THEN (a.details ->> 'plan')::public.plan_tier ELSE t.plan END), 0) * k.days / 30.0), 0)::integer,
       k.until
  FROM public.admin_activity_logs a
  JOIN public.tenants t ON t.id = a.tenant_id
 CROSS JOIN LATERAL (
        SELECT CASE a.action
                   WHEN 'extend_trial' THEN 'trial_days'
                   WHEN 'extend_subscription' THEN 'month_days'
                   WHEN 'force_unlock' THEN 'free_unlock'
                   WHEN 'convert_trial' THEN 'paid_month'
               END AS kind,
               CASE WHEN (a.details ->> 'days') ~ '^[0-9]{1,3}$' THEN (a.details ->> 'days')::integer END AS days,
               coalesce(a.details ->> 'new_trial_ends_at', a.details ->> 'current_period_end', a.details ->> 'period_end')::timestamptz AS until
       ) k
 WHERE a.action IN ('extend_trial', 'extend_subscription', 'force_unlock', 'convert_trial')
   AND k.days BETWEEN 1 AND 365
   AND k.until IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM public.wallet_transactions g
                    WHERE g.type = 'gift' AND g.reference_id = 'gift:' || a.id::text);

-- ---------------------------------------------------------------------------
-- r4: the hourly money check covers gifts (three new kinds, see the top)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_money_check(_since timestamptz DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET statement_timeout TO '60s'
AS $function$
DECLARE
    _rules_from constant timestamptz := '2026-11-16 05:00:00+00';
    _from timestamptz := greatest(coalesce(_since, now() - interval '45 days'), '2026-11-16 05:00:00+00'::timestamptz);
    _issues jsonb;
    _shops integer;
    _orders integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_money_check is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT count(*) INTO _shops FROM public.tenants t WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false);

    WITH shops AS (
        SELECT t.id, t.display_id, t.business_name, t.plan,
               public.tenant_effective_status(t.status, t.restrictions)::text AS status,
               pl.order_price_iqd AS order_price, pl.trial_whatsapp_cap AS trial_cap
          FROM public.tenants t
          LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
         WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
    ),
    recent_orders AS (
        SELECT s.id AS tenant_id, s.plan, s.status AS shop_status, s.order_price,
               x.o AS orow, (x.o).id AS id, (x.o).order_id AS order_no, (x.o).status AS status,
               (x.o).updated_at AS updated_at
          FROM shops s
         CROSS JOIN LATERAL (
                SELECT o FROM public.orders o
                 WHERE o.tenant_id = s.id
                   AND o.updated_at >= _from
                   AND o.created_at >= _rules_from
         ) x
    ),
    fee_rows AS (
        SELECT w.tenant_id,
               split_part(substring(w.reference_id FROM 11), '#', 1) AS order_ref,
               count(*) FILTER (WHERE w.type = 'charge') AS charged,
               count(*) FILTER (WHERE w.type = 'refund') AS given_back,
               (array_agg(-w.amount_iqd ORDER BY w.created_at DESC) FILTER (WHERE w.type = 'charge'))[1] AS last_fee,
               max(w.created_at) FILTER (WHERE w.type = 'charge') AS last_fee_at
          FROM public.wallet_transactions w
          JOIN shops s ON s.id = w.tenant_id
         WHERE w.reference_id LIKE 'delivered:%'
           AND w.type IN ('charge', 'refund')
           AND w.created_at >= _rules_from
         GROUP BY 1, 2
    ),
    fees AS (
        SELECT r.*, coalesce(f.charged, 0) - coalesce(f.given_back, 0) AS held, f.last_fee, f.last_fee_at,
               r.status IN ('delivered', 'completed') AS delivered,
               (    r.status IN ('delivered', 'completed')
                AND NOT coalesce((r.orow).is_return, false)
                AND coalesce((r.orow).billing_phase, '') NOT IN ('trial', 'trial_locked')
                AND public.order_is_billable(r.orow)
                AND r.plan IS DISTINCT FROM 'internal'
                AND r.shop_status IS DISTINCT FROM 'trial'
                AND coalesce(r.order_price, 0) > 0) AS due
          FROM recent_orders r
          LEFT JOIN fee_rows f ON f.tenant_id = r.tenant_id AND f.order_ref = r.id::text
    ),
    fee_issues AS (
        SELECT CASE
                   WHEN f.due AND f.held <= 0 THEN 'fee_missing'
                   WHEN f.held > 1 THEN 'fee_twice'
                   WHEN NOT f.delivered AND f.held > 0 THEN 'fee_not_returned'
                   WHEN f.delivered AND NOT f.due AND f.held > 0 THEN 'fee_on_free_order'
                   WHEN f.due AND f.held = 1 AND f.last_fee IS DISTINCT FROM f.order_price
                        AND NOT EXISTS (SELECT 1 FROM public.subscription_plan_changes c
                                         WHERE c.tenant_id = f.tenant_id AND c.changed_at >= f.last_fee_at)
                        THEN 'fee_wrong_amount'
               END AS kind,
               f.tenant_id, coalesce(f.order_no, f.id::text) AS ref,
               CASE WHEN f.due THEN f.order_price ELSE 0 END AS expected_iqd,
               coalesce(f.last_fee, 0) * greatest(f.held, 0) AS found_iqd,
               f.updated_at AS at
          FROM fees f
    ),
    month_issues AS (
        SELECT CASE WHEN EXISTS (SELECT 1 FROM public.leads l
                                  WHERE l.converted_tenant_id = s.id
                                    AND l.converted_at BETWEEN sub.current_period_start - interval '1 minute'
                                                           AND sub.current_period_start + interval '1 minute')
                    THEN 'month_from_lead' ELSE 'month_unexplained' END AS kind,
               s.id AS tenant_id, sub.id::text AS ref,
               public.subscription_price_iqd(s.id, sub.plan) AS expected_iqd,
               0::numeric AS found_iqd,
               sub.current_period_start AS at
          FROM shops s
          JOIN public.subscriptions sub ON sub.tenant_id = s.id
         WHERE s.status = 'active'
           AND s.plan IS DISTINCT FROM 'internal'
           AND sub.plan IS DISTINCT FROM 'internal'
           AND sub.status = 'active'
           AND sub.current_period_end > now()
           AND sub.current_period_start >= _rules_from
           AND coalesce(public.subscription_price_iqd(s.id, sub.plan), 0) > 0
           -- Paid: the renewal charges the month it opens, at most a day
           -- after its start (once-a-day job) or at its start (paid late).
           AND NOT EXISTS (
                SELECT 1 FROM public.wallet_transactions w
                 WHERE w.tenant_id = s.id
                   AND w.type = 'charge'
                   AND w.reference_id LIKE 'subscription:' || sub.id::text || ':%'
                   AND w.created_at BETWEEN sub.current_period_start - interval '1 minute'
                                        AND sub.current_period_start + interval '1 day 1 hour')
           -- Given: a logged staff step that set this very end.
           AND NOT EXISTS (
                SELECT 1 FROM public.admin_activity_logs a
                 WHERE a.tenant_id = s.id
                   AND a.action IN ('convert_trial', 'extend_subscription', 'force_unlock')
                   AND coalesce(a.details ->> 'current_period_end', a.details ->> 'period_end')::timestamptz
                       = sub.current_period_end)
    ),
    wallet_issues AS (
        SELECT 'wallet_sum' AS kind, w.tenant_id, w.id::text AS ref,
               coalesce(l.total, 0) AS expected_iqd, w.balance_iqd AS found_iqd, w.updated_at AS at
          FROM public.wallet w
          JOIN public.tenants t ON t.id = w.tenant_id AND NOT t.is_demo
          LEFT JOIN LATERAL (SELECT sum(x.amount_iqd) AS total FROM public.wallet_transactions x
                              WHERE x.tenant_id = w.tenant_id) l ON true
         WHERE w.balance_iqd IS DISTINCT FROM coalesce(l.total, 0)
    ),
    message_issues AS (
        SELECT 'message_unpaid' AS kind, c.tenant_id, c.interakt_message_id AS ref,
               coalesce(public.whatsapp_message_price(c.tenant_id, c.category = 'marketing'), 0)::numeric AS expected_iqd,
               coalesce(c.charged_iqd, 0)::numeric AS found_iqd, c.created_at AS at
          FROM public.whatsapp_message_charges c
          JOIN shops s ON s.id = c.tenant_id
         WHERE c.created_at >= _from
           AND (   c.paid_by = 'unpaid'
                OR (c.paid_by = 'shop' AND NOT EXISTS (
                        SELECT 1 FROM public.wallet_transactions w
                         WHERE w.type = 'charge'
                           AND w.reference_id LIKE 'whatsapp:%'
                           AND w.reference_id = 'whatsapp:' || c.interakt_message_id)))
        UNION ALL
        SELECT 'trial_over_cap', s.id, 'trial messages', s.trial_cap::numeric, count(*)::numeric, max(c.created_at)
          FROM shops s
          JOIN public.whatsapp_message_charges c ON c.tenant_id = s.id AND c.paid_by = 'trial'
         GROUP BY s.id, s.trial_cap
        HAVING count(*) > coalesce(s.trial_cap, 0)
    ),
    transfer_issues AS (
        SELECT CASE WHEN r.outcome = 'approved' THEN 'transfer_not_credited' ELSE 'transfer_rejected_credited' END AS kind,
               r.tenant_id, r.id::text AS ref,
               CASE WHEN r.outcome = 'approved' THEN r.credited_iqd ELSE 0 END::numeric AS expected_iqd,
               coalesce(x.total, 0) AS found_iqd, r.decided_at AS at
          FROM public.wallet_topup_requests r
          JOIN shops s ON s.id = r.tenant_id
          LEFT JOIN LATERAL (SELECT sum(w.amount_iqd) AS total FROM public.wallet_transactions w
                              WHERE w.tenant_id = r.tenant_id AND w.type = 'topup'
                                AND w.reference_id = 'topup_request:' || r.id::text) x ON true
         WHERE r.decided_at >= _from
           AND (   (r.outcome = 'approved' AND coalesce(x.total, 0) IS DISTINCT FROM r.credited_iqd::numeric)
                OR (r.outcome = 'rejected' AND coalesce(x.total, 0) <> 0))
    ),
    card_issues AS (
        SELECT CASE WHEN q.status = 'success' THEN 'card_not_credited' ELSE 'card_credited_unpaid' END AS kind,
               q.tenant_id, q.id::text AS ref,
               CASE WHEN q.status = 'success' THEN q.amount_iqd ELSE 0 END::numeric AS expected_iqd,
               coalesce(x.total, 0) AS found_iqd, coalesce(q.settled_at, q.created_at) AS at
          FROM public.qi_payments q
          JOIN shops s ON s.id = q.tenant_id
          LEFT JOIN LATERAL (SELECT sum(w.amount_iqd) AS total FROM public.wallet_transactions w
                              WHERE w.tenant_id = q.tenant_id AND w.type = 'topup'
                                AND w.reference_id = 'qi_payment:' || q.id::text) x ON true
         WHERE q.created_at >= _from
           AND (   (q.status = 'success' AND coalesce(x.total, 0) <= 0)
                OR (q.status <> 'success' AND coalesce(x.total, 0) <> 0))
    ),
    gift_rows AS (
        SELECT g.id, g.tenant_id, g.gift_kind, g.gift_days, g.gift_worth_iqd, g.created_at,
               a.id AS log_id, a.tenant_id AS log_tenant, step.kind AS log_kind,
               a.details ->> 'days' AS log_days
          FROM public.wallet_transactions g
          JOIN shops s ON s.id = g.tenant_id
          LEFT JOIN public.admin_activity_logs a
                 ON a.id = CASE WHEN substring(g.reference_id FROM 6) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                                THEN substring(g.reference_id FROM 6)::uuid END
          -- The gift each free-days step writes. A join, not a CASE, so the
          -- only words this function picks are the kinds it reports
          -- (apps/admin/lib/money-check.test.ts reads them from here).
          LEFT JOIN (VALUES ('extend_trial', 'trial_days'), ('extend_subscription', 'month_days'),
                            ('force_unlock', 'free_unlock'), ('convert_trial', 'paid_month')) AS step (action, kind)
                 ON step.action = a.action
         WHERE g.type = 'gift'
           AND g.created_at >= _from
    ),
    gift_issues AS (
        SELECT CASE
                   WHEN r.log_id IS NULL
                     OR r.log_tenant IS DISTINCT FROM r.tenant_id
                     OR r.gift_kind IS DISTINCT FROM r.log_kind
                        THEN 'gift_without_step'
                   WHEN CASE WHEN r.log_days ~ '^[0-9]{1,4}$' THEN r.gift_days <> r.log_days::integer ELSE true END
                        THEN 'gift_wrong_days'
               END AS kind,
               r.tenant_id, r.id::text AS ref,
               r.gift_worth_iqd::numeric AS expected_iqd, 0::numeric AS found_iqd, r.created_at AS at
          FROM gift_rows r
        UNION ALL
        -- A staff step that gave free time and left no gift row.
        SELECT 'step_without_gift', a.tenant_id, a.id::text, 0::numeric, 0::numeric, a.created_at
          FROM public.admin_activity_logs a
          JOIN shops s ON s.id = a.tenant_id
         WHERE a.action IN ('extend_trial', 'extend_subscription', 'force_unlock', 'convert_trial')
           AND a.created_at >= _from
           AND NOT EXISTS (SELECT 1 FROM public.wallet_transactions g
                            WHERE g.type = 'gift' AND g.reference_id = 'gift:' || a.id::text)
    ),
    everything AS (
        SELECT * FROM fee_issues WHERE kind IS NOT NULL
        UNION ALL SELECT * FROM month_issues
        UNION ALL SELECT * FROM wallet_issues
        UNION ALL SELECT * FROM message_issues
        UNION ALL SELECT * FROM transfer_issues
        UNION ALL SELECT * FROM card_issues
        UNION ALL SELECT * FROM gift_issues WHERE kind IS NOT NULL
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'kind', e.kind,
               'tenant_id', e.tenant_id,
               'display_id', t.display_id,
               'business_name', t.business_name,
               'ref', e.ref,
               'expected_iqd', e.expected_iqd,
               'found_iqd', e.found_iqd,
               'at', e.at)
             ORDER BY e.at DESC NULLS LAST, e.kind, e.ref), '[]'::jsonb)
      INTO _issues
      FROM everything e
      JOIN public.tenants t ON t.id = e.tenant_id;

    SELECT count(*) INTO _orders
      FROM public.tenants t
     CROSS JOIN LATERAL (SELECT 1 FROM public.orders o
                          WHERE o.tenant_id = t.id AND o.updated_at >= _from AND o.created_at >= _rules_from) x
     WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false);

    RETURN jsonb_build_object(
        'checked_at', now(),
        'since', _from,
        'shops', _shops,
        'orders', _orders,
        'issues', _issues);
END;
$function$;


REVOKE ALL ON FUNCTION public.admin_money_check(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_check(timestamptz) TO service_role;

-- ---------------------------------------------------------------------------
-- r2: given away, by Baghdad month, beside revenue (never inside it)
--   gifts / free_days / free_days_worth_iqd   gift rows
--   above_receipt_iqd / above_receipt_count   receipts credited above the
--                                             shop's own figure
--   owed_now_iqd / owed_shops                 fees shops owe today (wallets
--                                             below zero): earned, not paid
-- Customer shops only.
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.admin_given_away_months(_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_given_away_months is service-role only' USING ERRCODE = '42501';
    END IF;

    WITH shops AS (
        SELECT t.id FROM public.tenants t WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
    ),
    months AS (
        SELECT generate_series(date_trunc('month', _now AT TIME ZONE 'Asia/Baghdad') - interval '11 months',
                               date_trunc('month', _now AT TIME ZONE 'Asia/Baghdad'),
                               interval '1 month') AS m
    ),
    g AS (
        SELECT date_trunc('month', w.created_at AT TIME ZONE 'Asia/Baghdad') AS m,
               count(*)::integer AS n, sum(w.gift_days)::integer AS days, sum(w.gift_worth_iqd)::bigint AS worth
          FROM public.wallet_transactions w
          JOIN shops s ON s.id = w.tenant_id
         WHERE w.type = 'gift'
         GROUP BY 1
    ),
    a AS (
        SELECT date_trunc('month', r.decided_at AT TIME ZONE 'Asia/Baghdad') AS m,
               count(*)::integer AS n, sum(r.credited_iqd - r.amount_iqd)::bigint AS iqd
          FROM public.wallet_topup_requests r
          JOIN shops s ON s.id = r.tenant_id
         WHERE r.outcome = 'approved'
           AND r.credited_iqd > r.amount_iqd
         GROUP BY 1
    )
    SELECT jsonb_build_object(
        'months', (SELECT jsonb_agg(jsonb_build_object(
                              'month', to_char(months.m, 'YYYY-MM'),
                              'gifts', coalesce(g.n, 0),
                              'free_days', coalesce(g.days, 0),
                              'free_days_worth_iqd', coalesce(g.worth, 0),
                              'above_receipt_count', coalesce(a.n, 0),
                              'above_receipt_iqd', coalesce(a.iqd, 0))
                            ORDER BY months.m)
                     FROM months
                     LEFT JOIN g ON g.m = months.m
                     LEFT JOIN a ON a.m = months.m),
        'owed_now_iqd', (SELECT coalesce(sum(-w.balance_iqd), 0) FROM public.wallet w
                           JOIN shops s ON s.id = w.tenant_id WHERE w.balance_iqd < 0),
        'owed_shops', (SELECT count(*) FROM public.wallet w
                         JOIN shops s ON s.id = w.tenant_id WHERE w.balance_iqd < 0))
      INTO _result;

    RETURN _result;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_given_away_months(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_given_away_months(timestamptz) TO service_role;

-- ---------------------------------------------------------------------------
-- The Give tab: one shop by its number (what free time it can take and its
-- gifts so far, with the staff reason), and the latest gifts across shops.
-- The staff reason comes from the staff log, which only staff can read.
--
-- price_by_kind is the monthly price each step values its days at, picked
-- the way that step picks it, so the tab's worth (price / 30 x days, rounded)
-- is the worth the gift row gets:
--   trial_days   the trial's subscription, coalesce(pending_plan, plan)
--   month_days   the latest subscription's plan
--   free_unlock  the latest subscription's plan, else the shop's
--   paid_month   the shop's plan
-- price_iqd is trial_days' price for a shop on trial, month_days' otherwise.
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.admin_gift_desk(_display_id bigint DEFAULT NULL, _limit integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _shop jsonb;
    _recent jsonb;
    _tenant uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_gift_desk is service-role only' USING ERRCODE = '42501';
    END IF;

    IF _display_id IS NOT NULL THEN
        SELECT t.id INTO _tenant FROM public.tenants t WHERE t.display_id = _display_id;
    END IF;

    IF _tenant IS NOT NULL THEN
        SELECT jsonb_build_object(
                   'tenant_id', t.id,
                   'display_id', t.display_id,
                   'business_name', t.business_name,
                   'status', public.tenant_effective_status(t.status, t.restrictions)::text,
                   -- The status sees through a pause, and every free-days step
                   -- refuses a paused shop: say so, so the tab can.
                   'paused', t.status = 'limited',
                   'plan', t.plan::text,
                   'price_iqd', CASE WHEN public.tenant_effective_status(t.status, t.restrictions) = 'trial'
                                     THEN p.trial_days ELSE p.month_days END,
                   'price_by_kind', jsonb_build_object(
                        'trial_days', p.trial_days,
                        'month_days', p.month_days,
                        'free_unlock', p.month_days,
                        'paid_month', p.paid_month),
                   'is_demo', t.is_demo,
                   'is_prospect', coalesce(t.is_prospect, false),
                   'trial_ends_at', t.trial_ends_at,
                   'sub_status', sub.status::text,
                   'current_period_end', sub.current_period_end,
                   'auto_renew', sub.auto_renew,
                   'balance_iqd', coalesce(w.balance_iqd, 0),
                   'lock_reason', (SELECT bl.reason FROM public.tenant_billing_lock(t.id) bl LIMIT 1),
                   'gifts', coalesce((
                        SELECT jsonb_agg(jsonb_build_object(
                                   'id', g.id,
                                   'kind', g.gift_kind,
                                   'days', g.gift_days,
                                   'worth_iqd', g.gift_worth_iqd,
                                   'until', g.gift_until,
                                   'created_at', g.created_at,
                                   'created_by', g.created_by,
                                   'reason', a.details ->> 'reason',
                                   'actor_email', a.actor_email)
                                 ORDER BY g.created_at DESC)
                          FROM public.wallet_transactions g
                          LEFT JOIN public.admin_activity_logs a
                                 ON a.id = CASE WHEN substring(g.reference_id FROM 6) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                                                THEN substring(g.reference_id FROM 6)::uuid END
                         WHERE g.tenant_id = t.id AND g.type = 'gift'), '[]'::jsonb))
          INTO _shop
          FROM public.tenants t
          LEFT JOIN public.wallet w ON w.tenant_id = t.id
          LEFT JOIN LATERAL (SELECT x.status, x.current_period_end, x.auto_renew, x.plan
                               FROM public.subscriptions x
                              WHERE x.tenant_id = t.id
                              ORDER BY x.created_at DESC
                              LIMIT 1) sub ON true
          LEFT JOIN LATERAL (SELECT coalesce(x.pending_plan, x.plan) AS plan
                               FROM public.subscriptions x
                              WHERE x.tenant_id = t.id
                                AND x.status IN ('trialing', 'past_due')
                              ORDER BY x.created_at DESC
                              LIMIT 1) trial_sub ON true
         CROSS JOIN LATERAL (SELECT coalesce(public.subscription_price_iqd(t.id, coalesce(trial_sub.plan, t.plan)), 0) AS trial_days,
                                    coalesce(public.subscription_price_iqd(t.id, coalesce(sub.plan, t.plan)), 0) AS month_days,
                                    coalesce(public.subscription_price_iqd(t.id, t.plan), 0) AS paid_month) p
         WHERE t.id = _tenant;
    END IF;

    SELECT coalesce(jsonb_agg(x.row ORDER BY x.created_at DESC), '[]'::jsonb) INTO _recent
      FROM (SELECT g.created_at,
                   jsonb_build_object(
                       'id', g.id,
                       'tenant_id', g.tenant_id,
                       'display_id', t.display_id,
                       'business_name', t.business_name,
                       'kind', g.gift_kind,
                       'days', g.gift_days,
                       'worth_iqd', g.gift_worth_iqd,
                       'until', g.gift_until,
                       'created_at', g.created_at,
                       'created_by', g.created_by,
                       'reason', a.details ->> 'reason',
                       'actor_email', a.actor_email) AS row
              FROM public.wallet_transactions g
              JOIN public.tenants t ON t.id = g.tenant_id AND NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
              LEFT JOIN public.admin_activity_logs a
                     ON a.id = CASE WHEN substring(g.reference_id FROM 6) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                                    THEN substring(g.reference_id FROM 6)::uuid END
             WHERE g.type = 'gift'
             ORDER BY g.created_at DESC
             LIMIT greatest(least(coalesce(_limit, 30), 100), 1)) x;

    RETURN jsonb_build_object('shop', _shop, 'searched', _display_id, 'recent', _recent);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_gift_desk(bigint, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_gift_desk(bigint, integer) TO service_role;
