-- Three more days for a ready shop with no order yet (Ali's vote, 24 Dec 2026).
--
-- A shop that did its part (its store is open and a product is on sale) and
-- still had no real order has not seen what it would pay for, so the bill
-- comes too early. Its trial gets three more days by itself, once, the day
-- before it ends or that day, and before the "ends tomorrow" reminder.
--
-- Everything a super admin's gift of trial days does (admin_extend_trial)
-- happens here too: the trial and its subscription move together, the staff
-- log gets an extend_trial line (by "system", source first_order_days) and the
-- wallet ledger a gift row, so Trials, Revenue's given away and the money
-- check read it like any other gift.
--
-- Never for the demo store, a prospect's store, the house plan, a shop that is
-- not on trial, or one whose trial already ended.
--
-- Rollback: SELECT cron.unschedule('first-order-days');
--   DROP FUNCTION public.give_first_order_days(timestamptz, integer);
--   DROP TABLE public.trial_first_order_days;

CREATE TABLE public.trial_first_order_days (
    -- One row a shop: the days come once.
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants (id) ON DELETE CASCADE,
    days integer NOT NULL CHECK (days BETWEEN 1 AND 14),
    previous_end timestamptz NOT NULL,
    new_end timestamptz NOT NULL,
    given_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.trial_first_order_days IS
    'Trial days a ready shop with no order got by itself, once (give_first_order_days). A shop reads its own through my_trial_report.';

-- No policy: the functions read and write it, nobody else.
ALTER TABLE public.trial_first_order_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.trial_first_order_days FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.trial_first_order_days TO service_role;

CREATE FUNCTION public.give_first_order_days(_now timestamptz DEFAULT now(), _days integer DEFAULT 3)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _local timestamp := _now AT TIME ZONE 'Asia/Baghdad';
    _today date := (_now AT TIME ZONE 'Asia/Baghdad')::date;
    _shop record;
    _old_end timestamptz;
    _new_end timestamptz;
    _plan public.plan_tier;
    _trial_plan public.plan_tier;
    _subs integer;
    _log_id uuid;
    _owner uuid;
    _given integer := 0;
BEGIN
    -- The owner's phone hears of it, so the reminders' hours hold here too.
    IF extract(hour FROM _local) < 10 OR extract(hour FROM _local) >= 21 THEN
        RETURN jsonb_build_object('given', 0, 'skipped', 'quiet_hours');
    END IF;

    FOR _shop IN
        SELECT t.id
          FROM public.tenants t
         WHERE t.status = 'trial'
           AND public.tenant_effective_status(t.status, t.restrictions) = 'trial'
           AND NOT t.is_demo
           AND NOT t.is_prospect
           AND t.plan IS DISTINCT FROM 'internal'
           AND t.trial_ends_at > _now
           AND (t.trial_ends_at AT TIME ZONE 'Asia/Baghdad')::date <= _today + 1
           -- Its store is open, with something to buy.
           AND t.store_config_v2 -> 'schema_version' IS NOT NULL
           AND EXISTS (SELECT 1 FROM public.products p
                        WHERE p.tenant_id = t.id
                          AND p.status = 'active'
                          AND p.is_visible
                          AND NOT coalesce(p.is_archived, false)
                          AND NOT coalesce(p.is_supply, false))
           AND NOT EXISTS (SELECT 1 FROM public.admin_order_facts f WHERE f.tenant_id = t.id)
           AND NOT EXISTS (SELECT 1 FROM public.trial_first_order_days g WHERE g.tenant_id = t.id)
         ORDER BY t.trial_ends_at, t.id
    LOOP
        -- admin_extend_trial's locks, in its order.
        PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _shop.id::text));
        PERFORM 1
           FROM public.subscriptions
          WHERE tenant_id = _shop.id
            AND status IN ('trialing', 'past_due')
          ORDER BY id
            FOR UPDATE;
        SELECT t.trial_ends_at, t.plan
          INTO _old_end, _plan
          FROM public.tenants t
         WHERE t.id = _shop.id AND t.status = 'trial' AND t.trial_ends_at > _now
           FOR UPDATE;
        CONTINUE WHEN NOT FOUND;

        _new_end := _old_end + make_interval(days => _days);
        INSERT INTO public.trial_first_order_days (tenant_id, days, previous_end, new_end, given_at)
        VALUES (_shop.id, _days, _old_end, _new_end, _now)
        ON CONFLICT DO NOTHING;
        CONTINUE WHEN NOT FOUND;

        UPDATE public.tenants
           SET trial_ends_at = _new_end
         WHERE id = _shop.id;
        UPDATE public.subscriptions
           SET status = 'trialing',
               current_period_end = _new_end,
               updated_at = now()
         WHERE tenant_id = _shop.id
           AND status IN ('trialing', 'past_due');
        GET DIAGNOSTICS _subs = ROW_COUNT;

        INSERT INTO public.admin_activity_logs
            (admin_user_id, actor_email, admin_label, tenant_id, action, details)
        VALUES
            (NULL, NULL, 'system', _shop.id, 'extend_trial',
             jsonb_build_object(
                 'days', _days,
                 'reason', 'The shop is ready and had no order yet',
                 'was_locked', false,
                 'previous_trial_ends_at', _old_end,
                 'new_trial_ends_at', _new_end,
                 'subscriptions_moved', _subs,
                 'source', 'first_order_days'))
        RETURNING id INTO _log_id;

        SELECT coalesce(s.pending_plan, s.plan) INTO _trial_plan
          FROM public.subscriptions s
         WHERE s.tenant_id = _shop.id
           AND s.status IN ('trialing', 'past_due')
         ORDER BY s.created_at DESC
         LIMIT 1;
        PERFORM public.record_free_days_gift(_log_id, _shop.id, 'trial_days', _days,
                                             coalesce(_trial_plan, _plan), _new_end, NULL);

        -- A line in the owner's bell, which rings their phone (push_rings).
        _owner := public.shop_message_owner(_shop.id);
        IF _owner IS NOT NULL THEN
            INSERT INTO public.notifications (
                tenant_id, type, category, audience, recipient_id, actor_name,
                entity_type, entity_id, entity_label, payload, priority, group_key)
            VALUES (
                _shop.id, 'billing.trial_reminder', 'system', 'user', _owner, 'Fermi',
                NULL, NULL, NULL,
                jsonb_build_object('reminder', 'first_order_days', 'days', _days),
                'normal',
                'trial_reminder:' || _shop.id::text || ':first_order_days');
        END IF;
        _given := _given + 1;
    END LOOP;

    RETURN jsonb_build_object('given', _given);
END;
$function$;
REVOKE ALL ON FUNCTION public.give_first_order_days(timestamptz, integer) FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.give_first_order_days(timestamptz, integer) IS
    'Hourly: three more trial days, once, for a shop whose store is open with a product on sale and no real order, when its trial ends today or tomorrow (Baghdad).';

-- Before the trial reminders (52 * * * *), so a shop that gets the days is not told its trial ends tomorrow.
SELECT cron.schedule('first-order-days', '46 * * * *', $cron$SELECT public.give_first_order_days()$cron$);
