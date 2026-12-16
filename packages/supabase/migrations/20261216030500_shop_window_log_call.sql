-- Staff console, shop window: Log a call (package 3, idea 9).
--
-- The window's "Log a call" writes the same call log the Support desk writes
-- (support_calls + the staff log line "Called the shop"), and adds what the
-- desk's shop call did not have:
--   * "Call later" names the day and hour: the call is then a task,
--     'staff_call_back', due at that time. It shows in the Support desk's
--     Today list and, through support_tasks_due, in "My calls due" of the
--     shop's support person. A shop with no support person gets the caller.
--   * Any later call on the shop closes the promise; one promise per shop
--     waits at a time.
--   * The caller may change their own call for 10 minutes, only while it is
--     still the shop's latest call (the promise it made moves with it).
-- Both functions check the caller is active staff in admin_users themselves.
-- Service role only. Rollback: drop the two functions, then
--   DELETE FROM support_tasks WHERE kind = 'staff_call_back';
-- and put back the kind check and support_tasks_one_kind from before.

-- ── The new task kind ──
ALTER TABLE public.support_tasks DROP CONSTRAINT support_tasks_kind_check;
ALTER TABLE public.support_tasks ADD CONSTRAINT support_tasks_kind_check
    CHECK (kind = ANY (ARRAY['welcome_call', 'store_check', 'first_order', 'trial_end', 'call_back', 'staff_call_back']));

-- The first-week tasks stay one per shop for ever; a promised call can come
-- back many times, one open at a time.
DROP INDEX public.support_tasks_one_kind;
CREATE UNIQUE INDEX support_tasks_one_kind ON public.support_tasks USING btree (tenant_id, kind)
    WHERE kind <> ALL (ARRAY['call_back', 'staff_call_back']);
CREATE UNIQUE INDEX support_tasks_one_open_staff_call_back ON public.support_tasks USING btree (tenant_id)
    WHERE kind = 'staff_call_back' AND done_at IS NULL;

-- ── Log a call ──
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
     WHERE s.tenant_id = p_tenant_id AND s.kind = 'staff_call_back' AND s.done_at IS NULL;

    IF p_outcome = 'later' THEN
        INSERT INTO public.support_tasks (tenant_id, kind, due_at, created_at)
        VALUES (p_tenant_id, 'staff_call_back', p_call_back_at, v_now)
        RETURNING id INTO v_task;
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

REVOKE ALL ON FUNCTION public.admin_shop_window_log_call(uuid, uuid, text, text, text, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_window_log_call(uuid, uuid, text, text, text, timestamptz, uuid) TO service_role;

-- ── Change my own call, for 10 minutes ──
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

    -- The promise this call made, if it made one.
    IF v_call.task_id IS NOT NULL THEN
        SELECT * INTO v_task FROM public.support_tasks s
         WHERE s.id = v_call.task_id AND s.kind = 'staff_call_back' FOR UPDATE;
    END IF;

    IF p_outcome = 'later' THEN
        IF v_task.id IS NOT NULL THEN
            UPDATE public.support_tasks s SET due_at = p_call_back_at, done_at = NULL, done_by = NULL
             WHERE s.id = v_task.id;
        ELSE
            INSERT INTO public.support_tasks (tenant_id, kind, due_at, created_at)
            VALUES (v_call.tenant_id, 'staff_call_back', p_call_back_at, v_now)
            RETURNING * INTO v_task;
            INSERT INTO public.support_shop_owners (tenant_id, admin_id, assigned_at, assigned_by)
            VALUES (v_call.tenant_id, p_admin_id, v_now, p_admin_id)
            ON CONFLICT (tenant_id) DO NOTHING;
        END IF;
    ELSIF v_task.id IS NOT NULL THEN
        -- No promise any more: the task goes, and the call forgets it.
        DELETE FROM public.support_tasks s WHERE s.id = v_task.id;
        v_task := NULL;
    END IF;

    UPDATE public.support_calls c
       SET outcome = p_outcome,
           note = left(btrim(coalesce(p_note, '')), 500),
           task_id = v_task.id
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

REVOKE ALL ON FUNCTION public.admin_shop_window_edit_call(uuid, uuid, text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_window_edit_call(uuid, uuid, text, text, timestamptz) TO service_role;
