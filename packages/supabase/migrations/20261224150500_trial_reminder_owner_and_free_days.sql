-- Money audit round 1: the trial tools (B4, B11).
--
-- 1. trial_reminders_send looked for a member with role 'owner'. A shop's
--    members are only admin, employee or viewer, so no reminder could ever go
--    out. The owner is the first active admin to join who is not our staff, as
--    admin_shop_window_facts names them.
-- 2. admin_trial_numbers called a shop "lost" while it was open on free days
--    staff gave: they make the shop active and leave trial_ends_at behind. It
--    is running until its free days end, and lost after, if it never paid.
--
-- No row changes; the four reminder switches stay as they are.
-- Rollback: the two bodies from 20261216020000_admin_trial_tools.sql.

CREATE OR REPLACE FUNCTION public.trial_reminders_send(_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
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
                   (SELECT m.user_id FROM public.tenant_members m
                     WHERE m.tenant_id = t.id AND m.role = 'admin' AND m.status = 'active'
                       AND NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = m.user_id)
                       AND NOT EXISTS (SELECT 1 FROM public.support_viewer_users v WHERE v.user_id = m.user_id)
                     ORDER BY m.joined_at NULLS LAST, m.invited_at NULLS LAST, m.user_id LIMIT 1) AS owner_id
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
$$;

REVOKE ALL ON FUNCTION public.trial_reminders_send(timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_trial_numbers(_month date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    _today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    _from date;
    _to date;
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_trial_numbers is service-role only' USING ERRCODE = '42501';
    END IF;
    _from := date_trunc('month', coalesce(_month, _today))::date;
    _to := (_from + interval '1 month')::date;

    WITH shops AS (
        -- Every real shop, with where its trial stands. A shop counts as paid
        -- once it has one paid plan month (paid_plan_months, the rule the
        -- paying count uses). Lost: not paid, and its trial has ended or
        -- staff wrote why it left; never while it is open on free days staff
        -- gave, which end on ends_at.
        SELECT t.id,
               t.display_id,
               t.business_name,
               (t.created_at AT TIME ZONE 'Asia/Baghdad')::date AS started_on,
               coalesce(free.until, t.trial_ends_at) AS ends_at,
               pm.paid_at,
               x.reason,
               coalesce(o.orders, 0) AS orders,
               pm.paid_at IS NULL AND free.until IS NULL AND (coalesce(t.trial_ends_at <= now(), false) OR x.tenant_id IS NOT NULL
                                       OR t.status::text = 'cancelled') AS lost
          FROM public.tenants t
          LEFT JOIN LATERAL (
                SELECT min(p.paid_at) AS paid_at FROM public.paid_plan_months() p WHERE p.tenant_id = t.id
          ) pm ON true
          LEFT JOIN LATERAL (
                SELECT max(s.current_period_end) AS until
                  FROM public.subscriptions s
                 WHERE s.tenant_id = t.id
                   AND s.status = 'active'
                   AND s.current_period_end > now()
                   AND public.tenant_effective_status(t.status, t.restrictions) = 'active'
          ) free ON true
          LEFT JOIN public.shop_exit_reasons x ON x.tenant_id = t.id
          LEFT JOIN LATERAL (
                SELECT count(*)::integer AS orders FROM public.admin_order_facts f WHERE f.tenant_id = t.id
          ) o ON true
         WHERE NOT t.is_demo
           AND NOT t.is_prospect
           AND t.plan IS DISTINCT FROM 'internal'
    ),
    month AS (
        SELECT * FROM shops WHERE started_on >= _from AND started_on < _to
    ),
    weeks AS (
        -- The last 8 weeks, Saturday to Friday as the Iraqi week runs.
        SELECT w.week_start
          FROM generate_series(0, 7) g(n)
         CROSS JOIN LATERAL (
                SELECT (_today - ((extract(dow FROM _today)::integer + 1) % 7) - 7 * (7 - g.n))::date AS week_start
         ) w
    )
    SELECT jsonb_build_object(
        'month', to_char(_from, 'YYYY-MM'),
        'started', (SELECT count(*) FROM month),
        'paid', (SELECT count(*) FROM month WHERE paid_at IS NOT NULL),
        'lost', (SELECT count(*) FROM month WHERE lost),
        'lost_no_order', (SELECT count(*) FROM month WHERE lost AND orders = 0),
        'running', (SELECT count(*) FROM month WHERE paid_at IS NULL AND NOT lost),
        'ending_in_3_days', (SELECT count(*) FROM month
                              WHERE paid_at IS NULL AND NOT lost AND ends_at < now() + interval '3 days'),
        'weeks', (SELECT jsonb_agg(jsonb_build_object(
                         'week_start', wk.week_start,
                         'started', (SELECT count(*) FROM shops s
                                      WHERE s.started_on >= wk.week_start AND s.started_on < wk.week_start + 7),
                         'paid', (SELECT count(*) FROM shops s
                                   WHERE s.started_on >= wk.week_start AND s.started_on < wk.week_start + 7
                                     AND s.paid_at IS NOT NULL)
                     ) ORDER BY wk.week_start) FROM weeks wk),
        -- Reasons written this month, whatever month the shop started in.
        'reasons', coalesce((SELECT jsonb_object_agg(r.reason, r.n) FROM (
                         SELECT x.reason, count(*) AS n
                           FROM public.shop_exit_reasons x
                           JOIN shops s ON s.id = x.tenant_id
                          WHERE (x.updated_at AT TIME ZONE 'Asia/Baghdad')::date >= _from
                            AND (x.updated_at AT TIME ZONE 'Asia/Baghdad')::date < _to
                          GROUP BY x.reason) r), '{}'::jsonb),
        -- Shops whose trial ended unpaid 7 days ago or more with no reason
        -- yet: the form asks staff for one (last 60 days only).
        'needs_reason', coalesce((SELECT jsonb_agg(jsonb_build_object(
                         'tenant_id', s.id, 'display_id', s.display_id, 'name', s.business_name,
                         'trial_ended_at', s.ends_at, 'orders', s.orders) ORDER BY s.ends_at DESC)
                           FROM shops s
                          WHERE s.paid_at IS NULL AND s.reason IS NULL
                            AND s.ends_at <= now() - interval '7 days'
                            AND s.ends_at > now() - interval '60 days'), '[]'::jsonb)
    ) INTO _result;
    RETURN _result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_trial_numbers(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_trial_numbers(date) TO service_role;
