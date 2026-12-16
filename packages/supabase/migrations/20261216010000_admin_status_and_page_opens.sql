-- Admin app build plan, base + package 1 (16 Dec 2026).
--
-- 1. Page opens: one row per page, staff member and Baghdad day, so a new
--    page that nobody opens in its first two weeks is seen (plan: under 5
--    opens, fix it or fold it into Merchants).
-- 2. System status: every 5 minutes the admin app (service role) reads the
--    signals below, judges each part of Fermi and records one row per part
--    in system_checks. The status page draws the last 24 hours from it.
--    A part turning red sends one push to the super admins, at most once per
--    part per hour, and one when it is back. Parts switched off on purpose
--    (system_parts_off) are grey and silent.
-- 3. The morning brief: one push to the super admins at 9:00 AM Baghdad.
--
-- Everything is read and written by the service role only (RLS on, no
-- policies, no grants to anon or authenticated). The functions are guarded
-- by their grants: execute is revoked from PUBLIC, anon and authenticated,
-- given to the service role; pg_cron runs the brief as the owner.

-- ---------------------------------------------------------------------------
-- 1. Page opens
-- ---------------------------------------------------------------------------

CREATE TABLE public.admin_page_opens (
    page          text    NOT NULL CHECK (page ~ '^/[a-z0-9/_\[\]-]{0,79}$'),
    admin_user_id uuid    NOT NULL,
    day           date    NOT NULL,
    opens         integer NOT NULL DEFAULT 1 CHECK (opens > 0),
    PRIMARY KEY (page, admin_user_id, day)
);

CREATE INDEX admin_page_opens_day_idx ON public.admin_page_opens (day);

ALTER TABLE public.admin_page_opens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_page_opens FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_page_opens TO service_role;

-- One more open of `p_page` by `p_admin` today (Baghdad). Days older than
-- 120 are dropped as the table is written, so it never grows past a season.
CREATE FUNCTION public.admin_note_page_open(p_page text, p_admin uuid, p_now timestamptz DEFAULT now())
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
    v_day date := (p_now AT TIME ZONE 'Asia/Baghdad')::date;
BEGIN
    INSERT INTO public.admin_page_opens AS o (page, admin_user_id, day, opens)
    VALUES (p_page, p_admin, v_day, 1)
    ON CONFLICT (page, admin_user_id, day) DO UPDATE SET opens = o.opens + 1;

    DELETE FROM public.admin_page_opens WHERE day < v_day - 120;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_note_page_open(text, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_note_page_open(text, uuid, timestamptz) TO service_role;

-- Opens per page and person over the last `p_days` Baghdad days, with the
-- first day each page was opened at all (a page's "first two weeks").
CREATE FUNCTION public.admin_page_open_counts(p_days integer DEFAULT 14, p_now timestamptz DEFAULT now())
RETURNS TABLE (page text, admin_user_id uuid, opens bigint, first_day date)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
    WITH since AS (
        SELECT (p_now AT TIME ZONE 'Asia/Baghdad')::date - (greatest(1, least(p_days, 120)) - 1) AS day
    ), firsts AS (
        SELECT o.page, min(o.day) AS first_day FROM public.admin_page_opens o GROUP BY o.page
    )
    SELECT o.page, o.admin_user_id, sum(o.opens)::bigint, f.first_day
    FROM public.admin_page_opens o
    JOIN firsts f ON f.page = o.page
    WHERE o.day >= (SELECT day FROM since)
    GROUP BY o.page, o.admin_user_id, f.first_day
    ORDER BY o.page, o.admin_user_id;
$function$;

REVOKE ALL ON FUNCTION public.admin_page_open_counts(integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_page_open_counts(integer, timestamptz) TO service_role;

-- ---------------------------------------------------------------------------
-- 2. System status
-- ---------------------------------------------------------------------------

-- The parts the page shows, in its order. The admin app's list (lib/system-status.ts) must match.
CREATE TABLE public.system_checks (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    part       text        NOT NULL CHECK (part IN ('orders', 'store', 'prime', 'hourly_jobs', 'admin_lists', 'receipts', 'phone_alerts', 'whatsapp')),
    checked_at timestamptz NOT NULL DEFAULT now(),
    state      text        NOT NULL CHECK (state IN ('ok', 'warn', 'down', 'off', 'unknown')),
    fact       text        NOT NULL DEFAULT '' CHECK (length(fact) <= 200),
    detail     jsonb       NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX system_checks_part_time_idx ON public.system_checks (part, checked_at DESC);
CREATE INDEX system_checks_time_idx ON public.system_checks (checked_at);

ALTER TABLE public.system_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.system_checks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.system_checks TO service_role;

-- Parts switched off on purpose: grey on the page, never an alert.
CREATE TABLE public.system_parts_off (
    part      text        PRIMARY KEY CHECK (part IN ('orders', 'store', 'prime', 'hourly_jobs', 'admin_lists', 'receipts', 'phone_alerts', 'whatsapp')),
    off_since timestamptz NOT NULL DEFAULT now(),
    set_by    uuid,
    note      text        NOT NULL DEFAULT '' CHECK (length(note) <= 200)
);

ALTER TABLE public.system_parts_off ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.system_parts_off FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.system_parts_off TO service_role;

-- The WhatsApp sender is off on purpose today (Ali, 14 Dec).
INSERT INTO public.system_parts_off (part, note)
VALUES ('whatsapp', 'Switched off on purpose by Ali, 14 Dec 2026');

-- Every push the status sent: what keeps it to one per part per hour, and the brief to one a day.
CREATE TABLE public.system_alerts (
    id      bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    part    text        NOT NULL,
    kind    text        NOT NULL CHECK (kind IN ('down', 'back', 'brief')),
    sent_at timestamptz NOT NULL DEFAULT now(),
    day     date        NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Baghdad')::date,
    body    text        NOT NULL DEFAULT ''
);

CREATE INDEX system_alerts_part_time_idx ON public.system_alerts (part, sent_at DESC);
CREATE UNIQUE INDEX system_alerts_one_brief_a_day ON public.system_alerts (day) WHERE kind = 'brief';

ALTER TABLE public.system_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.system_alerts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.system_alerts TO service_role;

-- The signals one round of checks reads. Orders are real store orders, as
-- admin_order_facts counts them, without the demo store or stores built for
-- a lead. Our own shop's orders count here: the page asks whether stores
-- take orders, and today most orders are ours.
CREATE FUNCTION public.system_status_signals(p_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
    WITH real_orders AS (
        SELECT o.created_at
        FROM public.orders o
        JOIN public.tenants t ON t.id = o.tenant_id
        WHERE o.created_at >= p_now - interval '29 days'
          AND o.created_at <= p_now
          AND o.deleted_at IS NULL
          AND o.status <> 'pending_checkout'
          AND NOT COALESCE(o.is_test, false)
          AND NOT COALESCE(o.guide_practice, false)
          AND o.take_kind IS NULL
          AND NOT COALESCE(t.is_demo, false)
          AND NOT COALESCE(t.is_prospect, false)
    ), local AS (
        SELECT (p_now AT TIME ZONE 'Asia/Baghdad') AS now_local
    ), today AS (
        SELECT extract(hour FROM r.created_at AT TIME ZONE 'Asia/Baghdad')::int AS hour
        FROM real_orders r, local l
        WHERE (r.created_at AT TIME ZONE 'Asia/Baghdad')::date = l.now_local::date
    ), same_hour AS (
        -- This hour of this weekday, in each of the last 4 weeks.
        SELECT count(*) AS orders
        FROM real_orders r, local l
        WHERE (r.created_at AT TIME ZONE 'Asia/Baghdad')::date IN (
                  l.now_local::date - 7, l.now_local::date - 14, l.now_local::date - 21, l.now_local::date - 28)
          AND extract(hour FROM r.created_at AT TIME ZONE 'Asia/Baghdad') = extract(hour FROM l.now_local)
    )
    SELECT jsonb_build_object(
        'orders', jsonb_build_object(
            'last_order_at', (SELECT max(created_at) FROM real_orders),
            'last_hour', (SELECT count(*) FROM real_orders WHERE created_at > p_now - interval '1 hour'),
            'today', (SELECT count(*) FROM today),
            'usual_hour', round((SELECT orders FROM same_hour) / 4.0, 1),
            'by_hour', (SELECT jsonb_agg(COALESCE(c.n, 0) ORDER BY h.hour)
                        FROM generate_series(0, 23) AS h(hour)
                        LEFT JOIN (SELECT hour, count(*) AS n FROM today GROUP BY hour) c ON c.hour = h.hour),
            'shops_today', (SELECT count(DISTINCT o.tenant_id)
                            FROM public.orders o JOIN public.tenants t ON t.id = o.tenant_id, local l
                            WHERE o.created_at >= p_now - interval '1 day'
                              AND (o.created_at AT TIME ZONE 'Asia/Baghdad')::date = l.now_local::date
                              AND o.deleted_at IS NULL AND o.status <> 'pending_checkout'
                              AND NOT COALESCE(o.is_test, false) AND NOT COALESCE(o.guide_practice, false)
                              AND o.take_kind IS NULL AND NOT COALESCE(t.is_demo, false)
                              AND NOT COALESCE(t.is_prospect, false))
        ),
        'prime', (
            SELECT jsonb_build_object(
                'links', count(*),
                'last_synced_at', max(c.last_synced_at),
                'stale_links', count(*) FILTER (WHERE c.last_synced_at IS NULL OR c.last_synced_at < p_now - interval '90 minutes'),
                'login_refused', count(*) FILTER (WHERE c.last_error ~* '(401|unauthori[sz]ed|login|sign[ -]?in|token)'),
                'with_error', count(*) FILTER (WHERE c.last_error IS NOT NULL),
                'error_sample', left(max(c.last_error), 160),
                'stuck_changes', (
                    SELECT count(*) FROM public.prime_shipments s
                    WHERE s.cancelled_at IS NULL
                      AND ((s.push_needed_at IS NOT NULL AND s.push_needed_at < p_now - interval '1 hour')
                        OR (s.cancel_needed_at IS NOT NULL AND s.cancel_needed_at < p_now - interval '1 hour')))
            )
            FROM public.prime_connections c
            WHERE c.is_active
        ),
        'phone_alerts', (
            SELECT jsonb_build_object(
                'sent_hour', count(*) FILTER (WHERE d.status = 'sent' AND d.created_at > p_now - interval '1 hour'),
                'failed_hour', count(*) FILTER (WHERE d.status = 'failed' AND d.created_at > p_now - interval '1 hour'),
                'last_sent_at', max(d.created_at) FILTER (WHERE d.status = 'sent')
            )
            FROM public.notification_deliveries d
            WHERE d.channel IN ('push', 'app')
              AND d.created_at > p_now - interval '2 days'
        ),
        'receipts', (
            SELECT jsonb_build_object('waiting', count(*), 'oldest_at', min(w.created_at))
            FROM public.wallet_topup_requests w
            WHERE w.decided_at IS NULL
        ),
        'demo_store_slug', (SELECT t.slug FROM public.tenants t WHERE t.is_demo LIMIT 1),
        'parts_off', COALESCE((SELECT jsonb_agg(p.part ORDER BY p.part) FROM public.system_parts_off p), '[]'::jsonb)
    );
$function$;

REVOKE ALL ON FUNCTION public.system_status_signals(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_status_signals(timestamptz) TO service_role;

-- Queues one staff push to every active super admin with a phone or
-- browser that takes them. Returns whether it was queued. A push is a
-- nudge: if queueing fails, the check is still recorded.
CREATE FUNCTION public.system_status_push(p_title text, p_body text, p_tag text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_url        text;
    v_secret     text;
    v_recipients uuid[];
BEGIN

    SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
    FROM public.chat_push_config c WHERE c.id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN false; END IF;

    SELECT array_agg(DISTINCT a.user_id) INTO v_recipients
    FROM public.admin_users a
    WHERE a.is_active
      AND a.admin_role = 'super_admin'
      AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = a.user_id);
    IF v_recipients IS NULL THEN RETURN false; END IF;

    BEGIN
        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_build_object(
                'kind', 'status',
                'title', left(p_title, 80),
                'body', left(p_body, 240),
                'tag', p_tag,
                'recipients', to_jsonb(v_recipients))
        );
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'system_status_push: push not queued (%): %', p_tag, SQLERRM;
        RETURN false;
    END;
    RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.system_status_push(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_status_push(text, text, text) TO service_role;

-- Records one round of checks ({part, state, fact, detail} each), keeps 35
-- days, and sends the alerts this round calls for:
--   down: a part (not off on purpose) is red now, and no "down" push for it
--         went out in the last hour;
--   back: a part was red in its previous check and is fine now, and a "down"
--         push went out for that stop.
-- Returns the alerts sent, as [{part, kind}].
CREATE FUNCTION public.system_record_checks(p_checks jsonb, p_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_check  jsonb;
    v_part   text;
    v_state  text;
    v_fact   text;
    v_prev   text;
    v_name   text;
    v_off    boolean;
    v_sent   jsonb := '[]'::jsonb;
    v_names  constant jsonb := jsonb_build_object(
        'orders', 'Orders coming in', 'store', 'Store pages', 'prime', 'Prime courier link',
        'hourly_jobs', 'Hourly jobs', 'admin_lists', 'Admin lists', 'receipts', 'Receipts queue',
        'phone_alerts', 'Phone alerts', 'whatsapp', 'WhatsApp sender');
BEGIN
    IF jsonb_typeof(p_checks) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'system_record_checks needs an array of checks' USING ERRCODE = '22023';
    END IF;

    FOR v_check IN SELECT * FROM jsonb_array_elements(p_checks) LOOP
        v_part  := v_check->>'part';
        v_state := v_check->>'state';
        v_fact  := left(COALESCE(v_check->>'fact', ''), 200);
        v_name  := COALESCE(v_names->>v_part, v_part);
        v_off   := EXISTS (SELECT 1 FROM public.system_parts_off o WHERE o.part = v_part);
        IF v_off THEN v_state := 'off'; END IF;

        SELECT c.state INTO v_prev
        FROM public.system_checks c
        WHERE c.part = v_part
        ORDER BY c.checked_at DESC
        LIMIT 1;

        INSERT INTO public.system_checks (part, checked_at, state, fact, detail)
        VALUES (v_part, p_now, v_state, v_fact, COALESCE(v_check->'detail', '{}'::jsonb));

        IF v_state = 'down' AND NOT EXISTS (
            SELECT 1 FROM public.system_alerts a
            WHERE a.part = v_part AND a.kind = 'down' AND a.sent_at > p_now - interval '1 hour'
        ) THEN
            INSERT INTO public.system_alerts (part, kind, sent_at, day, body)
            VALUES (v_part, 'down', p_now, (p_now AT TIME ZONE 'Asia/Baghdad')::date, v_fact);
            PERFORM public.system_status_push(v_name || ' is not working', v_fact, 'status-' || v_part);
            v_sent := v_sent || jsonb_build_object('part', v_part, 'kind', 'down');
        ELSIF v_prev = 'down' AND v_state IN ('ok', 'warn') AND EXISTS (
            SELECT 1 FROM public.system_alerts a
            WHERE a.part = v_part AND a.kind = 'down'
              AND a.sent_at > COALESCE((
                  SELECT max(c.checked_at) FROM public.system_checks c
                  WHERE c.part = v_part AND c.state <> 'down' AND c.checked_at < p_now), '-infinity'::timestamptz)
        ) THEN
            INSERT INTO public.system_alerts (part, kind, sent_at, day, body)
            VALUES (v_part, 'back', p_now, (p_now AT TIME ZONE 'Asia/Baghdad')::date, v_fact);
            PERFORM public.system_status_push(v_name || ' is working again', v_fact, 'status-' || v_part);
            v_sent := v_sent || jsonb_build_object('part', v_part, 'kind', 'back');
        END IF;
    END LOOP;

    DELETE FROM public.system_checks WHERE checked_at < p_now - interval '35 days';
    DELETE FROM public.system_alerts WHERE sent_at < p_now - interval '120 days';
    RETURN v_sent;
END;
$function$;

REVOKE ALL ON FUNCTION public.system_record_checks(jsonb, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_record_checks(jsonb, timestamptz) TO service_role;

-- What the status page draws, in one read:
--   parts: per part its newest check, 96 slots of 15 minutes (the worst
--          state in each, oldest first; null = not checked), and its share
--          of checks this Baghdad month that were not red;
--   incidents: the last 10 red stretches of the last 35 days, newest first;
--   off: the parts switched off on purpose.
CREATE FUNCTION public.system_status_board(p_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
    WITH slots AS (
        SELECT date_bin(interval '15 minutes', p_now, timestamptz '2000-01-01') - interval '15 minutes' * (95 - i) AS slot_start, i
        FROM generate_series(0, 95) AS i
    ), day_rows AS (
        SELECT c.part, c.state, date_bin(interval '15 minutes', c.checked_at, timestamptz '2000-01-01') AS slot_start
        FROM public.system_checks c
        WHERE c.checked_at > p_now - interval '24 hours 15 minutes'
    ), worst AS (
        SELECT part, slot_start,
               (array['unknown', 'off', 'ok', 'warn', 'down'])[max(CASE state WHEN 'down' THEN 5 WHEN 'warn' THEN 4 WHEN 'ok' THEN 3 WHEN 'off' THEN 2 ELSE 1 END)] AS state
        FROM day_rows
        GROUP BY part, slot_start
    ), parts AS (
        SELECT DISTINCT c.part FROM public.system_checks c WHERE c.checked_at > p_now - interval '35 days'
    ), newest AS (
        SELECT DISTINCT ON (c.part) c.part, c.state, c.fact, c.checked_at, c.detail
        FROM public.system_checks c
        ORDER BY c.part, c.checked_at DESC
    ), month AS (
        SELECT c.part,
               round(100.0 * count(*) FILTER (WHERE c.state <> 'down') / nullif(count(*) FILTER (WHERE c.state <> 'off'), 0), 1) AS up_pct
        FROM public.system_checks c
        WHERE c.checked_at >= date_trunc('month', p_now AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad'
          AND c.state <> 'off'
        GROUP BY c.part
    ), ordered AS (
        SELECT c.part, c.state, c.checked_at, c.fact,
               CASE WHEN c.state = 'down' AND lag(c.state) OVER w IS DISTINCT FROM 'down' THEN 1 ELSE 0 END AS starts,
               lead(c.checked_at) OVER w AS next_at
        FROM public.system_checks c
        WHERE c.checked_at > p_now - interval '35 days'
        WINDOW w AS (PARTITION BY c.part ORDER BY c.checked_at)
    ), islands AS (
        SELECT part, state, checked_at, fact, next_at,
               sum(starts) OVER (PARTITION BY part ORDER BY checked_at) AS island
        FROM ordered
    ), incidents AS (
        SELECT part,
               min(checked_at) AS started_at,
               CASE WHEN bool_or(next_at IS NULL) THEN NULL ELSE max(next_at) END AS ended_at,
               (array_agg(fact ORDER BY checked_at))[1] AS fact
        FROM islands
        WHERE state = 'down'
        GROUP BY part, island
    )
    SELECT jsonb_build_object(
        'checked_at', (SELECT max(checked_at) FROM newest),
        'parts', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'part', n.part,
                'state', n.state,
                'fact', n.fact,
                'checked_at', n.checked_at,
                'detail', n.detail,
                'month_up_pct', m.up_pct,
                'slots', (SELECT jsonb_agg(w.state ORDER BY s.i)
                          FROM slots s LEFT JOIN worst w ON w.part = n.part AND w.slot_start = s.slot_start)
            ) ORDER BY n.part)
            FROM newest n
            JOIN parts p ON p.part = n.part
            LEFT JOIN month m ON m.part = n.part
        ), '[]'::jsonb),
        'month_up_pct', (
            SELECT round(100.0 * count(*) FILTER (WHERE c.state <> 'down') / nullif(count(*), 0), 1)
            FROM public.system_checks c
            WHERE c.checked_at >= date_trunc('month', p_now AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad'
              AND c.state <> 'off'
        ),
        'incidents', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('part', i.part, 'started_at', i.started_at, 'ended_at', i.ended_at, 'fact', i.fact)
                             ORDER BY i.started_at DESC)
            FROM (SELECT * FROM incidents ORDER BY started_at DESC LIMIT 10) i
        ), '[]'::jsonb),
        'off', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('part', o.part, 'off_since', o.off_since, 'note', o.note) ORDER BY o.part)
            FROM public.system_parts_off o
        ), '[]'::jsonb)
    );
$function$;

REVOKE ALL ON FUNCTION public.system_status_board(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_status_board(timestamptz) TO service_role;

-- Switches a part off on purpose, or back on, for a super admin, with a row
-- in the staff log. The route checks the permission (update_settings); this
-- checks the person is an active super admin as well.
CREATE FUNCTION public.system_set_part_off(p_part text, p_off boolean, p_admin uuid, p_note text DEFAULT '')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
BEGIN
    IF p_part NOT IN ('orders', 'store', 'prime', 'hourly_jobs', 'admin_lists', 'receipts', 'phone_alerts', 'whatsapp') THEN
        RAISE EXCEPTION 'No part called %', p_part USING ERRCODE = '22023';
    END IF;
    SELECT a.email INTO v_email
    FROM public.admin_users a
    WHERE a.user_id = p_admin AND a.is_active AND a.admin_role = 'super_admin';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Only a super admin switches a part off' USING ERRCODE = '42501';
    END IF;

    IF p_off THEN
        INSERT INTO public.system_parts_off (part, off_since, set_by, note)
        VALUES (p_part, now(), p_admin, left(COALESCE(p_note, ''), 200))
        ON CONFLICT (part) DO UPDATE SET set_by = excluded.set_by, note = excluded.note;
    ELSE
        DELETE FROM public.system_parts_off WHERE part = p_part;
    END IF;

    IF p_off THEN
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
        VALUES (p_admin, v_email, NULL, 'status_part_off', jsonb_build_object('part', p_part, 'note', left(COALESCE(p_note, ''), 200)));
    ELSE
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
        VALUES (p_admin, v_email, NULL, 'status_part_on', jsonb_build_object('part', p_part, 'note', left(COALESCE(p_note, ''), 200)));
    END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.system_set_part_off(text, boolean, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_set_part_off(text, boolean, uuid, text) TO service_role;

-- ---------------------------------------------------------------------------
-- 3. Morning brief, 9:00 AM Baghdad
-- ---------------------------------------------------------------------------

-- One line for the super admins: yesterday's new shops, orders and money
-- added, trials ending today, receipts waiting, and the status in a word.
-- Once a Baghdad day (system_alerts_one_brief_a_day). Returns the line, or
-- null when today's brief already went out.
CREATE FUNCTION public.system_morning_brief(p_now timestamptz DEFAULT now())
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_today     date := (p_now AT TIME ZONE 'Asia/Baghdad')::date;
    v_from      timestamptz := (v_today - 1)::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_to        timestamptz := v_today::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_new_shops bigint;
    v_orders    bigint;
    v_sales     numeric;
    v_money_in  numeric;
    v_ending    bigint;
    v_receipts  bigint;
    v_red       text;
    v_line      text;
    v_names     constant jsonb := jsonb_build_object(
        'orders', 'Orders coming in', 'store', 'Store pages', 'prime', 'Prime courier link',
        'hourly_jobs', 'Hourly jobs', 'admin_lists', 'Admin lists', 'receipts', 'Receipts queue',
        'phone_alerts', 'Phone alerts', 'whatsapp', 'WhatsApp sender');
BEGIN
    IF EXISTS (SELECT 1 FROM public.system_alerts a WHERE a.kind = 'brief' AND a.day = v_today) THEN
        RETURN NULL;
    END IF;

    SELECT count(*) INTO v_new_shops
    FROM public.tenants t
    WHERE t.created_at >= v_from AND t.created_at < v_to
      AND NOT COALESCE(t.is_demo, false) AND NOT COALESCE(t.is_prospect, false) AND t.plan IS DISTINCT FROM 'internal';

    SELECT count(*), COALESCE(sum(o.price), 0) INTO v_orders, v_sales
    FROM public.orders o JOIN public.tenants t ON t.id = o.tenant_id
    WHERE o.created_at >= v_from AND o.created_at < v_to
      AND o.deleted_at IS NULL AND o.status <> 'pending_checkout'
      AND NOT COALESCE(o.is_test, false) AND NOT COALESCE(o.guide_practice, false) AND o.take_kind IS NULL
      AND NOT COALESCE(t.is_demo, false) AND NOT COALESCE(t.is_prospect, false);

    SELECT COALESCE(sum(w.amount_iqd), 0) INTO v_money_in
    FROM public.wallet_topup_requests w
    WHERE w.outcome = 'approved' AND w.decided_at >= v_from AND w.decided_at < v_to;

    SELECT count(*) INTO v_ending
    FROM public.tenants t
    WHERE t.trial_ends_at >= v_to AND t.trial_ends_at < v_to + interval '1 day'
      AND NOT COALESCE(t.is_demo, false) AND NOT COALESCE(t.is_prospect, false) AND t.plan IS DISTINCT FROM 'internal';

    SELECT count(*) INTO v_receipts FROM public.wallet_topup_requests w WHERE w.decided_at IS NULL;

    SELECT string_agg(COALESCE(v_names ->> n.part, n.part), ', ' ORDER BY n.part) INTO v_red
    FROM (SELECT DISTINCT ON (c.part) c.part, c.state FROM public.system_checks c
          WHERE c.checked_at > p_now - interval '30 minutes'
          ORDER BY c.part, c.checked_at DESC) n
    WHERE n.state = 'down';

    v_line := format('Yesterday: %s, %s, %s IQD sales, %s IQD added to wallets. Today: %s, %s. %s',
        v_new_shops || CASE WHEN v_new_shops = 1 THEN ' new shop' ELSE ' new shops' END,
        v_orders || CASE WHEN v_orders = 1 THEN ' order' ELSE ' orders' END,
        to_char(round(v_sales), 'FM999,999,999,990'), to_char(round(v_money_in), 'FM999,999,999,990'),
        v_ending || CASE WHEN v_ending = 1 THEN ' trial ends' ELSE ' trials end' END,
        v_receipts || CASE WHEN v_receipts = 1 THEN ' receipt waiting' ELSE ' receipts waiting' END,
        CASE WHEN v_red IS NULL THEN 'All parts running.' ELSE 'Not working: ' || v_red || '.' END);

    INSERT INTO public.system_alerts (part, kind, sent_at, day, body)
    VALUES ('brief', 'brief', p_now, v_today, v_line);
    PERFORM public.system_status_push('Good morning', v_line, 'morning-brief');
    RETURN v_line;
END;
$function$;

REVOKE ALL ON FUNCTION public.system_morning_brief(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_morning_brief(timestamptz) TO service_role;

-- 06:00 UTC is 9:00 AM in Baghdad (no daylight saving).
SELECT cron.schedule('system-morning-brief', '0 6 * * *', 'SELECT public.system_morning_brief()');
