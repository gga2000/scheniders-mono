-- Audit of the admin app's rounds 1 and 2 (Ali, 25 Dec 2026: "audit everything
-- you have done so far, make sure it's impeccable"). What it found in the
-- database, each fixed at its cause:
--
--   staff_task_repeats_land      a repeating job ticked off after midnight lost
--       that day's turn: the job ran once, at 00:05, and the late task was
--       still open. It now runs every 10 minutes and gives the job's latest
--       turn, unless a task of it is open or was finished after that turn's
--       time (a late one finished then counts for it, as in other task apps).
--   staff_task_ring              one phone alert per task given by somebody
--       else, now also for a repeating job whose first task lands today.
--   staff_calls_ring             a call due at night (a "no answer" at 11 PM
--       comes back at 2 AM) was past its half hour by 9 AM and never rang.
--       It rings at 9, and says 09:00.
--   admin_my_work, staff_day_list, topup_alert_waiting
--       count the receipts that were added by themselves and wait for a
--       second look: nobody was told about them. One added at night rings at 9.
--   admin_my_work                a task ticked and put back counted twice as
--       work done today; it now counts for nothing.
--   admin_money_check            money that was taken back is not "credited on
--       a refused transfer".
--   admin_shop_window_log_call, support_call_answer
--       a call logged from the shop window closed the "turned renewal off" call
--       whatever the answer was. Answered closes it, no answer brings it back
--       in 3 hours, later moves it to that time.
--   admin_shop_window_edit_call  changing the answer of a call logged on a task
--       (a welcome call, one the shop asked for, a promise) left the task as it
--       was, or deleted the promise. The task now follows the new answer.
--   admin_shop_window_facts      call_back is a promise only; renewal_call is
--       the call about a renewal turned off, with its reason.
--   admin_setup_call_step        finishing a set-up call also closes the call
--       the shop itself asked for on the set-up steps.
--   admin_setup_facts            delivery_in_draft: the owner set delivery
--       prices in the store editor and did not publish, so the store has none
--       and the desk's own prices cannot be saved over them. delivery_from_iqd
--       and delivery_to_iqd: the prices the store has, to read back.
--   admin_setup_facts            a cart somebody left at the checkout ticked
--       "make a test order". Only an order that reached the shop does now.
--   admin_trial_tracks           the list beside the set-up desk ticked "first
--       order" for one typed by hand, and knew nothing of the store link.
--       store_order and link_sent follow the desk's own rules, and the logo is
--       read where the store shows it from.
--   system_status_board          each red stretch carries what its first check
--       found, so the Arabic status page says it in Arabic.
--
-- No row changes. Service role only, as before. Rollback: run the bodies this
-- file replaces again (20261224145005, 20261224172600, 172700, 172800, 173500,
-- 20261224162213, 20261224164546, 20261216010000, 20261216030500, 20261216040000,
-- 20261216041000 and 20261129230113), drop the two new functions and the index,
-- and schedule 'staff-task-repeats' at '5 21 * * *'.

CREATE INDEX IF NOT EXISTS shop_setup_calls_admin ON public.shop_setup_calls (admin_id);

CREATE OR REPLACE FUNCTION public.staff_task_repeats_land(_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_today date := (_now AT TIME ZONE 'Asia/Baghdad')::date;
    v_count integer;
BEGIN
    INSERT INTO public.staff_tasks (assigned_to, assigned_by, title, note, due_at, created_at, repeat_id, repeat_day)
    SELECT r.assigned_to, r.assigned_by, r.title, r.note, turn.at, _now, r.id, turn.day
      FROM public.staff_task_repeats r
      JOIN public.admin_users a ON a.user_id = r.assigned_to AND a.is_active
     -- The job's latest turn up to today: 31 days back reach every kind's last one.
     CROSS JOIN LATERAL (
            SELECT v_today - n AS day, (v_today - n + r.at_time) AT TIME ZONE 'Asia/Baghdad' AS at
              FROM generate_series(0, 31) AS n
             WHERE public.staff_task_repeat_day(r.every, r.weekday, r.monthday, v_today - n)
             ORDER BY n
             LIMIT 1) AS turn
     WHERE r.ended_at IS NULL
       -- Added after its time that day: it starts on its next day.
       AND r.created_at < turn.at
       -- A task of the job still open, or closed after this turn's time, stands for it.
       AND NOT EXISTS (SELECT 1 FROM public.staff_tasks t
                        WHERE t.repeat_id = r.id
                          AND coalesce(t.done_at, t.cancelled_at, 'infinity') >= turn.at)
    ON CONFLICT (repeat_id, repeat_day) WHERE repeat_id IS NOT NULL DO NOTHING;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$function$;

SELECT cron.unschedule('staff-task-repeats');
SELECT cron.schedule('staff-task-repeats', '*/10 * * * *', 'SELECT public.staff_task_repeats_land()');

-- One phone alert about a task, to the person it was given to: only when
-- somebody else gave it and the person has a device. A push is a nudge: when it
-- cannot be queued, the task stands.
CREATE FUNCTION public.staff_task_ring(_task uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_task public.staff_tasks;
    v_from text;
    v_url text;
    v_secret text;
BEGIN
    SELECT * INTO v_task FROM public.staff_tasks t WHERE t.id = _task;
    IF NOT FOUND OR v_task.assigned_to = v_task.assigned_by
       OR NOT EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = v_task.assigned_to) THEN
        RETURN;
    END IF;
    SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
      FROM public.chat_push_config c WHERE c.id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN; END IF;
    SELECT coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Ali')
      INTO v_from FROM public.admin_users a WHERE a.user_id = v_task.assigned_by;
    BEGIN
        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_build_object(
                'kind', 'task',
                'task_id', v_task.id,
                'title', left(v_task.title, 200),
                'from', v_from,
                'recipients', jsonb_build_array(v_task.assigned_to)));
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'staff_task_ring: push not queued: %', SQLERRM;
    END;
END;
$function$;
REVOKE ALL ON FUNCTION public.staff_task_ring(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_staff_task_add(
    _by uuid,
    _to uuid,
    _title text,
    _note text,
    _tenant uuid,
    _due timestamptz
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_now timestamptz := clock_timestamp();
    v_task public.staff_tasks;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_staff_task_add is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_by, ARRAY['super_admin']);

    IF nullif(btrim(coalesce(_title, '')), '') IS NULL THEN
        RAISE EXCEPTION 'task_needs_words' USING ERRCODE = 'P0001';
    END IF;
    IF char_length(btrim(_title)) > 200 THEN
        RAISE EXCEPTION 'task_too_long' USING ERRCODE = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = _to AND a.is_active) THEN
        RAISE EXCEPTION 'task_person_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF _tenant IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _tenant) THEN
        RAISE EXCEPTION 'task_shop_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF _due IS NOT NULL AND (_due < v_now - interval '1 day' OR _due > v_now + interval '90 days') THEN
        RAISE EXCEPTION 'task_time_out_of_range' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.staff_tasks (assigned_to, assigned_by, title, note, tenant_id, due_at, created_at)
    VALUES (_to, _by, btrim(_title), nullif(left(btrim(coalesce(_note, '')), 1000), ''), _tenant, _due, v_now)
    RETURNING * INTO v_task;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_by, v_email, _tenant, 'staff_task_given',
            jsonb_build_object('task_id', v_task.id, 'to', _to, 'title', v_task.title, 'due_at', _due));

    PERFORM public.staff_task_ring(v_task.id);
    RETURN to_jsonb(v_task);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_staff_repeat_add(
    _by uuid,
    _to uuid,
    _title text,
    _note text,
    _every text,
    _weekday integer,
    _monthday integer,
    _at time
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_row public.staff_task_repeats;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_staff_repeat_add is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_by, ARRAY['super_admin']);

    IF nullif(btrim(coalesce(_title, '')), '') IS NULL THEN
        RAISE EXCEPTION 'task_needs_words' USING ERRCODE = 'P0001';
    END IF;
    IF char_length(btrim(_title)) > 200 THEN
        RAISE EXCEPTION 'task_too_long' USING ERRCODE = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = _to AND a.is_active) THEN
        RAISE EXCEPTION 'task_person_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF _at IS NULL
       OR coalesce(_every, '') NOT IN ('day', 'week', 'month')
       OR (_every = 'week' AND (_weekday IS NULL OR _weekday NOT BETWEEN 0 AND 6))
       OR (_every = 'month' AND (_monthday IS NULL OR _monthday NOT BETWEEN 1 AND 31)) THEN
        RAISE EXCEPTION 'repeat_day_missing' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.staff_task_repeats (assigned_to, assigned_by, title, note, every, weekday, monthday, at_time, created_at)
    VALUES (_to, _by, btrim(_title), nullif(left(btrim(coalesce(_note, '')), 1000), ''), _every,
            CASE WHEN _every = 'week' THEN _weekday END, CASE WHEN _every = 'month' THEN _monthday END, _at, clock_timestamp())
    RETURNING * INTO v_row;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
    VALUES (_by, v_email, 'staff_repeat_added',
            jsonb_build_object('repeat_id', v_row.id, 'to', _to, 'title', v_row.title, 'every', _every));

    -- Today's, when it falls on today and its time is still ahead.
    PERFORM public.staff_task_repeats_land(clock_timestamp());
    PERFORM public.staff_task_ring(t.id) FROM public.staff_tasks t WHERE t.repeat_id = v_row.id;
    RETURN to_jsonb(v_row);
END;
$function$;

CREATE OR REPLACE FUNCTION public.staff_calls_ring(p_now timestamptz DEFAULT now())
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
           -- One due at night waits for 9 AM, as every alert does.
           AND public.support_clock_start(s.due_at) > p_now - interval '30 minutes'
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
                    'due_time',   to_char(public.support_clock_start(r.due_at) AT TIME ZONE 'Asia/Baghdad', 'HH24:MI'),
                    'recipients', to_jsonb(v_to)));
            v_sent := v_sent + 1;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'staff_calls_ring: push not queued for task %: %', r.id, SQLERRM;
        END;
    END LOOP;
    RETURN v_sent;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_my_work(_admin uuid, _now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH day AS (
        SELECT (date_trunc('day', _now AT TIME ZONE 'Asia/Baghdad')) AT TIME ZONE 'Asia/Baghdad' AS start,
               (date_trunc('day', _now AT TIME ZONE 'Asia/Baghdad') + interval '1 day') AT TIME ZONE 'Asia/Baghdad' AS ends
    ),
    staff AS (
        SELECT a.user_id, coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Staff') AS name, a.admin_role
          FROM public.admin_users a
         WHERE a.is_active
    ),
    shops AS (
        SELECT t.id, t.business_name, t.display_id, t.trial_ends_at,
               public.tenant_effective_status(t.status, t.restrictions)::text AS shop_status,
               -- A shop whose support person was removed has nobody.
               st.user_id AS owner_id
          FROM public.tenants t
          LEFT JOIN public.support_shop_owners o ON o.tenant_id = t.id
          LEFT JOIN staff st ON st.user_id = o.admin_id
         WHERE t.is_demo IS NOT TRUE
           AND t.status::text <> 'cancelled'
    ),
    -- Every open task due by the end of today, whoever's shop it is.
    calls_all AS (
        SELECT s.id, s.kind, s.topic, s.due_at, s.attempts, s.phone, s.requested_by_name,
               sh.id AS tenant_id, sh.business_name, sh.display_id, sh.trial_ends_at, sh.shop_status, sh.owner_id,
               (SELECT jsonb_build_object('outcome', c.outcome, 'admin_name', c.admin_name, 'created_at', c.created_at)
                  FROM public.support_calls c
                 WHERE c.tenant_id = sh.id
                 ORDER BY c.created_at DESC LIMIT 1) AS last_call
          FROM public.support_tasks s
          JOIN shops sh ON sh.id = s.tenant_id
         WHERE s.done_at IS NULL
           AND s.due_at < (SELECT ends FROM day)
    ),
    chats_all AS (
        SELECT c.id, c.tenant_id, sh.business_name, sh.display_id, c.waiting_since, c.last_message_preview,
               -- A chat taken by someone whose access was removed is free again.
               st.user_id AS owner_admin_id, st.name AS owner_name, sh.owner_id AS shop_owner_id
          FROM public.support_cases c
          JOIN shops sh ON sh.id = c.tenant_id
          LEFT JOIN staff st ON st.user_id = c.owner_admin_id
         WHERE c.status = 'waiting_us'
    ),
    receipts_all AS (
        SELECT r.id, r.tenant_id, t.business_name, t.display_id, r.amount_iqd, r.method, r.created_at,
               -- A receipt held by someone whose access was removed is nobody's.
               st.user_id AS claimed_by, st.name AS claimed_name, k.claimed_at,
               -- Added by itself: the money is in, a second person looks at the photo.
               r.decided_at IS NOT NULL AS second_look
          FROM public.wallet_topup_requests r
          -- Every shop, like Payments to check: a receipt is money waiting, whatever the shop's state.
          JOIN public.tenants t ON t.id = r.tenant_id
          LEFT JOIN public.wallet_topup_checks k ON k.request_id = r.id
          LEFT JOIN public.wallet_topup_reads d ON d.request_id = r.id
          LEFT JOIN staff st ON st.user_id = k.claimed_by
         WHERE r.decided_at IS NULL OR (d.credited_at IS NOT NULL AND d.second_at IS NULL)
    ),
    trouble_all AS (
        SELECT e AS item, (e ->> 'tenant_id')::uuid AS tenant_id
          FROM jsonb_array_elements(public.support_shops_needing_us(_now)) e
    ),
    logs_today AS (
        SELECT l.admin_user_id, l.action, l.tenant_id, l.details, l.created_at
          FROM public.admin_activity_logs l
         WHERE l.created_at >= (SELECT start FROM day)
           AND l.created_at <= _now
           -- A task put back on the list is not work done, nor is the tick it took back.
           AND l.action <> 'staff_task_reopened'
           AND NOT (l.action = 'staff_task_done' AND EXISTS (
                 SELECT 1 FROM public.admin_activity_logs b
                  WHERE b.action = 'staff_task_reopened'
                    AND b.created_at > l.created_at AND b.created_at <= _now
                    AND b.details ->> 'task_id' = l.details ->> 'task_id'))
    ),
    replies_today AS (
        SELECT m.sender_id, m.case_id, max(m.created_at) AS at
          FROM public.support_messages m
         WHERE m.sender_kind = 'staff'
           AND m.created_at >= (SELECT start FROM day)
           AND m.created_at <= _now
         GROUP BY m.sender_id, m.case_id
    ),
    -- The person's own rows.
    my_calls AS (
        SELECT * FROM calls_all c
         WHERE c.owner_id = _admin
    ),
    my_chats AS (
        SELECT c.*, (c.owner_admin_id IS NULL AND c.shop_owner_id IS NULL) AS free
          FROM chats_all c
         WHERE c.owner_admin_id = _admin
            OR (c.owner_admin_id IS NULL AND (c.shop_owner_id = _admin OR c.shop_owner_id IS NULL))
    ),
    my_trouble AS (
        SELECT t.item FROM trouble_all t
          JOIN shops sh ON sh.id = t.tenant_id
         WHERE sh.owner_id = _admin
    ),
    my_receipts AS (
        SELECT * FROM receipts_all r
         WHERE r.claimed_by = _admin OR r.claimed_by IS NULL
    ),
    my_done AS (
        SELECT l.action, l.tenant_id, t.business_name, t.display_id, l.details, l.created_at
          FROM logs_today l
          LEFT JOIN public.tenants t ON t.id = l.tenant_id
         WHERE l.admin_user_id = _admin
        UNION ALL
        SELECT 'support_reply', c.tenant_id, t.business_name, t.display_id,
               jsonb_build_object('case_id', r.case_id), r.at
          FROM replies_today r
          JOIN public.support_cases c ON c.id = r.case_id
          JOIN public.tenants t ON t.id = c.tenant_id
         WHERE r.sender_id = _admin
    )
    SELECT jsonb_build_object(
        'now', _now,
        'day_start', (SELECT start FROM day),
        'person', (SELECT jsonb_build_object('id', s.user_id, 'name', s.name, 'role', s.admin_role)
                     FROM staff s WHERE s.user_id = _admin),
        'calls', jsonb_build_object(
            'count', (SELECT count(*) FROM my_calls),
            'late', (SELECT count(*) FROM my_calls WHERE due_at < _now),
            'unowned', (SELECT count(*) FROM calls_all WHERE owner_id IS NULL),
            'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'id', c.id, 'kind', c.kind, 'topic', c.topic, 'due_at', c.due_at, 'attempts', c.attempts,
                    'late', c.due_at < _now, 'phone', c.phone, 'requested_by', c.requested_by_name,
                    'tenant_id', c.tenant_id, 'business_name', c.business_name, 'display_id', c.display_id,
                    'trial_ends_at', c.trial_ends_at, 'shop_status', c.shop_status, 'last_call', c.last_call)
                    ORDER BY c.due_at, c.business_name, c.id)
                FROM (SELECT * FROM my_calls ORDER BY due_at, business_name, id LIMIT 8) c), '[]'::jsonb)),
        'chats', jsonb_build_object(
            'count', (SELECT count(*) FROM my_chats),
            'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'id', c.id, 'tenant_id', c.tenant_id, 'business_name', c.business_name, 'display_id', c.display_id,
                    'waiting_since', c.waiting_since, 'preview', c.last_message_preview,
                    'owner_name', c.owner_name, 'free', c.free)
                    ORDER BY c.waiting_since, c.id)
                FROM (SELECT * FROM my_chats ORDER BY waiting_since, id LIMIT 8) c), '[]'::jsonb)),
        'shops', jsonb_build_object(
            'count', (SELECT count(*) FROM my_trouble),
            'items', coalesce((SELECT jsonb_agg(t.item ORDER BY jsonb_array_length(t.item -> 'problems') DESC, t.item ->> 'business_name')
                FROM (SELECT item FROM my_trouble
                       ORDER BY jsonb_array_length(item -> 'problems') DESC, item ->> 'business_name' LIMIT 8) t), '[]'::jsonb)),
        'receipts', jsonb_build_object(
            'count', (SELECT count(*) FROM my_receipts),
            'mine', (SELECT count(*) FROM my_receipts WHERE claimed_by = _admin),
            'again', (SELECT count(*) FROM my_receipts WHERE second_look),
            'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'id', r.id, 'tenant_id', r.tenant_id, 'business_name', r.business_name, 'display_id', r.display_id,
                    'amount_iqd', r.amount_iqd, 'method', r.method, 'created_at', r.created_at,
                    'mine', r.claimed_by IS NOT NULL, 'second_look', r.second_look)
                    ORDER BY r.second_look, r.created_at, r.id)
                -- A shop that waits for its money comes before one that has it.
                FROM (SELECT * FROM my_receipts ORDER BY second_look, created_at, id LIMIT 8) r), '[]'::jsonb)),
        'done', jsonb_build_object(
            'count', (SELECT count(*) FROM my_done),
            'items', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'action', d.action, 'tenant_id', d.tenant_id, 'business_name', d.business_name,
                    'display_id', d.display_id, 'details', d.details, 'at', d.created_at)
                    ORDER BY d.created_at DESC)
                FROM (SELECT * FROM my_done ORDER BY created_at DESC LIMIT 12) d), '[]'::jsonb)),
        'team', coalesce((SELECT jsonb_agg(jsonb_build_object(
                'id', s.user_id, 'name', s.name, 'role', s.admin_role,
                'calls', (SELECT count(*) FROM calls_all c WHERE c.owner_id = s.user_id),
                'chats', (SELECT count(*) FROM chats_all c WHERE c.owner_admin_id = s.user_id
                             OR (c.owner_admin_id IS NULL AND c.shop_owner_id = s.user_id)),
                'shops', (SELECT count(*) FROM trouble_all t JOIN shops sh ON sh.id = t.tenant_id WHERE sh.owner_id = s.user_id),
                'receipts', (SELECT count(*) FROM receipts_all r WHERE r.claimed_by = s.user_id),
                'done', (SELECT count(*) FROM logs_today l WHERE l.admin_user_id = s.user_id)
                      + (SELECT count(*) FROM replies_today r WHERE r.sender_id = s.user_id))
                ORDER BY s.name, s.user_id)
            FROM staff s), '[]'::jsonb)
    )
$function$;

CREATE OR REPLACE FUNCTION public.staff_day_list(p_now timestamptz DEFAULT now())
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
      LEFT JOIN public.wallet_topup_reads d ON d.request_id = q.id
      LEFT JOIN public.wallet_topup_checks k ON k.request_id = q.id
      LEFT JOIN public.admin_users h ON h.user_id = k.claimed_by AND h.is_active
     WHERE h.user_id IS NULL
       -- Waiting for an answer, or added by itself and waiting for a second look.
       AND (q.decided_at IS NULL OR (d.credited_at IS NOT NULL AND d.second_at IS NULL));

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

-- A receipt no phone heard about yet: it waits for an answer, or it was added
-- by itself at night and waits for a second look.
CREATE OR REPLACE FUNCTION public.topup_alert_waiting(p_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_url        text;
    v_secret     text;
    v_recipients uuid[];
    v_count      integer;
    v_oldest     record;
BEGIN
    IF extract(hour FROM p_now AT TIME ZONE 'Asia/Baghdad') < 9 THEN
        RETURN 0;
    END IF;

    SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
      FROM public.chat_push_config c WHERE c.id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN 0; END IF;

    v_recipients := public.topup_alert_recipients();
    IF v_recipients IS NULL THEN RETURN 0; END IF;

    SELECT count(*)::integer INTO v_count
      FROM public.wallet_topup_requests r
      JOIN public.tenants t ON t.id = r.tenant_id AND t.is_demo IS NOT TRUE
      LEFT JOIN public.wallet_topup_checks c ON c.request_id = r.id
      LEFT JOIN public.wallet_topup_reads d ON d.request_id = r.id
     WHERE (r.decided_at IS NULL OR (d.credited_at IS NOT NULL AND d.second_at IS NULL))
       AND c.alerted_at IS NULL;
    IF v_count = 0 THEN RETURN 0; END IF;

    SELECT r.id, r.amount_iqd, r.method, t.business_name INTO v_oldest
      FROM public.wallet_topup_requests r
      JOIN public.tenants t ON t.id = r.tenant_id AND t.is_demo IS NOT TRUE
      LEFT JOIN public.wallet_topup_checks c ON c.request_id = r.id
      LEFT JOIN public.wallet_topup_reads d ON d.request_id = r.id
     WHERE (r.decided_at IS NULL OR (d.credited_at IS NOT NULL AND d.second_at IS NULL))
       AND c.alerted_at IS NULL
     ORDER BY r.created_at
     LIMIT 1;

    BEGIN
        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_build_object(
                'kind',       'receipt',
                'request_id', v_oldest.id,
                'count',      v_count,
                'shop',       coalesce(v_oldest.business_name, ''),
                'amount_iqd', v_oldest.amount_iqd,
                'method',     v_oldest.method,
                'recipients', to_jsonb(v_recipients)));
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'topup_alert_waiting: push not queued: %', SQLERRM;
        RETURN 0;
    END;

    INSERT INTO public.wallet_topup_checks (request_id, alerted_at)
    SELECT r.id, p_now
      FROM public.wallet_topup_requests r
      JOIN public.tenants t ON t.id = r.tenant_id AND t.is_demo IS NOT TRUE
      LEFT JOIN public.wallet_topup_checks c ON c.request_id = r.id
      LEFT JOIN public.wallet_topup_reads d ON d.request_id = r.id
     WHERE (r.decided_at IS NULL OR (d.credited_at IS NOT NULL AND d.second_at IS NULL))
       AND c.alerted_at IS NULL
    ON CONFLICT (request_id) DO UPDATE SET alerted_at = EXCLUDED.alerted_at;

    RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_money_check(_since timestamptz DEFAULT NULL::timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
SET statement_timeout = '60s'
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
               public.plan_order_fee(t.id, t.plan) AS order_price, pl.trial_whatsapp_cap AS trial_cap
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
                -- The free return of charge_delivered_order.
                AND NOT (coalesce((r.orow).is_return, false) AND (r.orow).original_order_id IS NOT NULL
                         AND coalesce((r.orow).price, 0) <= 0)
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
                   -- Kept on purpose while Prime says the parcel was delivered.
                   WHEN NOT f.delivered AND f.held > 0 AND NOT EXISTS (
                            SELECT 1 FROM public.prime_shipments ps
                             WHERE ps.order_id = f.id
                               AND ps.shipment_status IN ('DELIVERED', 'DELIVERED_CHANGE_PRICE'))
                        THEN 'fee_not_returned'
                   WHEN f.delivered AND NOT f.due AND f.held > 0 THEN 'fee_on_free_order'
                   WHEN f.due AND f.held = 1 AND f.last_fee IS DISTINCT FROM f.order_price
                        AND NOT EXISTS (SELECT 1 FROM public.subscription_plan_changes c
                                         WHERE c.tenant_id = f.tenant_id AND c.changed_at >= f.last_fee_at)
                        AND NOT public.plan_order_fee_was(f.plan, f.last_fee, f.last_fee_at)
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
    -- Every charged month with the days it bought (paid_plan_months' rule).
    paid_months AS (
        SELECT DISTINCT ON (w.id)
               w.id, w.tenant_id, w.created_at, -w.amount_iqd AS paid_iqd,
               pl.plan, m.month_end - interval '30 days' AS month_start, m.month_end
          FROM public.wallet_transactions w
          JOIN shops s ON s.id = w.tenant_id
          JOIN public.paid_plan_months() m ON m.tenant_id = w.tenant_id AND m.paid_at = w.created_at
          LEFT JOIN public.plan_limits pl
                 ON pl.plan::text = substring(w.description FROM '^Monthly subscription - ([a-z]+) plan$')
         WHERE w.type = 'charge'
           AND w.reference_id LIKE 'subscription:%'
           AND w.created_at >= _rules_from
         ORDER BY w.id
    ),
    month_prices AS (
        SELECT p.id, p.tenant_id, p.created_at, p.paid_iqd,
               public.plan_base_price_at(p.plan, p.month_start) AS base_iqd,
               public.subscription_price_at(p.tenant_id, p.plan, p.month_start) AS full_iqd,
               -- The add-ons of that month are still known: the shop's latest
               -- month, and none changed since it was charged.
               NOT EXISTS (SELECT 1 FROM paid_months later
                            WHERE later.tenant_id = p.tenant_id AND later.created_at > p.created_at)
               AND NOT EXISTS (SELECT 1 FROM public.tenant_addons a
                                WHERE a.tenant_id = p.tenant_id AND a.updated_at > p.created_at) AS addons_known,
               p.month_start < lag(p.month_end) OVER (PARTITION BY p.tenant_id ORDER BY p.month_start, p.created_at, p.id)
                               - interval '1 day' AS overlaps
          FROM paid_months p
    ),
    paid_month_issues AS (
        SELECT 'month_twice' AS kind, p.tenant_id, p.id::text AS ref,
               0::numeric AS expected_iqd, p.paid_iqd AS found_iqd, p.created_at AS at
          FROM month_prices p
         WHERE p.overlaps AND p.created_at >= _from
        UNION ALL
        SELECT 'month_wrong_amount', p.tenant_id, p.id::text,
               CASE WHEN p.addons_known THEN p.full_iqd ELSE p.base_iqd END, p.paid_iqd, p.created_at
          FROM month_prices p
         WHERE p.created_at >= _from
           AND CASE WHEN p.addons_known THEN p.paid_iqd <> p.full_iqd ELSE p.paid_iqd < p.base_iqd END
    ),
    wallet_issues AS (
        SELECT 'wallet_sum' AS kind, w.tenant_id, w.id::text AS ref,
               coalesce(l.total, 0) AS expected_iqd, w.balance_iqd AS found_iqd, w.updated_at AS at
          FROM public.wallet w
          JOIN public.tenants t ON t.id = w.tenant_id AND NOT t.is_demo
          LEFT JOIN LATERAL (SELECT sum(x.amount_iqd) AS total FROM public.wallet_transactions x
                              WHERE x.tenant_id = w.tenant_id) l ON true
         WHERE w.balance_iqd IS DISTINCT FROM coalesce(l.total, 0)
        UNION ALL
        -- Charges less refunds, and top-ups less what staff took back.
        SELECT 'wallet_totals', w.tenant_id, w.id::text, x.expected, x.found, w.updated_at
          FROM public.wallet w
          JOIN public.tenants t ON t.id = w.tenant_id AND NOT t.is_demo
         CROSS JOIN LATERAL (
                SELECT coalesce(sum(-r.amount_iqd) FILTER (WHERE r.type IN ('charge', 'refund')), 0) AS charged,
                       coalesce(sum(r.amount_iqd) FILTER (WHERE r.type = 'topup' OR r.reference_id LIKE 'take_back:%'), 0) AS topped_up
                  FROM public.wallet_transactions r
                 WHERE r.tenant_id = w.tenant_id) l
         CROSS JOIN LATERAL (VALUES (l.charged, w.total_charged_iqd), (l.topped_up, w.total_topped_up_iqd)) AS x (expected, found)
         WHERE x.found IS DISTINCT FROM x.expected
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
                                AND w.reference_id = 'topup_request:' || r.id::text
                                -- Taken back on the second look (admin_receipt_second_look).
                                AND NOT EXISTS (SELECT 1 FROM public.wallet_transactions b
                                                 WHERE b.tenant_id = w.tenant_id AND b.reference_id = 'take_back:' || w.id)) x ON true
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
        UNION ALL SELECT * FROM paid_month_issues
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

-- What a call does to the task it was about: answered closes it, no answer
-- brings it back in 3 hours, later moves it to that time (support_task_log's
-- rules, with the time the caller picked). Answers the task, or null when it is
-- not this call's any more: somebody else closed it, or a newer one waits.
CREATE FUNCTION public.support_call_answer(
    p_task_id uuid,
    p_admin_id uuid,
    p_outcome text,
    p_call_back_at timestamptz,
    p_call_at timestamptz,
    p_tries integer
) RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $function$
    UPDATE public.support_tasks s
       SET done_at = CASE WHEN p_outcome = 'done' THEN p_call_at END,
           done_by = CASE WHEN p_outcome = 'done' THEN p_admin_id END,
           due_at = CASE p_outcome WHEN 'no_answer' THEN p_call_at + interval '3 hours'
                                   WHEN 'later' THEN p_call_back_at
                                   ELSE s.due_at END,
           attempts = s.attempts + p_tries
     WHERE s.id = p_task_id
       AND (s.done_at IS NULL OR s.done_by = p_admin_id)
       -- One open task of a kind per shop; the call about a renewal is its own kind.
       AND NOT EXISTS (SELECT 1 FROM public.support_tasks o
                        WHERE o.tenant_id = s.tenant_id AND o.id <> s.id AND o.kind = s.kind AND o.done_at IS NULL
                          AND (coalesce(o.topic, '') LIKE 'renewal\_%') = (coalesce(s.topic, '') LIKE 'renewal\_%'))
    RETURNING s.id;
$function$;
REVOKE ALL ON FUNCTION public.support_call_answer(uuid, uuid, text, timestamptz, timestamptz, integer)
    FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_shop_window_log_call(
    p_tenant_id uuid,
    p_admin_id uuid,
    p_admin_name text,
    p_outcome text,
    p_note text,
    p_call_back_at timestamptz,
    p_request_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_repeat jsonb;
    v_email text;
    v_now timestamptz := clock_timestamp();
    v_renewal uuid;
    v_task uuid;
    v_call public.support_calls;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shop_window_log_call is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(p_admin_id, ARRAY['super_admin', 'support_staff']);

    v_repeat := public.support_request_begin(p_request_id, 'window_call', p_admin_id, p_tenant_id);
    IF v_repeat IS NOT NULL THEN
        RETURN v_repeat;
    END IF;

    IF p_outcome IS NULL OR p_outcome NOT IN ('done', 'no_answer', 'later') THEN
        RAISE EXCEPTION 'support_bad_outcome' USING ERRCODE = 'P0001';
    END IF;
    IF nullif(btrim(coalesce(p_admin_name, '')), '') IS NULL THEN
        RAISE EXCEPTION 'support_empty_name' USING ERRCODE = 'P0001';
    END IF;
    IF p_outcome = 'later' AND p_call_back_at IS NULL THEN
        RAISE EXCEPTION 'call_back_needs_time' USING ERRCODE = 'P0001';
    END IF;
    IF p_outcome <> 'later' AND p_call_back_at IS NOT NULL THEN
        RAISE EXCEPTION 'call_back_only_later' USING ERRCODE = 'P0001';
    END IF;
    IF p_call_back_at IS NOT NULL AND (p_call_back_at < v_now OR p_call_back_at > v_now + interval '60 days') THEN
        RAISE EXCEPTION 'call_back_time_out_of_range' USING ERRCODE = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant_id) THEN
        RAISE EXCEPTION 'support_shop_not_found' USING ERRCODE = 'P0001';
    END IF;

    -- A call on the shop keeps the promise that waited.
    UPDATE public.support_tasks s
       SET done_at = v_now, done_by = p_admin_id, attempts = s.attempts + 1
     WHERE s.tenant_id = p_tenant_id AND s.kind = 'staff_call_back' AND s.topic IS NULL AND s.done_at IS NULL;
    -- The call about a renewal the shop turned off is not a promise: it stays
    -- until somebody talked to the shop.
    SELECT s.id INTO v_renewal FROM public.support_tasks s
     WHERE s.tenant_id = p_tenant_id AND s.kind = 'staff_call_back' AND s.topic LIKE 'renewal\_%' AND s.done_at IS NULL;
    v_renewal := public.support_call_answer(v_renewal, p_admin_id, p_outcome, p_call_back_at, v_now, 1);

    IF p_outcome = 'later' THEN
        -- Moved to that time, it is the promise.
        v_task := v_renewal;
        IF v_task IS NULL THEN
            INSERT INTO public.support_tasks (tenant_id, kind, due_at, created_at)
            VALUES (p_tenant_id, 'staff_call_back', p_call_back_at, v_now)
            RETURNING id INTO v_task;
        END IF;
        -- "My calls due" counts a shop's support person; the caller is it when nobody is.
        INSERT INTO public.support_shop_owners (tenant_id, admin_id, assigned_at, assigned_by)
        VALUES (p_tenant_id, p_admin_id, v_now, p_admin_id)
        ON CONFLICT (tenant_id) DO NOTHING;
    END IF;

    INSERT INTO public.support_calls (tenant_id, task_id, admin_id, admin_name, outcome, note, created_at)
    VALUES (p_tenant_id, v_task, p_admin_id, left(btrim(p_admin_name), 120), p_outcome,
            left(btrim(coalesce(p_note, '')), 500), v_now)
    RETURNING * INTO v_call;

    -- task_id stays null in the log: the timeline words it "Called the shop".
    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, v_email, p_tenant_id, 'support_task_logged',
            jsonb_build_object('task_id', NULL, 'call_id', v_call.id, 'outcome', v_call.outcome,
                               'note', nullif(v_call.note, ''), 'call_back_at', p_call_back_at));

    RETURN public.support_request_finish(p_request_id, jsonb_build_object(
        'call_id', v_call.id,
        'tenant_id', v_call.tenant_id,
        'outcome', v_call.outcome,
        'created_at', v_call.created_at,
        'call_back_at', p_call_back_at
    ));
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_shop_window_edit_call(
    p_call_id uuid,
    p_admin_id uuid,
    p_outcome text,
    p_note text,
    p_call_back_at timestamptz
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_now timestamptz := clock_timestamp();
    v_call public.support_calls;
    v_task public.support_tasks;
    v_renewal uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shop_window_edit_call is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(p_admin_id, ARRAY['super_admin', 'support_staff']);

    SELECT * INTO v_call FROM public.support_calls c WHERE c.id = p_call_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'call_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF v_call.admin_id IS DISTINCT FROM p_admin_id THEN
        RAISE EXCEPTION 'call_not_yours' USING ERRCODE = 'P0001';
    END IF;
    IF v_call.created_at < v_now - interval '10 minutes' THEN
        RAISE EXCEPTION 'call_edit_too_late' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.support_calls c
                WHERE c.tenant_id = v_call.tenant_id AND c.id <> v_call.id AND c.created_at > v_call.created_at) THEN
        RAISE EXCEPTION 'call_not_latest' USING ERRCODE = 'P0001';
    END IF;
    IF p_outcome IS NULL OR p_outcome NOT IN ('done', 'no_answer', 'later') THEN
        RAISE EXCEPTION 'support_bad_outcome' USING ERRCODE = 'P0001';
    END IF;
    IF p_outcome = 'later' AND p_call_back_at IS NULL THEN
        RAISE EXCEPTION 'call_back_needs_time' USING ERRCODE = 'P0001';
    END IF;
    IF p_outcome <> 'later' AND p_call_back_at IS NOT NULL THEN
        RAISE EXCEPTION 'call_back_only_later' USING ERRCODE = 'P0001';
    END IF;
    IF p_call_back_at IS NOT NULL AND (p_call_back_at < v_now OR p_call_back_at > v_now + interval '60 days') THEN
        RAISE EXCEPTION 'call_back_time_out_of_range' USING ERRCODE = 'P0001';
    END IF;

    IF v_call.task_id IS NOT NULL THEN
        SELECT * INTO v_task FROM public.support_tasks s WHERE s.id = v_call.task_id FOR UPDATE;
    END IF;

    IF v_task.created_at < v_call.created_at THEN
        -- Logged on a task that waited: the task follows the new answer.
        PERFORM public.support_call_answer(v_task.id, p_admin_id, p_outcome, p_call_back_at, v_call.created_at, 0);
    ELSE
        -- Logged on the shop: the call about a renewal it closed or moved ...
        SELECT s.id INTO v_renewal FROM public.support_tasks s
         WHERE s.tenant_id = v_call.tenant_id AND s.kind = 'staff_call_back' AND s.topic LIKE 'renewal\_%'
           AND s.created_at < v_call.created_at
           AND (s.done_at IS NULL OR (s.done_by = p_admin_id AND s.done_at = v_call.created_at));
        v_renewal := public.support_call_answer(v_renewal, p_admin_id, p_outcome, p_call_back_at, v_call.created_at, 0);
        -- ... and the promise it made, if it made one.
        IF p_outcome = 'later' AND v_renewal IS NULL THEN
            IF v_task.id IS NOT NULL THEN
                UPDATE public.support_tasks s SET due_at = p_call_back_at, done_at = NULL, done_by = NULL
                 WHERE s.id = v_task.id;
            ELSE
                INSERT INTO public.support_tasks (tenant_id, kind, due_at, created_at)
                VALUES (v_call.tenant_id, 'staff_call_back', p_call_back_at, v_now)
                RETURNING * INTO v_task;
            END IF;
        ELSIF v_task.id IS NOT NULL THEN
            -- No promise any more: the task goes, and the call forgets it.
            DELETE FROM public.support_tasks s WHERE s.id = v_task.id;
            v_task := NULL;
        END IF;
    END IF;
    IF p_outcome = 'later' THEN
        INSERT INTO public.support_shop_owners (tenant_id, admin_id, assigned_at, assigned_by)
        VALUES (v_call.tenant_id, p_admin_id, v_now, p_admin_id)
        ON CONFLICT (tenant_id) DO NOTHING;
    END IF;

    UPDATE public.support_calls c
       SET outcome = p_outcome,
           note = left(btrim(coalesce(p_note, '')), 500),
           task_id = coalesce(v_task.id, CASE WHEN p_outcome = 'later' THEN v_renewal END)
     WHERE c.id = v_call.id
    RETURNING * INTO v_call;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, v_email, v_call.tenant_id, 'support_call_edited',
            jsonb_build_object('call_id', v_call.id, 'outcome', v_call.outcome,
                               'note', nullif(v_call.note, ''), 'call_back_at', p_call_back_at));

    RETURN jsonb_build_object(
        'call_id', v_call.id,
        'tenant_id', v_call.tenant_id,
        'outcome', v_call.outcome,
        'created_at', v_call.created_at,
        'call_back_at', p_call_back_at
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_shop_window_facts(_tenant_id uuid, _now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_today date := (_now AT TIME ZONE 'Asia/Baghdad')::date;
    v_from timestamptz;
    v_balance numeric;
    v_first_fee timestamptz;
    v_fees numeric;
    v_fee_days integer;
    v_span integer;
    v_daily numeric;
    v_wallet jsonb;
    v_owner uuid;
    v_owner_email text;
    v_seen timestamptz;
    v_members uuid[];
    v_days jsonb;
    v_receipt jsonb;
    v_chat jsonb;
    v_call_back jsonb;
    v_renewal_call jsonb;
    v_other jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shop_window_facts is service-role only' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _tenant_id) THEN
        RETURN NULL;
    END IF;

    -- ── Wallet: days left at the shop's own pace ──
    v_from := ((v_today - 13)::timestamp AT TIME ZONE 'Asia/Baghdad');
    SELECT w.balance_iqd INTO v_balance FROM public.wallet w WHERE w.tenant_id = _tenant_id;

    SELECT min(f.created_at) INTO v_first_fee
      FROM public.admin_income_facts f
     WHERE f.tenant_id = _tenant_id AND f.kind IN ('orders', 'whatsapp') AND NOT f.one_time AND f.amount_iqd > 0;

    SELECT coalesce(sum(f.amount_iqd), 0), count(DISTINCT (f.created_at AT TIME ZONE 'Asia/Baghdad')::date)
      INTO v_fees, v_fee_days
      FROM public.admin_income_facts f
     WHERE f.tenant_id = _tenant_id
       AND f.kind IN ('orders', 'whatsapp') AND NOT f.one_time
       AND f.created_at >= v_from
       AND f.created_at <= _now;

    -- The days the average is over: 14, or fewer when the first fee is newer.
    v_span := CASE WHEN v_first_fee IS NULL THEN 0
                   ELSE least(14, v_today - (v_first_fee AT TIME ZONE 'Asia/Baghdad')::date + 1) END;
    v_daily := CASE WHEN v_span > 0 AND v_fees > 0 THEN round(v_fees / v_span) END;

    v_wallet := jsonb_build_object(
        'balance_iqd', coalesce(v_balance, 0),
        'fees_14d_iqd', v_fees,
        'fee_days', v_fee_days,
        'first_fee_at', v_first_fee,
        'daily_iqd', v_daily,
        'state', CASE
                     WHEN v_balance IS NULL THEN 'no_wallet'
                     WHEN v_first_fee IS NULL OR v_span < 3 THEN 'too_early'
                     WHEN v_fees <= 0 THEN 'no_fees'
                     ELSE 'ok'
                 END,
        'days_left', CASE
                         WHEN v_balance IS NULL OR v_first_fee IS NULL OR v_span < 3 OR v_fees <= 0 THEN NULL
                         ELSE greatest(0, floor(v_balance / greatest(v_daily, 1)))::integer
                     END,
        -- Fees per Baghdad day, oldest first: the tile's small bars.
        'by_day', (SELECT jsonb_agg(coalesce(d.fees, 0) ORDER BY g.day)
                     FROM generate_series(v_today - 13, v_today, interval '1 day') AS g(day)
                     LEFT JOIN (SELECT (f.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, sum(f.amount_iqd) AS fees
                                  FROM public.admin_income_facts f
                                 WHERE f.tenant_id = _tenant_id AND f.kind IN ('orders', 'whatsapp') AND NOT f.one_time
                                   AND f.created_at >= v_from AND f.created_at <= _now
                                 GROUP BY 1) d ON d.day = g.day::date)
    );

    -- ── Owner: the person who signed the shop up ──
    -- Members are 'admin' or 'employee'; the first admin to join, as the
    -- shop delete record names it (20261203215451). Staff and support-viewer
    -- logins added to a shop are never its owner.
    SELECT tm.user_id, u.email INTO v_owner, v_owner_email
      FROM public.tenant_members tm
      JOIN auth.users u ON u.id = tm.user_id
     WHERE tm.tenant_id = _tenant_id
       AND tm.role = 'admin'
       AND tm.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = tm.user_id)
       AND NOT EXISTS (SELECT 1 FROM public.support_viewer_users v WHERE v.user_id = tm.user_id)
     ORDER BY tm.joined_at NULLS LAST, tm.invited_at NULLS LAST, tm.user_id
     LIMIT 1;

    SELECT array_agg(tm.user_id) INTO v_members
      FROM public.tenant_members tm
     WHERE tm.tenant_id = _tenant_id
       AND tm.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = tm.user_id)
       AND NOT EXISTS (SELECT 1 FROM public.support_viewer_users v WHERE v.user_id = tm.user_id);

    SELECT max(u.last_sign_in_at) INTO v_seen
      FROM auth.users u WHERE u.id = ANY (coalesce(v_members, '{}'));

    -- Seven Baghdad days, oldest first: did anyone in the shop do anything?
    SELECT jsonb_agg(
               EXISTS (SELECT 1 FROM auth.users u
                        WHERE u.id = ANY (coalesce(v_members, '{}'))
                          AND (u.last_sign_in_at AT TIME ZONE 'Asia/Baghdad')::date = g.day::date)
            OR EXISTS (SELECT 1 FROM public.activity_logs l
                        WHERE l.tenant_id = _tenant_id
                          AND l.user_id = ANY (coalesce(v_members, '{}'))
                          AND l.created_at >= (g.day::timestamp AT TIME ZONE 'Asia/Baghdad')
                          AND l.created_at < ((g.day + interval '1 day')::timestamp AT TIME ZONE 'Asia/Baghdad'))
            OR EXISTS (SELECT 1 FROM public.order_events e
                        WHERE e.tenant_id = _tenant_id
                          AND e.actor_id = ANY (coalesce(v_members, '{}'))
                          AND e.created_at >= (g.day::timestamp AT TIME ZONE 'Asia/Baghdad')
                          AND e.created_at < ((g.day + interval '1 day')::timestamp AT TIME ZONE 'Asia/Baghdad'))
            OR EXISTS (SELECT 1 FROM public.support_messages m
                        WHERE m.tenant_id = _tenant_id
                          AND m.sender_kind = 'merchant'
                          AND m.created_at >= (g.day::timestamp AT TIME ZONE 'Asia/Baghdad')
                          AND m.created_at < ((g.day + interval '1 day')::timestamp AT TIME ZONE 'Asia/Baghdad'))
             ORDER BY g.day)
      INTO v_days
      FROM generate_series(v_today - 6, v_today, interval '1 day') AS g(day);

    -- The other shops the owner's login opens: changing its email moves them too.
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'code', public.merchant_code(t), 'name', t.business_name)
                              ORDER BY t.created_at), '[]'::jsonb)
      INTO v_other
      FROM public.tenant_members tm
      JOIN public.tenants t ON t.id = tm.tenant_id
     WHERE tm.user_id = v_owner
       AND tm.status = 'active'
       AND tm.tenant_id <> _tenant_id;

    -- ── A receipt nobody decided yet: the oldest first ──
    SELECT jsonb_build_object(
               'waiting', count(*) OVER (),
               'id', r.id,
               'amount_iqd', r.amount_iqd,
               'sent_at', r.created_at)
      INTO v_receipt
      FROM public.wallet_topup_requests r
     WHERE r.tenant_id = _tenant_id AND r.decided_at IS NULL
     ORDER BY r.created_at
     LIMIT 1;

    -- ── Support questions not solved: the one waiting longest first ──
    SELECT jsonb_build_object(
               'open', count(*) OVER (),
               'id', c.id,
               'waiting_since', c.waiting_since,
               'last_from', c.last_sender_kind,
               'preview', left(c.last_message_preview, 140))
      INTO v_chat
      FROM public.support_cases c
     WHERE c.tenant_id = _tenant_id AND c.status <> 'solved'
     ORDER BY c.waiting_since NULLS LAST, c.last_message_at DESC NULLS LAST
     LIMIT 1;

    -- ── The call a staff member promised, if one waits ──
    SELECT jsonb_build_object('task_id', s.id, 'due_at', s.due_at)
      INTO v_call_back
      FROM public.support_tasks s
     WHERE s.tenant_id = _tenant_id AND s.kind = 'staff_call_back' AND s.topic IS NULL AND s.done_at IS NULL
     ORDER BY s.due_at
     LIMIT 1;
    -- ── The call about a renewal the shop turned off, with its reason ──
    SELECT jsonb_build_object('due_at', s.due_at, 'topic', s.topic)
      INTO v_renewal_call
      FROM public.support_tasks s
     WHERE s.tenant_id = _tenant_id AND s.kind = 'staff_call_back' AND s.topic LIKE 'renewal\_%' AND s.done_at IS NULL;

    RETURN jsonb_build_object(
        'wallet', v_wallet,
        'owner', jsonb_build_object(
            'user_id', v_owner,
            'email', v_owner_email,
            'last_seen_at', v_seen,
            'active_days', coalesce(v_days, '[]'::jsonb),
            'other_shops', coalesce(v_other, '[]'::jsonb)),
        'receipt', v_receipt,
        'chat', v_chat,
        'call_back', v_call_back,
        'renewal_call', v_renewal_call
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_setup_call_step(_admin uuid, _tenant uuid, _step text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_name text;
    v_now timestamptz := clock_timestamp();
    v_call public.shop_setup_calls;
    v_task uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_setup_call_step is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_admin, ARRAY['super_admin', 'support_staff']);
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = _tenant) THEN
        RAISE EXCEPTION 'setup_shop_not_found' USING ERRCODE = 'P0001';
    END IF;

    IF _step = 'start' THEN
        -- A call left open is taken up again; the clock restarts once it is hours old.
        INSERT INTO public.shop_setup_calls AS c (tenant_id, admin_id, started_at)
        VALUES (_tenant, _admin, v_now)
        ON CONFLICT (tenant_id) WHERE finished_at IS NULL DO UPDATE
            SET admin_id = excluded.admin_id,
                started_at = CASE WHEN c.started_at < v_now - interval '3 hours' THEN v_now ELSE c.started_at END
        RETURNING * INTO v_call;
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
        VALUES (_admin, v_email, _tenant, 'setup_call_started', jsonb_build_object('call_id', v_call.id));
        RETURN to_jsonb(v_call);
    END IF;

    IF _step NOT IN ('link_sent', 'finish') OR _step IS NULL THEN
        RAISE EXCEPTION 'setup_bad_step' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_call FROM public.shop_setup_calls c
     WHERE c.tenant_id = _tenant AND c.finished_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'setup_call_not_open' USING ERRCODE = 'P0001';
    END IF;

    IF _step = 'link_sent' THEN
        UPDATE public.shop_setup_calls c SET link_sent_at = coalesce(c.link_sent_at, v_now)
         WHERE c.id = v_call.id RETURNING * INTO v_call;
        RETURN to_jsonb(v_call);
    END IF;

    UPDATE public.shop_setup_calls c SET finished_at = v_now WHERE c.id = v_call.id RETURNING * INTO v_call;
    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_admin, v_email, _tenant, 'setup_call_finished',
            jsonb_build_object('call_id', v_call.id, 'minutes', ceil(extract(epoch FROM v_now - v_call.started_at) / 60)::integer));

    -- One call, logged once: on the help the shop asked for, else on its
    -- welcome call. The other one is done with it.
    SELECT s.id INTO v_task FROM public.support_tasks s
     WHERE s.tenant_id = _tenant AND s.done_at IS NULL
       AND (s.kind = 'welcome_call' OR (s.kind = 'call_back' AND s.topic = 'setup'))
     ORDER BY (s.kind = 'call_back') DESC
     LIMIT 1;
    IF v_task IS NOT NULL THEN
        SELECT coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Staff')
          INTO v_name FROM public.admin_users a WHERE a.user_id = _admin;
        PERFORM public.support_task_log(v_task, _admin, v_name, 'done', 'Set-up call', v_email, gen_random_uuid());
        UPDATE public.support_tasks s SET done_at = v_now, done_by = _admin
         WHERE s.tenant_id = _tenant AND s.done_at IS NULL
           AND (s.kind = 'welcome_call' OR (s.kind = 'call_back' AND s.topic = 'setup'));
    END IF;
    RETURN to_jsonb(v_call);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_setup_facts(_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_setup_facts is service-role only' USING ERRCODE = '42501';
    END IF;
    RETURN (
        SELECT jsonb_build_object(
            'tenant_id', t.id,
            'name', t.business_name,
            'display_id', t.display_id,
            'slug', t.slug,
            'owner_phone', nullif(btrim(coalesce(t.contact_phone, '')), ''),
            'products', (SELECT count(*) FROM public.products p
                          WHERE p.tenant_id = t.id AND NOT p.is_archived AND NOT coalesce(p.is_supply, false)),
            'logo', nullif(btrim(coalesce(t.store_config_v2 -> 'brand_kit' -> 'identity' ->> 'logo_url', '')), '') IS NOT NULL
                OR nullif(btrim(coalesce(t.branding ->> 'logo_url', '')), '') IS NOT NULL,
            'delivery_prices', priced.live,
            -- What a customer pays, from the cheapest governorate to the dearest.
            'delivery_from_iqd', fees.lowest,
            'delivery_to_iqd', fees.highest,
            -- Set in the store editor and not published: the store still has none.
            'delivery_in_draft', priced.draft AND NOT priced.live,
            -- The order made on the store itself, test or real. The guide's own practice orders do not
            -- count, nor a cart somebody left at the checkout.
            'store_order_at', (SELECT min(o.created_at) FROM public.orders o
                                WHERE o.tenant_id = t.id AND o.source = 'storefront' AND o.status <> 'pending_checkout'
                                  AND NOT coalesce(o.guide_practice, false)),
            'call', (SELECT jsonb_build_object('id', c.id, 'started_at', c.started_at, 'link_sent_at', c.link_sent_at,
                                               'admin_name', coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Staff'))
                       FROM public.shop_setup_calls c JOIN public.admin_users a ON a.user_id = c.admin_id
                      WHERE c.tenant_id = t.id AND c.finished_at IS NULL
                        -- One nobody finished is not running: starting again restarts its clock (admin_setup_call_step).
                        AND c.started_at >= now() - interval '3 hours'),
            'last_finished_at', (SELECT max(c.finished_at) FROM public.shop_setup_calls c WHERE c.tenant_id = t.id),
            'link_sent_at', (SELECT max(c.link_sent_at) FROM public.shop_setup_calls c WHERE c.tenant_id = t.id)
        )
          FROM public.tenants t
         CROSS JOIN LATERAL (SELECT t.store_config_v2 -> 'commerce' -> 'shipping' AS live,
                                    t.store_config_v2_draft -> 'commerce' -> 'shipping' AS draft) ship
         CROSS JOIN LATERAL (
                SELECT jsonb_typeof(ship.live -> 'default_rate') IS NOT DISTINCT FROM 'object'
                       OR coalesce(ship.live -> 'rates', '{}'::jsonb) <> '{}'::jsonb AS live,
                       jsonb_typeof(ship.draft -> 'default_rate') IS NOT DISTINCT FROM 'object'
                       OR coalesce(ship.draft -> 'rates', '{}'::jsonb) <> '{}'::jsonb AS draft) priced
         CROSS JOIN LATERAL (
                SELECT min((r.rate ->> 'fee_iqd')::numeric) AS lowest, max((r.rate ->> 'fee_iqd')::numeric) AS highest
                  FROM (SELECT ship.live -> 'default_rate' AS rate
                        UNION ALL
                        SELECT g.value FROM jsonb_each(CASE WHEN jsonb_typeof(ship.live -> 'rates') = 'object'
                                                            THEN ship.live -> 'rates' ELSE '{}'::jsonb END) g) r
                 WHERE jsonb_typeof(r.rate -> 'fee_iqd') = 'number') fees
         WHERE t.id = _tenant
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_trial_tracks()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
                   -- Who is on a set-up call with it right now, as its desk says it (admin_setup_facts).
                   'setup_call_by', (SELECT coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Staff')
                                       FROM public.shop_setup_calls sc JOIN public.admin_users a ON a.user_id = sc.admin_id
                                      WHERE sc.tenant_id = t.id AND sc.finished_at IS NULL
                                        AND sc.started_at >= now() - interval '3 hours'),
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
                       'store_visitors', coalesce(v.visitors, 0),
                       -- The set-up call desk's last two steps, by its own rules (admin_setup_facts).
                       'store_order', EXISTS (SELECT 1 FROM public.orders so
                                               WHERE so.tenant_id = t.id AND so.source = 'storefront'
                                                 AND so.status <> 'pending_checkout'
                                                 AND NOT coalesce(so.guide_practice, false)),
                       'link_sent', EXISTS (SELECT 1 FROM public.shop_setup_calls sc
                                             WHERE sc.tenant_id = t.id AND sc.link_sent_at IS NOT NULL)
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
                -- The logo where the store shows it from, as in admin_setup_facts.
                SELECT nullif(btrim(coalesce(t.store_config_v2 -> 'brand_kit' -> 'identity' ->> 'logo_url', '')), '') IS NOT NULL
                       OR nullif(btrim(coalesce(t.branding ->> 'logo_url', '')), '') IS NOT NULL AS logo,
                       -- The delivery screen never saves rates without a default fee,
                       -- and the sign-up wizard writes one only when the merchant typed it.
                       -- A shop that never opened that screen has no such key: that is "not done", never null.
                       coalesce(jsonb_typeof(t.store_config_v2 -> 'commerce' -> 'shipping' -> 'default_rate') = 'object', false)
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
$function$;

CREATE OR REPLACE FUNCTION public.system_status_board(p_now timestamptz DEFAULT now())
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
        SELECT c.part, c.state, c.checked_at, c.fact, c.detail,
               CASE WHEN c.state = 'down' AND lag(c.state) OVER w IS DISTINCT FROM 'down' THEN 1 ELSE 0 END AS starts,
               lead(c.checked_at) OVER w AS next_at
        FROM public.system_checks c
        WHERE c.checked_at > p_now - interval '35 days'
        WINDOW w AS (PARTITION BY c.part ORDER BY c.checked_at)
    ), islands AS (
        SELECT part, state, checked_at, fact, detail, next_at,
               sum(starts) OVER (PARTITION BY part ORDER BY checked_at) AS island
        FROM ordered
    ), incidents AS (
        SELECT part,
               min(checked_at) AS started_at,
               CASE WHEN bool_or(next_at IS NULL) THEN NULL ELSE max(next_at) END AS ended_at,
               (array_agg(fact ORDER BY checked_at))[1] AS fact,
               (array_agg(detail ORDER BY checked_at))[1] AS detail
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
            SELECT jsonb_agg(jsonb_build_object('part', i.part, 'started_at', i.started_at, 'ended_at', i.ended_at, 'fact', i.fact, 'detail', i.detail)
                             ORDER BY i.started_at DESC)
            FROM (SELECT * FROM incidents ORDER BY started_at DESC LIMIT 10) i
        ), '[]'::jsonb),
        'off', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('part', o.part, 'off_since', o.off_since, 'note', o.note) ORDER BY o.part)
            FROM public.system_parts_off o
        ), '[]'::jsonb)
    );
$function$;

-- Rights: every function above is called by the console (service role) or by pg_cron, never by a shop.

REVOKE ALL ON FUNCTION public.staff_task_repeats_land(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_task_repeats_land(timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.admin_staff_task_add(uuid, uuid, text, text, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_task_add(uuid, uuid, text, text, uuid, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.admin_staff_repeat_add(uuid, uuid, text, text, text, integer, integer, time) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_repeat_add(uuid, uuid, text, text, text, integer, integer, time) TO service_role;
REVOKE ALL ON FUNCTION public.staff_calls_ring(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_calls_ring(timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.admin_my_work(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_my_work(uuid, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.staff_day_list(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_day_list(timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.topup_alert_waiting(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.topup_alert_waiting(timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.admin_money_check(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_check(timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.admin_shop_window_log_call(uuid, uuid, text, text, text, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_window_log_call(uuid, uuid, text, text, text, timestamptz, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.admin_shop_window_edit_call(uuid, uuid, text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_window_edit_call(uuid, uuid, text, text, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.admin_shop_window_facts(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_window_facts(uuid, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.admin_setup_call_step(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_setup_call_step(uuid, uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_setup_facts(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_setup_facts(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.admin_trial_tracks() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_trial_tracks() TO service_role;
REVOKE ALL ON FUNCTION public.system_status_board(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.system_status_board(timestamptz) TO service_role;
