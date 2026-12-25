-- Admin app round 2, idea 8 (Ali's yes 24 Dec 2026): a shop's admin turns its
-- own monthly renewal off and on, and says why it stops if it wants to. Staff
-- get a call to make the same day (9 AM for one turned off at night).
--
--   set_shop_renewal(shop, on, reason)   for the shop's admins, in a paid month
--       only: a trial or a locked month has nothing to renew, and paying the
--       lock already turns renewal back on (pay_billing_lock). One log row by
--       the shop, as pay_billing_lock writes it.
--   support_tasks.topic                  says why on the call. The call is a
--       staff_call_back with a renewal_* topic, beside any promised call, one
--       open per shop. Renewal back on closes it, whoever turned it on (a
--       trigger on subscriptions: the shop here or by paying its lock, or
--       staff); off again within a day opens the same one, so switching back
--       and forth never rings twice.
--   qi_auto_refill_due                   with renewal off, the saved card is no
--       longer charged for a month that will not be taken.
--   support_staff_visits                 what the shop did itself is not a
--       staff visit.
--
-- No row changes. Rollback: drop set_shop_renewal, the trigger
-- subscriptions_close_renewal_call and its function, run qi_auto_refill_due from
-- 20261224162337 and support_staff_visits from 20261117041821 again, delete the
-- renewal_* tasks, then put back the topic checks (20261116210528) and
-- support_tasks_one_open_staff_call_back (20261216030500).

ALTER TABLE public.support_tasks DROP CONSTRAINT support_tasks_topic_check;
ALTER TABLE public.support_tasks ADD CONSTRAINT support_tasks_topic_check
    CHECK (topic IN ('setup', 'renewal_no_orders', 'renewal_price', 'renewal_too_hard', 'renewal_closing', 'renewal_other', 'renewal_unsaid'));
ALTER TABLE public.support_tasks DROP CONSTRAINT support_tasks_topic_on_call_back;
ALTER TABLE public.support_tasks ADD CONSTRAINT support_tasks_topic_on_call_back
    CHECK (topic IS NULL
           OR (topic = 'setup' AND kind = 'call_back')
           OR (topic LIKE 'renewal\_%' AND kind = 'staff_call_back'));

DROP INDEX public.support_tasks_one_open_staff_call_back;
CREATE UNIQUE INDEX support_tasks_one_open_staff_call_back ON public.support_tasks USING btree (tenant_id)
    WHERE kind = 'staff_call_back' AND done_at IS NULL AND topic IS NULL;
CREATE UNIQUE INDEX support_tasks_one_open_renewal_call ON public.support_tasks USING btree (tenant_id)
    WHERE kind = 'staff_call_back' AND done_at IS NULL AND topic IS NOT NULL;

-- At commit, from the row as it then stands: pay_billing_lock turns renewal on
-- before it charges, and off again when the wallet is short.
CREATE FUNCTION public.close_renewal_call()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
    IF (SELECT s.auto_renew FROM public.subscriptions s WHERE s.id = NEW.id) THEN
        UPDATE public.support_tasks t SET done_at = now()
         WHERE t.tenant_id = NEW.tenant_id AND t.kind = 'staff_call_back'
           AND t.topic LIKE 'renewal\_%' AND t.done_at IS NULL;
    END IF;
    RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.close_renewal_call() FROM PUBLIC, anon, authenticated, service_role;

CREATE CONSTRAINT TRIGGER subscriptions_close_renewal_call
    AFTER UPDATE OF auto_renew ON public.subscriptions
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW WHEN (NEW.auto_renew AND OLD.auto_renew IS DISTINCT FROM true)
    EXECUTE FUNCTION public.close_renewal_call();

CREATE FUNCTION public.set_shop_renewal(p_tenant_id uuid, p_on boolean, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_now timestamptz := now();
    v_sub public.subscriptions%ROWTYPE;
    v_status text;
    v_plan text;
    v_topic text;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_tenant_id IS NULL OR NOT coalesce(public.is_tenant_admin(p_tenant_id), false) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    IF p_on IS NULL THEN
        RAISE EXCEPTION 'on or off required' USING ERRCODE = '22023';
    END IF;
    IF NOT p_on AND p_reason NOT IN ('no_orders', 'price', 'too_hard', 'closing', 'other') THEN
        RAISE EXCEPTION 'unknown reason' USING ERRCODE = '22023';
    END IF;

    -- Lock order as change_plan, renewal and the billing lock.
    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || p_tenant_id::text));
    SELECT * INTO v_sub FROM public.subscriptions s
     WHERE s.tenant_id = p_tenant_id ORDER BY s.created_at DESC LIMIT 1 FOR UPDATE;
    SELECT t.status::text, t.plan::text INTO v_status, v_plan
      FROM public.tenants t WHERE t.id = p_tenant_id FOR UPDATE;

    IF v_plan = 'internal' THEN
        RETURN jsonb_build_object('success', false, 'error', 'exempt');
    END IF;
    IF v_sub.id IS NULL
       OR v_status <> 'active'
       OR v_sub.status::text <> 'active'
       OR v_sub.current_period_end <= v_now
       OR EXISTS (SELECT 1 FROM public.tenant_billing_lock(p_tenant_id)) THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_paid_month');
    END IF;

    IF v_sub.auto_renew IS DISTINCT FROM p_on THEN
        UPDATE public.subscriptions s SET auto_renew = p_on, updated_at = v_now WHERE s.id = v_sub.id;
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, admin_label, tenant_id, action, details)
        VALUES (NULL, NULL, 'The shop', p_tenant_id, 'auto_renew_toggle',
                jsonb_build_object('auto_renew', p_on, 'source', 'shop_settings',
                    'reason', CASE WHEN p_on THEN 'The shop turned it back on itself'
                                   WHEN p_reason IS NULL THEN 'The shop turned it off itself and did not say why'
                                   ELSE 'The shop turned it off itself: '
                                        || CASE p_reason
                                               WHEN 'no_orders' THEN 'no orders came'
                                               WHEN 'price' THEN 'the price'
                                               WHEN 'too_hard' THEN 'too hard to use'
                                               WHEN 'closing' THEN 'closing the shop'
                                               ELSE 'another reason'
                                           END
                              END));

        IF NOT p_on AND NOT coalesce(public.tenant_is_demo(p_tenant_id), false) THEN
            v_topic := 'renewal_' || coalesce(p_reason, 'unsaid');
            -- Closed by the switch, not by a call, within the last day: the same call
            -- again, with the reason it gave before when it gives none now.
            UPDATE public.support_tasks s SET done_at = NULL, topic = CASE WHEN p_reason IS NULL THEN s.topic ELSE v_topic END
             WHERE s.id = (SELECT x.id FROM public.support_tasks x
                            WHERE x.tenant_id = p_tenant_id AND x.kind = 'staff_call_back'
                              AND x.topic LIKE 'renewal\_%' AND x.done_by IS NULL
                              AND (x.done_at IS NULL OR x.done_at > v_now - interval '1 day')
                            ORDER BY (x.done_at IS NULL) DESC, x.done_at DESC LIMIT 1);
            IF NOT FOUND THEN
                INSERT INTO public.support_tasks (tenant_id, kind, topic, due_at, created_at)
                VALUES (p_tenant_id, 'staff_call_back', v_topic, public.support_clock_start(v_now), v_now);
            END IF;
        END IF;
    END IF;

    RETURN jsonb_build_object('success', true, 'on', p_on, 'period_end', v_sub.current_period_end);
END;
$function$;
REVOKE ALL ON FUNCTION public.set_shop_renewal(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_shop_renewal(uuid, boolean, text) TO authenticated;

COMMENT ON FUNCTION public.set_shop_renewal(uuid, boolean, text) IS
    'The shop''s admin turns its monthly renewal on or off in a paid month. Off may say why and gives staff a call to make; on closes that call.';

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
               -- Renewal off takes nothing, so the card pays the day-to-day fees only.
               c.refill_below_iqd + CASE WHEN sub.auto_renew AND sub.current_period_end < now() + interval '1 day'
                                         THEN coalesce(public.subscription_price_iqd(c.tenant_id, coalesce(sub.pending_plan, sub.plan)), 0) ELSE 0 END AS need,
               (t.status <> 'trial' OR (sub.auto_renew AND sub.current_period_end < now() + interval '1 day')) AS billable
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

CREATE OR REPLACE FUNCTION public.support_staff_visits(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'action', l.action,
               'staff', nullif(btrim(a.display_name), ''),
               'at', l.created_at)
             ORDER BY l.created_at DESC), '[]'::jsonb)
    FROM (
        SELECT CASE g.action
                   WHEN 'plan_change' THEN 'change_plan'
                   WHEN 'status_change' THEN
                       CASE
                           WHEN g.details ->> 'status' = 'suspended' THEN 'suspend'
                           WHEN g.details ->> 'status' = 'active'
                                AND g.details ->> 'previous_status' IN ('suspended', 'limited', 'cancelled')
                               THEN 'reactivate'
                           ELSE 'status_change'
                       END
                   WHEN 'auto_renew_toggle' THEN
                       CASE WHEN g.details ->> 'auto_renew' = 'true' THEN 'auto_renew_on' ELSE 'auto_renew_off' END
                   ELSE g.action
               END AS action,
               g.admin_user_id,
               g.created_at
        FROM public.admin_activity_logs g
        WHERE g.tenant_id = p_tenant_id
          AND g.action IN (
              'impersonate', 'support_view',
              'extend_trial', 'extend_subscription', 'convert_trial',
              'change_plan', 'plan_change', 'status_change', 'auto_renew_toggle',
              'pause_tenant', 'unpause_tenant', 'suspend', 'bulk_suspend', 'reactivate',
              'top_up_wallet', 'top_up', 'bulk_top_up',
              'pause_whatsapp', 'resume_whatsapp',
              'support_reached_out', 'support_shop_taken')
          -- The shop's own switch or payment (set_shop_renewal, pay_billing_lock).
          AND coalesce(g.details ->> 'source', '') NOT IN ('shop_settings', 'shop_paid')
        ORDER BY g.created_at DESC
        LIMIT 50
    ) l
    LEFT JOIN public.admin_users a ON a.user_id = l.admin_user_id;
$$;

REVOKE ALL ON FUNCTION public.support_staff_visits(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_staff_visits(uuid) TO service_role;
