-- Admin app round 1 (Ali, 24 Dec 2026), ideas "Alerts ring the right person"
-- and "Each person gets their list at 9 AM".
--
--   support_ring_first(case)     who a merchant's message rings first: whoever
--                                took the conversation, else the shop's own
--                                support person, when they are active and have
--                                a device with alerts on. Null: nobody can be
--                                named, so everyone is rung, as before.
--   support_notify_staff         a new message rings that one person; without
--                                one, or once the team was rung for this wait,
--                                every support phone (the old behaviour).
--   support_ring_team            every minute: a message that rang one person
--                                and still waits after 2 minutes of support
--                                hours rings everyone else, once per wait. The
--                                5-minute alert to super admins
--                                (support_alert_late) is unchanged.
--   staff_calls_ring             every minute: a promised call rings its
--                                shop's support person 10 minutes before, a
--                                new shop's welcome call when it is due. Once
--                                per due time, so a moved call rings again.
--                                Nothing at night, nothing for calls that
--                                were due long ago: the 9 AM list has those.
--   staff_day_list               9 AM Baghdad: one alert per person with what
--                                waits for them today (My work's own counts).
--                                Nobody with an empty list is rung. Receipts
--                                nobody took are dealt out one by one among
--                                support staff with a phone, the first to a
--                                different person each day; it only names whose
--                                turn it is, anyone may still take them.
-- The pushes are nudges: a push that cannot be queued never fails a save.
-- Edge function send-staff-push must know kinds 'call' and 'day' first.
-- Rollback: SELECT cron.unschedule(j) FROM unnest(ARRAY['support-ring-team', 'staff-calls-ring', 'staff-day-list']) j;
--           DROP FUNCTION public.staff_day_list(timestamptz), public.staff_calls_ring(timestamptz),
--             public.support_ring_team(timestamptz);
--           restore support_notify_staff from 20261116092201, then
--           DROP FUNCTION public.support_ring_first(uuid); the added columns may stay.

ALTER TABLE public.support_cases
    ADD COLUMN rang_one_at timestamptz,
    ADD COLUMN rang_one_admin uuid,
    ADD COLUMN rang_team_at timestamptz;
COMMENT ON COLUMN public.support_cases.rang_one_at IS
    'When a message of this wait rang one staff member alone (rang_one_admin). support_ring_team rings the rest after 2 minutes.';
COMMENT ON COLUMN public.support_cases.rang_team_at IS
    'When everyone else was last rung because the first person had not answered.';

ALTER TABLE public.support_tasks ADD COLUMN rang_for timestamptz;
COMMENT ON COLUMN public.support_tasks.rang_for IS
    'The due time a staff phone was rung for. A call moved to another time rings again.';

-- ── Who a message rings first ──
CREATE FUNCTION public.support_ring_first(_case uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT a.user_id
      FROM public.support_cases c
      LEFT JOIN public.support_shop_owners o ON o.tenant_id = c.tenant_id
      JOIN public.admin_users a ON a.user_id IN (c.owner_admin_id, o.admin_id)
     WHERE c.id = _case
       AND a.is_active
       AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = a.user_id)
     ORDER BY (a.user_id IS NOT DISTINCT FROM c.owner_admin_id) DESC
     LIMIT 1
$function$;
REVOKE ALL ON FUNCTION public.support_ring_first(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_ring_first(uuid) TO service_role;

-- ── A merchant wrote ──
CREATE OR REPLACE FUNCTION public.support_notify_staff()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_url        text;
    v_secret     text;
    v_first      uuid;
    v_recipients uuid[];
    v_shop       text;
BEGIN
    -- net.http_post only queues the request. Whatever fails here, the
    -- merchant's message must still be saved: the inbox is the durable
    -- channel and the push is only a nudge.
    BEGIN
        SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
        FROM public.chat_push_config c WHERE c.id = 1;
        IF v_url IS NULL OR v_secret IS NULL THEN RETURN NEW; END IF;

        -- Once the team was rung for this wait, the next messages ring everyone.
        SELECT public.support_ring_first(c.id) INTO v_first
        FROM public.support_cases c
        WHERE c.id = NEW.case_id
          AND (c.waiting_since IS NULL OR c.rang_team_at IS NULL OR c.rang_team_at < c.waiting_since);

        IF v_first IS NOT NULL THEN
            v_recipients := ARRAY[v_first];
        ELSE
            SELECT array_agg(DISTINCT a.user_id) INTO v_recipients
            FROM public.admin_users a
            WHERE a.is_active
              AND a.admin_role IN ('super_admin', 'support_staff')
              AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = a.user_id);
        END IF;
        IF v_recipients IS NULL THEN RETURN NEW; END IF;

        SELECT t.business_name INTO v_shop FROM public.tenants t WHERE t.id = NEW.tenant_id;

        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_build_object(
                'case_id',    NEW.case_id,
                'message_id', NEW.id,
                'shop',       COALESCE(v_shop, ''),
                'sender',     COALESCE(NEW.sender_name, ''),
                'preview',    left(NEW.body, 140),
                'recipients', to_jsonb(v_recipients))
        );

        IF v_first IS NOT NULL THEN
            UPDATE public.support_cases c
               SET rang_one_at = clock_timestamp(), rang_one_admin = v_first
             WHERE c.id = NEW.case_id;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'support_notify_staff: push not queued for message %: %', NEW.id, SQLERRM;
    END;

    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.support_notify_staff() FROM PUBLIC, anon, authenticated;

-- ── Nobody answered in 2 minutes ──
CREATE FUNCTION public.support_ring_team(p_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_url text;
    v_secret text;
    v_all uuid[];
    v_rest uuid[];
    v_sent integer := 0;
    r record;
BEGIN
    IF extract(hour FROM p_now AT TIME ZONE 'Asia/Baghdad') < 9 THEN RETURN 0; END IF;

    SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
      FROM public.chat_push_config c WHERE c.id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN 0; END IF;

    SELECT array_agg(DISTINCT a.user_id) INTO v_all
      FROM public.admin_users a
     WHERE a.is_active
       AND a.admin_role IN ('super_admin', 'support_staff')
       AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = a.user_id);
    IF v_all IS NULL THEN RETURN 0; END IF;

    FOR r IN
        UPDATE public.support_cases sc
           SET rang_team_at = p_now
          FROM public.tenants t
         WHERE t.id = sc.tenant_id
           AND t.is_demo IS NOT TRUE
           AND sc.status = 'waiting_us'
           -- This wait rang one person (a wait is never older than its first ring).
           AND sc.rang_one_at >= sc.waiting_since
           AND (sc.rang_team_at IS NULL OR sc.rang_team_at < sc.waiting_since)
           AND public.support_clock_start(sc.waiting_since) + interval '2 minutes' <= p_now
        RETURNING sc.id, sc.rang_one_admin, sc.opened_by_name, sc.last_message_preview, t.business_name
    LOOP
        v_rest := array_remove(v_all, r.rang_one_admin);
        CONTINUE WHEN cardinality(v_rest) = 0;
        BEGIN
            PERFORM net.http_post(
                url     := v_url,
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || v_secret),
                body    := jsonb_build_object(
                    'case_id',    r.id,
                    'shop',       coalesce(r.business_name, ''),
                    'sender',     coalesce(r.opened_by_name, ''),
                    'preview',    left(coalesce(r.last_message_preview, ''), 140),
                    'recipients', to_jsonb(v_rest)));
            v_sent := v_sent + 1;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'support_ring_team: push not queued for case %: %', r.id, SQLERRM;
        END;
    END LOOP;
    RETURN v_sent;
END;
$function$;
REVOKE ALL ON FUNCTION public.support_ring_team(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_ring_team(timestamptz) TO service_role;

-- ── Calls due ──
CREATE FUNCTION public.staff_calls_ring(p_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_url text;
    v_secret text;
    v_all uuid[];
    v_to uuid[];
    v_sent integer := 0;
    r record;
BEGIN
    IF extract(hour FROM p_now AT TIME ZONE 'Asia/Baghdad') < 9 THEN RETURN 0; END IF;

    SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
      FROM public.chat_push_config c WHERE c.id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN 0; END IF;

    SELECT array_agg(DISTINCT a.user_id) INTO v_all
      FROM public.admin_users a
     WHERE a.is_active
       AND a.admin_role IN ('super_admin', 'support_staff')
       AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = a.user_id);
    IF v_all IS NULL THEN RETURN 0; END IF;

    FOR r IN
        UPDATE public.support_tasks s
           SET rang_for = s.due_at
          FROM public.tenants t
         WHERE t.id = s.tenant_id
           AND t.is_demo IS NOT TRUE
           AND t.status::text <> 'cancelled'
           AND s.done_at IS NULL
           AND s.rang_for IS DISTINCT FROM s.due_at
           AND s.due_at > p_now - interval '30 minutes'
           AND ((s.kind IN ('call_back', 'staff_call_back') AND s.due_at <= p_now + interval '10 minutes')
             OR (s.kind = 'welcome_call' AND s.due_at <= p_now))
        RETURNING s.id, s.kind, s.topic, s.due_at, s.tenant_id, t.business_name,
                  (SELECT o.admin_id FROM public.support_shop_owners o WHERE o.tenant_id = s.tenant_id) AS owner_id
    LOOP
        v_to := CASE WHEN r.owner_id = ANY (v_all) THEN ARRAY[r.owner_id] ELSE v_all END;
        BEGIN
            PERFORM net.http_post(
                url     := v_url,
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || v_secret),
                body    := jsonb_build_object(
                    'kind',       'call',
                    'task_id',    r.id,
                    'tenant_id',  r.tenant_id,
                    'call_kind',  r.kind,
                    'shop',       coalesce(r.business_name, ''),
                    'topic',      left(coalesce(r.topic, ''), 140),
                    'due_time',   to_char(r.due_at AT TIME ZONE 'Asia/Baghdad', 'HH24:MI'),
                    'recipients', to_jsonb(v_to)));
            v_sent := v_sent + 1;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'staff_calls_ring: push not queued for task %: %', r.id, SQLERRM;
        END;
    END LOOP;
    RETURN v_sent;
END;
$function$;
REVOKE ALL ON FUNCTION public.staff_calls_ring(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_calls_ring(timestamptz) TO service_role;

-- ── The day's list at 9 AM ──
CREATE FUNCTION public.staff_day_list(p_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_url text;
    v_secret text;
    v_turns uuid[];
    v_free integer;
    v_day integer := ((p_now AT TIME ZONE 'Asia/Baghdad')::date - date '2026-01-01');
    v_work jsonb;
    v_tasks integer;
    v_receipts integer;
    v_turn integer;
    v_sent integer := 0;
    r record;
BEGIN
    SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
      FROM public.chat_push_config c WHERE c.id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN 0; END IF;

    -- Whose turn it is for the receipts nobody took: support staff with a
    -- phone; super admins only when no support staff has one.
    SELECT array_agg(p.user_id ORDER BY p.created_at, p.user_id) INTO v_turns
      FROM (SELECT a.user_id, a.created_at, rank() OVER (ORDER BY (a.admin_role = 'support_staff') DESC) AS pick
              FROM public.admin_users a
             WHERE a.is_active AND a.admin_role IN ('support_staff', 'super_admin')
               AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = a.user_id)) p
     WHERE p.pick = 1;

    SELECT count(*)::integer INTO v_free
      FROM public.wallet_topup_requests q
      LEFT JOIN public.wallet_topup_checks k ON k.request_id = q.id
      LEFT JOIN public.admin_users h ON h.user_id = k.claimed_by AND h.is_active
     WHERE q.decided_at IS NULL AND h.user_id IS NULL;

    FOR r IN
        SELECT a.user_id,
               coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), '') AS name
          FROM public.admin_users a
         WHERE a.is_active AND a.admin_role IN ('support_staff', 'super_admin')
           AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = a.user_id)
         ORDER BY a.created_at, a.user_id
    LOOP
        BEGIN
            v_work := public.admin_my_work(r.user_id, p_now);
            v_tasks := jsonb_array_length(public.admin_staff_tasks(r.user_id, p_now) -> 'open');
            -- Receipt n of the free ones goes to person (day + n) in turn.
            v_turn := array_position(v_turns, r.user_id) - 1;
            SELECT count(*)::integer INTO v_receipts
              FROM generate_series(0, v_free - 1) AS n
             WHERE (v_day + n) % cardinality(v_turns) = v_turn;
            v_receipts := coalesce(v_receipts, 0) + (v_work -> 'receipts' ->> 'mine')::integer;

            CONTINUE WHEN v_tasks + v_receipts
                + (v_work -> 'calls' ->> 'count')::integer
                + (v_work -> 'chats' ->> 'count')::integer
                + (v_work -> 'shops' ->> 'count')::integer = 0;

            PERFORM net.http_post(
                url     := v_url,
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || v_secret),
                body    := jsonb_build_object(
                    'kind',       'day',
                    'name',       r.name,
                    'tasks',      v_tasks,
                    'calls',      (v_work -> 'calls' ->> 'count')::integer,
                    'chats',      (v_work -> 'chats' ->> 'count')::integer,
                    'receipts',   v_receipts,
                    'shops',      (v_work -> 'shops' ->> 'count')::integer,
                    'recipients', jsonb_build_array(r.user_id)));
            v_sent := v_sent + 1;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'staff_day_list: not sent to %: %', r.user_id, SQLERRM;
        END;
    END LOOP;
    RETURN v_sent;
END;
$function$;
REVOKE ALL ON FUNCTION public.staff_day_list(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_day_list(timestamptz) TO service_role;

SELECT cron.schedule('support-ring-team', '* * * * *', 'SELECT public.support_ring_team()');
SELECT cron.schedule('staff-calls-ring', '* * * * *', 'SELECT public.staff_calls_ring()');
SELECT cron.schedule('staff-day-list', '0 6 * * *', 'SELECT public.staff_day_list()');
