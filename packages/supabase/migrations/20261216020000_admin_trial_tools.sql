-- Admin app package 2, "Win the trial" (ideas 1, 2, 3, 24, 25, 4).
--
-- What the Trials page reads and writes:
--   1. admin_trial_tracks: every shop on trial with the day each setup step
--      was done (first product, store look, delivery prices, first order,
--      courier link, first money added) and its store check, in one read.
--   2. admin_trial_numbers: a month of trials (started, paid, lost, still
--      running), 8 weeks of starts and payers, and why shops left.
--   3. shop_exit_reasons + admin_set_exit_reason: one reason per shop that
--      left, from a short list, with a note.
--   4. staff_message_texts + admin_staff_texts / admin_save_staff_text: the
--      wording of every WhatsApp text staff send owners. Only a super admin
--      changes it; the admin app keeps the built-in wording as the fallback.
--   5. trial_reminder_switches / trial_reminder_log + trial_reminders_send:
--      four automatic reminders to the owner, every one OFF until a super
--      admin switches it on. A shop never gets the same reminder twice and
--      never more than one reminder on one Baghdad day (both are keys on the
--      log), and none goes out before 10 AM or from 9 PM Baghdad time.
--
-- Rules every part follows: the demo store, prospect stores and the house
-- (internal) plan are never counted; new tables have row security on and no
-- grants, so only the admin app's server reaches them through these
-- functions; every staff write lands in admin_activity_logs with who, what
-- and which shop. Each function refuses any caller but the service role.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

CREATE TABLE public.shop_exit_reasons (
    tenant_id   uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    reason      text NOT NULL CHECK (reason IN
                    ('price', 'no_orders', 'too_hard', 'rival', 'not_real', 'no_answer', 'other')),
    note        text CHECK (note IS NULL OR char_length(note) BETWEEN 1 AND 500),
    -- "Other" says what it was.
    CONSTRAINT shop_exit_reasons_other_has_note CHECK (reason <> 'other' OR note IS NOT NULL),
    set_by      uuid,
    set_by_email text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.shop_exit_reasons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_exit_reasons FROM PUBLIC, anon, authenticated;
CREATE INDEX shop_exit_reasons_updated_at_idx ON public.shop_exit_reasons (updated_at);

CREATE TABLE public.staff_message_texts (
    key          text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_.]{2,59}$'),
    body         text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
    updated_by   uuid,
    updated_by_email text,
    updated_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.staff_message_texts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_message_texts FROM PUBLIC, anon, authenticated;

CREATE TABLE public.trial_reminder_switches (
    key         text PRIMARY KEY CHECK (key IN
                    ('day1_welcome', 'day3_next_step', 'day6_ends_tomorrow', 'day8_locked')),
    is_on       boolean NOT NULL DEFAULT false,
    changed_by  uuid,
    changed_by_email text,
    changed_at  timestamptz
);
ALTER TABLE public.trial_reminder_switches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trial_reminder_switches FROM PUBLIC, anon, authenticated;
-- Every reminder starts OFF (plan: off until Ali switches it on).
INSERT INTO public.trial_reminder_switches (key, is_on)
VALUES ('day1_welcome', false), ('day3_next_step', false), ('day6_ends_tomorrow', false), ('day8_locked', false);

CREATE TABLE public.trial_reminder_log (
    tenant_id       uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    key             text NOT NULL REFERENCES public.trial_reminder_switches(key),
    baghdad_day     date NOT NULL,
    sent_at         timestamptz NOT NULL DEFAULT now(),
    notification_id uuid,
    -- The same reminder never twice.
    PRIMARY KEY (tenant_id, key),
    -- One reminder per shop per day at most.
    CONSTRAINT trial_reminder_log_one_a_day UNIQUE (tenant_id, baghdad_day)
);
ALTER TABLE public.trial_reminder_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trial_reminder_log FROM PUBLIC, anon, authenticated;
CREATE INDEX trial_reminder_log_sent_at_idx ON public.trial_reminder_log (sent_at);

-- ---------------------------------------------------------------------------
-- 1. The 7-day track and store check of every shop on trial
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_trial_tracks()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_trial_tracks is service-role only' USING ERRCODE = '42501';
    END IF;

    -- The same shops as admin_trial_pipeline: on trial now, or its trial
    -- ended and it has not paid. A step that is done but whose day was never
    -- recorded (a logo, a fee typed in the sign-up wizard) comes with at null.
    RETURN coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                   'tenant_id', t.id,
                   'display_id', t.display_id,
                   'name', t.business_name,
                   'slug', t.slug,
                   'created_at', t.created_at,
                   'trial_ends_at', t.trial_ends_at,
                   'owner_phone', nullif(btrim(coalesce(t.contact_phone, '')), ''),
                   -- What a month costs once the trial ends, for the "ask to subscribe" text.
                   'plan_price_iqd', pl.base_price_iqd,
                   'steps', jsonb_build_array(
                       jsonb_build_object('key', 'first_product', 'done', pr.first_at IS NOT NULL, 'at', pr.first_at),
                       jsonb_build_object('key', 'store_look',
                           'done', coalesce(t.store_config_rev, 0) > 0 OR sh.logo,
                           'at', CASE WHEN coalesce(t.store_config_rev, 0) > 0 OR sh.logo THEN ver.first_at END),
                       jsonb_build_object('key', 'delivery_prices', 'done', sh.fees,
                           'at', CASE WHEN sh.fees THEN ver.first_fees_at END),
                       jsonb_build_object('key', 'first_order', 'done', o.first_at IS NOT NULL, 'at', o.first_at),
                       jsonb_build_object('key', 'courier_link', 'done', pc.linked_at IS NOT NULL, 'at', pc.linked_at),
                       jsonb_build_object('key', 'first_money', 'done', m.first_at IS NOT NULL, 'at', m.first_at)
                   ),
                   'check', jsonb_build_object(
                       'logo', sh.logo,
                       'products', coalesce(pr.live, 0),
                       'products_without_photo', coalesce(pr.no_photo, 0),
                       'delivery_prices', sh.fees,
                       'store_visitors', coalesce(v.visitors, 0)
                   ),
                   'orders', coalesce(o.orders, 0),
                   'delivered', coalesce(o.delivered, 0),
                   'lock_reason', lk.reason,
                   'exit_reason', CASE WHEN x.tenant_id IS NULL THEN NULL ELSE jsonb_build_object(
                       'reason', x.reason, 'note', x.note, 'at', x.updated_at) END
               ) ORDER BY t.created_at, t.id)
          FROM public.tenants t
          LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
         CROSS JOIN LATERAL (
                SELECT nullif(btrim(coalesce(t.branding ->> 'logo_url', '')), '') IS NOT NULL AS logo,
                       -- The delivery screen never saves rates without a default fee,
                       -- and the sign-up wizard writes one only when the merchant typed it.
                       jsonb_typeof(t.store_config_v2 -> 'commerce' -> 'shipping' -> 'default_rate') = 'object'
                       OR coalesce(t.store_config_v2 -> 'commerce' -> 'shipping' -> 'rates', '{}'::jsonb) <> '{}'::jsonb
                       AS fees
         ) sh
          LEFT JOIN LATERAL (
                SELECT min(p.created_at) AS first_at,
                       count(*) FILTER (WHERE NOT p.is_archived)::integer AS live,
                       count(*) FILTER (WHERE NOT p.is_archived
                                          AND nullif(btrim(coalesce(p.image_url, '')), '') IS NULL
                                          AND coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(p.gallery_urls) = 'array'
                                                                               THEN p.gallery_urls END), 0) = 0)::integer AS no_photo
                  FROM public.products p
                 WHERE p.tenant_id = t.id AND NOT coalesce(p.is_supply, false)
          ) pr ON true
          LEFT JOIN LATERAL (
                SELECT min(sv.created_at) AS first_at,
                       min(sv.created_at) FILTER (WHERE sv.config -> 'commerce' -> 'shipping' IS NOT NULL
                                                   AND sv.config -> 'commerce' -> 'shipping' <> 'null'::jsonb) AS first_fees_at
                  FROM public.store_config_versions sv
                 WHERE sv.tenant_id = t.id
          ) ver ON true
          LEFT JOIN LATERAL (
                SELECT min(f.created_at) AS first_at,
                       count(*)::integer AS orders,
                       count(*) FILTER (WHERE f.is_earned)::integer AS delivered
                  FROM public.admin_order_facts f
                 WHERE f.tenant_id = t.id
          ) o ON true
          LEFT JOIN LATERAL (
                SELECT p.created_at AS linked_at
                  FROM public.prime_connections p
                 WHERE p.tenant_id = t.id AND p.is_active
          ) pc ON true
          LEFT JOIN LATERAL (
                SELECT min(w.created_at) AS first_at
                  FROM public.wallet_transactions w
                 WHERE w.tenant_id = t.id AND w.type = 'topup' AND w.amount_iqd > 0
          ) m ON true
          LEFT JOIN LATERAL (
                SELECT count(DISTINCT e.visitor_key)::integer AS visitors
                  FROM public.storefront_events e
                 WHERE e.tenant_id = t.id AND e.event_type = 'page_view'
          ) v ON true
          LEFT JOIN LATERAL (
                SELECT b.reason FROM public.tenant_billing_lock(t.id) b
                 WHERE b.reason IS NOT NULL LIMIT 1
          ) lk ON true
          LEFT JOIN public.shop_exit_reasons x ON x.tenant_id = t.id
         WHERE public.tenant_effective_status(t.status, t.restrictions) = 'trial'
           AND NOT t.is_demo
           AND NOT t.is_prospect
           AND t.plan IS DISTINCT FROM 'internal'
    ), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_trial_tracks() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_trial_tracks() TO service_role;

-- ---------------------------------------------------------------------------
-- 2. A month of trials
-- ---------------------------------------------------------------------------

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
        -- staff wrote why it left.
        SELECT t.id,
               t.display_id,
               t.business_name,
               (t.created_at AT TIME ZONE 'Asia/Baghdad')::date AS started_on,
               t.trial_ends_at,
               pm.paid_at,
               x.reason,
               coalesce(o.orders, 0) AS orders,
               pm.paid_at IS NULL AND (coalesce(t.trial_ends_at <= now(), false) OR x.tenant_id IS NOT NULL
                                       OR t.status::text = 'cancelled') AS lost
          FROM public.tenants t
          LEFT JOIN LATERAL (
                SELECT min(p.paid_at) AS paid_at FROM public.paid_plan_months() p WHERE p.tenant_id = t.id
          ) pm ON true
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
                              WHERE paid_at IS NULL AND NOT lost AND trial_ends_at < now() + interval '3 days'),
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
                         'trial_ended_at', s.trial_ends_at, 'orders', s.orders) ORDER BY s.trial_ends_at DESC)
                           FROM shops s
                          WHERE s.paid_at IS NULL AND s.reason IS NULL
                            AND s.trial_ends_at <= now() - interval '7 days'
                            AND s.trial_ends_at > now() - interval '60 days'), '[]'::jsonb)
    ) INTO _result;
    RETURN _result;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_trial_numbers(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_trial_numbers(date) TO service_role;

-- ---------------------------------------------------------------------------
-- 3. Why a shop left
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_set_exit_reason(
    _tenant_id uuid, _reason text, _note text, _admin_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    _email text;
    _note_clean text := nullif(btrim(coalesce(_note, '')), '');
    _old public.shop_exit_reasons;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_set_exit_reason is service-role only' USING ERRCODE = '42501';
    END IF;
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin', 'support_staff']);
    IF NOT EXISTS (SELECT 1 FROM public.tenants t
                    WHERE t.id = _tenant_id AND NOT t.is_demo AND NOT t.is_prospect
                      AND t.plan IS DISTINCT FROM 'internal') THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _reason IS NULL OR _reason NOT IN ('price', 'no_orders', 'too_hard', 'rival', 'not_real', 'no_answer', 'other') THEN
        RAISE EXCEPTION 'unknown reason' USING ERRCODE = '22023';
    END IF;
    IF _reason = 'other' AND _note_clean IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'note_needed');
    END IF;

    SELECT * INTO _old FROM public.shop_exit_reasons WHERE tenant_id = _tenant_id FOR UPDATE;

    INSERT INTO public.shop_exit_reasons (tenant_id, reason, note, set_by, set_by_email)
    VALUES (_tenant_id, _reason, left(_note_clean, 500), _admin_user_id, _email)
    ON CONFLICT (tenant_id) DO UPDATE
        SET reason = excluded.reason, note = excluded.note, set_by = excluded.set_by,
            set_by_email = excluded.set_by_email, updated_at = now();

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_admin_user_id, _email, _tenant_id, 'shop_exit_reason',
            jsonb_build_object('reason', _reason, 'note', left(_note_clean, 500),
                               'previous_reason', _old.reason, 'previous_note', _old.note));

    RETURN jsonb_build_object('success', true, 'reason', _reason);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_exit_reason(uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_exit_reason(uuid, text, text, uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Staff WhatsApp texts
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_staff_texts()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_staff_texts is service-role only' USING ERRCODE = '42501';
    END IF;
    RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
                'key', s.key, 'body', s.body, 'updated_by_email', s.updated_by_email,
                'updated_at', s.updated_at) ORDER BY s.key)
              FROM public.staff_message_texts s), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_staff_texts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_texts() TO service_role;

-- A null or empty _body puts the built-in wording back. Which keys exist and
-- which place holders each may use is the admin app's list (the route checks
-- the text against it before this runs); the database keeps the wording and
-- who changed it.
CREATE OR REPLACE FUNCTION public.admin_save_staff_text(_key text, _body text, _admin_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    _email text;
    _clean text := nullif(btrim(coalesce(_body, '')), '');
    _old text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_save_staff_text is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Only a super admin changes what every staff member sends.
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    IF _key IS NULL OR _key !~ '^[a-z][a-z0-9_.]{2,59}$' THEN
        RAISE EXCEPTION 'bad key' USING ERRCODE = '22023';
    END IF;
    IF _clean IS NOT NULL AND char_length(_clean) > 1000 THEN
        RAISE EXCEPTION 'text longer than 1000 characters' USING ERRCODE = '22023';
    END IF;

    SELECT body INTO _old FROM public.staff_message_texts WHERE key = _key FOR UPDATE;

    IF _clean IS NULL THEN
        DELETE FROM public.staff_message_texts WHERE key = _key;
    ELSE
        INSERT INTO public.staff_message_texts (key, body, updated_by, updated_by_email)
        VALUES (_key, _clean, _admin_user_id, _email)
        ON CONFLICT (key) DO UPDATE
            SET body = excluded.body, updated_by = excluded.updated_by,
                updated_by_email = excluded.updated_by_email, updated_at = now();
    END IF;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
    VALUES (_admin_user_id, _email, 'staff_text_change',
            jsonb_build_object('key', _key, 'old', _old, 'new', _clean));

    RETURN jsonb_build_object('success', true, 'key', _key, 'reset', _clean IS NULL);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_save_staff_text(text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_staff_text(text, text, uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- 5. Automatic trial reminders
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_trial_reminders()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_trial_reminders is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Sent and opened in the last 30 days, per reminder. Opened = the owner
    -- read it in the bell.
    RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
                'key', s.key, 'is_on', s.is_on, 'changed_by_email', s.changed_by_email,
                'changed_at', s.changed_at,
                'sent_30d', coalesce(c.sent, 0), 'opened_30d', coalesce(c.opened, 0),
                'last_sent_at', c.last_sent_at)
                ORDER BY array_position(ARRAY['day1_welcome', 'day3_next_step', 'day6_ends_tomorrow', 'day8_locked'], s.key))
              FROM public.trial_reminder_switches s
              LEFT JOIN LATERAL (
                    SELECT count(*)::integer AS sent,
                           count(*) FILTER (WHERE EXISTS (
                               SELECT 1 FROM public.notification_user_state u
                                WHERE u.notification_id = l.notification_id AND u.read_at IS NOT NULL))::integer AS opened,
                           max(l.sent_at) AS last_sent_at
                      FROM public.trial_reminder_log l
                     WHERE l.key = s.key AND l.sent_at > now() - interval '30 days'
              ) c ON true), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_trial_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_trial_reminders() TO service_role;

CREATE OR REPLACE FUNCTION public.admin_set_trial_reminder(_key text, _on boolean, _admin_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    _email text;
    _was boolean;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_set_trial_reminder is service-role only' USING ERRCODE = '42501';
    END IF;
    -- Only a super admin switches a message to every trial shop on or off.
    _email := public.staff_actor_email(_admin_user_id, ARRAY['super_admin']);
    IF _on IS NULL THEN
        RAISE EXCEPTION 'on or off is needed' USING ERRCODE = '22023';
    END IF;

    SELECT is_on INTO _was FROM public.trial_reminder_switches WHERE key = _key FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'unknown reminder' USING ERRCODE = '22023';
    END IF;

    UPDATE public.trial_reminder_switches
       SET is_on = _on, changed_by = _admin_user_id, changed_by_email = _email, changed_at = now()
     WHERE key = _key;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
    VALUES (_admin_user_id, _email, 'trial_reminder_switch',
            jsonb_build_object('key', _key, 'on', _on, 'was_on', _was));

    RETURN jsonb_build_object('success', true, 'key', _key, 'is_on', _on);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_trial_reminder(text, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_trial_reminder(text, boolean, uuid) TO service_role;

-- The hourly sender (pg_cron runs it as the owner). Day 1 is the Baghdad day
-- the shop signed up, as on the Trials track.
--   day1_welcome        day 1 or 2, still on trial
--   day3_next_step      day 3 or 4, still on trial, no product or no order yet
--                       (the payload names the first of the two not done)
--   day6_ends_tomorrow  the trial ends tomorrow (Baghdad), not paid
--   day8_locked         locked because the trial ended, locked in the last 3 days
-- Each goes to the shop's owner as a line in the bell; the bell pushes it
-- (push_rings below). The log's keys stop a repeat and a second one that day.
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
                     WHERE m.tenant_id = t.id AND m.role = 'owner' AND m.status = 'active'
                     ORDER BY m.joined_at NULLS LAST, m.id LIMIT 1) AS owner_id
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

-- push_rings as it is live (16 Dec, fermi.message included), plus the trial reminder:
-- the plan sends it "as push and in-app".
CREATE OR REPLACE FUNCTION public.push_rings(p_type text, p_category text, p_actor text, p_payload jsonb, p_entity_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
    SELECT CASE
        WHEN public.notification_kind(p_type, p_category) = 'attention' THEN true
        -- An unfinished checkout is not an order yet (the phone skips it too).
        WHEN p_type = 'order.created'
            THEN COALESCE(p_payload ->> 'new_status', 'new') IN ('new', 'confirmed')
        WHEN p_type = 'order.status_changed' THEN
            CASE
                WHEN p_payload ->> 'new_status' IS NULL
                     OR p_payload ->> 'old_status' IS NOT DISTINCT FROM p_payload ->> 'new_status'
                    THEN false
                WHEN p_payload ->> 'new_status' IN ('rejected', 'return_pending')
                    THEN NOT EXISTS (SELECT 1 FROM public.prime_shipments ps WHERE ps.order_id = p_entity_id)
                ELSE true
            END
        WHEN p_type = 'order.bulk_status_changed' THEN true
        WHEN p_type IN ('chat.mention', 'support.reply', 'fermi.message', 'team.member_joined', 'team.role_changed',
                        'digest', 'billing.trial_reminder')
            THEN true
        ELSE false
    END
$$;
REVOKE ALL ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) TO service_role;

-- Hourly at :52, apart from the other hourly jobs. It does nothing while
-- every switch is off.
SELECT cron.schedule('trial-reminders', '52 * * * *', $cron$SELECT public.trial_reminders_send()$cron$);
