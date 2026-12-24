-- Two rules that missed shops (24 Dec 2026).
--
-- * trial_reminders_send looked for a member with role 'owner'. No shop has
--   one, the owner's role is 'admin', so a reminder switched on would reach
--   nobody. It asks shop_message_owner now. Every switch stays as it is (off).
-- * paid_plan_months keeps a shop paying for the day its renewal waits. From
--   the second month on that day was lost: the charge names the month's end in
--   whole seconds and the subscription's end has a fraction, so it always
--   looked later. The paying count dipped each day until the renewal ran.
--
-- No table, wallet, plan or switch changes.

CREATE OR REPLACE FUNCTION public.trial_reminders_send(_now timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _local timestamp := _now AT TIME ZONE 'Asia/Baghdad';
    _today date := (_now AT TIME ZONE 'Asia/Baghdad')::date;
    _shop record;
    _note uuid;
    _sent integer := 0;
BEGIN
    IF extract(hour FROM _local) < 10 OR extract(hour FROM _local) >= 21 THEN
        RETURN jsonb_build_object('sent', 0, 'skipped', 'quiet_hours');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.trial_reminder_switches WHERE is_on) THEN
        RETURN jsonb_build_object('sent', 0, 'skipped', 'all_off');
    END IF;

    FOR _shop IN
        WITH base AS (
            SELECT t.id,
                   t.status::text AS status,
                   t.trial_ends_at,
                   _today - (t.created_at AT TIME ZONE 'Asia/Baghdad')::date + 1 AS day,
                   EXISTS (SELECT 1 FROM public.products p
                            WHERE p.tenant_id = t.id AND NOT coalesce(p.is_supply, false)) AS has_product,
                   EXISTS (SELECT 1 FROM public.admin_order_facts f WHERE f.tenant_id = t.id) AS has_order,
                   EXISTS (SELECT 1 FROM public.paid_plan_months() pm WHERE pm.tenant_id = t.id) AS paid,
                   lk.reason AS lock_reason,
                   lk.since AS lock_since,
                   public.shop_message_owner(t.id) AS owner_id
              FROM public.tenants t
              LEFT JOIN LATERAL (
                    SELECT b.reason, b.since FROM public.tenant_billing_lock(t.id) b
                     WHERE b.reason IS NOT NULL LIMIT 1
              ) lk ON true
             WHERE NOT t.is_demo
               AND NOT t.is_prospect
               AND t.plan IS DISTINCT FROM 'internal'
               AND public.tenant_effective_status(t.status, t.restrictions) = 'trial'
               -- Not one already reminded today.
               AND NOT EXISTS (SELECT 1 FROM public.trial_reminder_log l
                                WHERE l.tenant_id = t.id AND l.baghdad_day = _today)
        ),
        due AS (
            SELECT b.id, b.owner_id, k.key, k.step, k.rank
              FROM base b
             CROSS JOIN LATERAL (VALUES
                    ('day8_locked', NULL::text, 1,
                     b.lock_reason = 'trial_ended' AND b.lock_since > _now - interval '3 days'),
                    ('day6_ends_tomorrow', NULL::text, 2,
                     b.lock_reason IS NULL AND NOT b.paid
                     AND (b.trial_ends_at AT TIME ZONE 'Asia/Baghdad')::date = _today + 1),
                    ('day3_next_step', CASE WHEN NOT b.has_product THEN 'first_product' ELSE 'first_order' END, 3,
                     b.lock_reason IS NULL AND b.day IN (3, 4) AND NOT (b.has_product AND b.has_order)),
                    ('day1_welcome', NULL::text, 4,
                     b.lock_reason IS NULL AND b.day IN (1, 2))
             ) k(key, step, rank, due)
              JOIN public.trial_reminder_switches s ON s.key = k.key AND s.is_on
             WHERE k.due
               AND b.owner_id IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM public.trial_reminder_log l WHERE l.tenant_id = b.id AND l.key = k.key)
        )
        -- The most pressing one per shop.
        SELECT DISTINCT ON (d.id) d.id, d.owner_id, d.key, d.step
          FROM due d
         ORDER BY d.id, d.rank
    LOOP
        INSERT INTO public.trial_reminder_log (tenant_id, key, baghdad_day, sent_at)
        VALUES (_shop.id, _shop.key, _today, _now)
        ON CONFLICT DO NOTHING;
        CONTINUE WHEN NOT FOUND;

        INSERT INTO public.notifications (
            tenant_id, type, category, audience, recipient_id, actor_name,
            entity_type, entity_id, entity_label, payload, priority, group_key)
        VALUES (
            _shop.id, 'billing.trial_reminder', 'system', 'user', _shop.owner_id, 'Fermi',
            NULL, NULL, NULL,
            jsonb_build_object('reminder', _shop.key, 'step', _shop.step),
            CASE WHEN _shop.key IN ('day6_ends_tomorrow', 'day8_locked') THEN 'high' ELSE 'normal' END,
            'trial_reminder:' || _shop.id::text || ':' || _shop.key)
        RETURNING id INTO _note;

        UPDATE public.trial_reminder_log SET notification_id = _note
         WHERE tenant_id = _shop.id AND key = _shop.key;
        _sent := _sent + 1;
    END LOOP;

    RETURN jsonb_build_object('sent', _sent);
END;
$function$;

CREATE OR REPLACE FUNCTION public.paid_plan_months()
 RETURNS TABLE(tenant_id uuid, paid_at timestamp with time zone, paid_until timestamp with time zone, month_end timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH charges AS (
        SELECT c.tenant_id, c.created_at,
               -- renew_subscription_core's rule: a month renewed less than a
               -- day after the last one ended continues from that end, which
               -- the charge's reference names; any other starts at its charge.
               CASE WHEN e.ended > c.created_at - interval '1 day' THEN e.ended
                    ELSE c.created_at END AS month_start
          FROM public.wallet_transactions c
          JOIN public.tenants t ON t.id = c.tenant_id
         CROSS JOIN LATERAL (
                SELECT substring(c.reference_id FROM ':([0-9]{8}T[0-9]{6})$')::timestamp AT TIME ZONE 'UTC' AS ended
         ) e
         WHERE c.type = 'charge'
           AND c.reference_id LIKE 'subscription:%'
           AND c.amount_iqd < 0
           AND NOT t.is_demo
           AND NOT t.is_prospect
    ),
    months AS (
        SELECT ch.tenant_id,
               ch.created_at AS paid_at,
               ch.month_start + interval '30 days' AS month_end,
               lead(ch.created_at) OVER w AS next_paid_at,
               lead(ch.month_start) OVER w AS next_start
          FROM charges ch
        WINDOW w AS (PARTITION BY ch.tenant_id ORDER BY ch.created_at)
    )
    SELECT m.tenant_id,
           m.paid_at,
           CASE
               -- The next month carried on from this one: the shop paid
               -- without a break, until that month's charge.
               WHEN m.next_start <= m.month_end THEN greatest(m.month_end, m.next_paid_at)
               -- The latest month has ended and its renewal has not run yet
               -- (once a day, 03:00 UTC): the shop is still paying for a day.
               -- Only for this month (no free days after it) and only where
               -- the renewal will charge: renewal on, an active shop (not
               -- paused or on hold), neither it nor its subscription
               -- Internal. A refused renewal (past_due) ends it on its day.
               WHEN m.next_start IS NULL AND m.month_end <= now() AND EXISTS (
                    SELECT 1
                      FROM public.subscriptions s
                      JOIN public.tenants st ON st.id = s.tenant_id
                     WHERE s.tenant_id = m.tenant_id
                       AND s.status = 'active'
                       AND s.auto_renew
                       -- The reference names the end in whole seconds, the subscription keeps the fraction.
                       AND s.current_period_end < m.month_end + interval '1 second'
                       AND s.plan IS DISTINCT FROM 'internal'
                       AND st.status = 'active'
                       AND st.plan IS DISTINCT FROM 'internal')
                    THEN m.month_end + interval '1 day'
               ELSE m.month_end
           END,
           m.month_end
      FROM months m
$function$;
