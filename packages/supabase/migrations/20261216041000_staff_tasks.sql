-- Admin app, My work round 2 (Ali, 16 Dec 2026): tasks Ali gives a staff
-- member. My work becomes one to-do list; a task from Ali sits on top of the
-- person's list, marked "from Ali", until they tick it off.
--
--   staff_tasks                  one task: who it is for, who gave it, the
--                                words, an optional shop and an optional time.
--   admin_staff_task_add         a super admin gives a task to an active
--                                staff member (themselves too). The person
--                                gets a phone alert (send-staff-push kind
--                                'task') when they have a device.
--   admin_staff_task_done        the person, or whoever gave it, ticks a task
--                                off, or back on (_done false).
--   admin_staff_task_cancel      whoever gave it takes it back.
--   admin_staff_tasks            one person's open tasks (late first, then
--                                by time, then newest), the tasks they ticked
--                                off today in Baghdad, and every active staff
--                                member's open task count.
-- Each writing function checks the caller is active staff itself and writes
-- one staff log line (staff_task_given / _done / _cancelled), so a ticked
-- task shows in "Done today". Service role only; the table has RLS on and
-- no policy, so only the admin app's server reads it.
-- Rollback: DROP FUNCTION public.admin_staff_tasks(uuid, timestamptz);
--           DROP FUNCTION public.admin_staff_task_cancel(uuid, uuid);
--           DROP FUNCTION public.admin_staff_task_done(uuid, uuid, boolean);
--           DROP FUNCTION public.admin_staff_task_add(uuid, uuid, text, text, uuid, timestamptz);
--           DROP TABLE public.staff_tasks;

CREATE TABLE public.staff_tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assigned_to uuid NOT NULL REFERENCES public.admin_users (user_id) ON DELETE CASCADE,
    assigned_by uuid NOT NULL REFERENCES public.admin_users (user_id) ON DELETE CASCADE,
    title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
    note text CHECK (note IS NULL OR char_length(note) <= 1000),
    tenant_id uuid REFERENCES public.tenants (id) ON DELETE SET NULL,
    due_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    done_at timestamptz,
    done_by uuid,
    cancelled_at timestamptz
);

CREATE INDEX staff_tasks_open_by_person ON public.staff_tasks (assigned_to)
    WHERE done_at IS NULL AND cancelled_at IS NULL;
CREATE INDEX staff_tasks_done_by_person ON public.staff_tasks (assigned_to, done_at)
    WHERE done_at IS NOT NULL;

ALTER TABLE public.staff_tasks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.staff_tasks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.staff_tasks TO service_role;

COMMENT ON TABLE public.staff_tasks IS
    'Tasks a super admin gives a staff member, shown on top of their My work list. Admin app only: service role.';

-- ── Give a task ──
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
    v_from text;
    v_url text;
    v_secret text;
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

    -- A phone alert for the person when they have a device. A push is a
    -- nudge: if it cannot be queued, the task is still given.
    IF _to <> _by AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = _to) THEN
        SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
          FROM public.chat_push_config c WHERE c.id = 1;
        SELECT coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Ali')
          INTO v_from FROM public.admin_users a WHERE a.user_id = _by;
        IF v_url IS NOT NULL AND v_secret IS NOT NULL THEN
            BEGIN
                PERFORM net.http_post(
                    url     := v_url,
                    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
                    body    := jsonb_build_object(
                        'kind', 'task',
                        'task_id', v_task.id,
                        'title', left(v_task.title, 200),
                        'from', v_from,
                        'recipients', jsonb_build_array(_to))
                );
            EXCEPTION WHEN OTHERS THEN
                RAISE WARNING 'admin_staff_task_add: push not queued: %', SQLERRM;
            END;
        END IF;
    END IF;

    RETURN to_jsonb(v_task);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_staff_task_add(uuid, uuid, text, text, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_task_add(uuid, uuid, text, text, uuid, timestamptz) TO service_role;

-- ── Tick a task off (or back on) ──
CREATE OR REPLACE FUNCTION public.admin_staff_task_done(_admin uuid, _task uuid, _done boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_task public.staff_tasks;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_staff_task_done is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_admin, ARRAY['super_admin', 'support_staff']);

    SELECT * INTO v_task FROM public.staff_tasks t WHERE t.id = _task FOR UPDATE;
    IF NOT FOUND OR v_task.cancelled_at IS NOT NULL THEN
        RAISE EXCEPTION 'task_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF _admin <> v_task.assigned_to AND _admin <> v_task.assigned_by THEN
        RAISE EXCEPTION 'task_not_yours' USING ERRCODE = 'P0001';
    END IF;
    -- Already in the asked state: nothing changes, nothing is logged twice.
    IF (v_task.done_at IS NOT NULL) = coalesce(_done, true) THEN
        RETURN to_jsonb(v_task);
    END IF;

    UPDATE public.staff_tasks t
       SET done_at = CASE WHEN coalesce(_done, true) THEN clock_timestamp() END,
           done_by = CASE WHEN coalesce(_done, true) THEN _admin END
     WHERE t.id = _task
    RETURNING * INTO v_task;

    IF coalesce(_done, true) THEN
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
        VALUES (_admin, v_email, v_task.tenant_id, 'staff_task_done',
                jsonb_build_object('task_id', v_task.id, 'title', v_task.title, 'from', v_task.assigned_by));
    ELSE
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
        VALUES (_admin, v_email, v_task.tenant_id, 'staff_task_reopened',
                jsonb_build_object('task_id', v_task.id, 'title', v_task.title, 'from', v_task.assigned_by));
    END IF;

    RETURN to_jsonb(v_task);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_staff_task_done(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_task_done(uuid, uuid, boolean) TO service_role;

-- ── Take a task back ──
CREATE OR REPLACE FUNCTION public.admin_staff_task_cancel(_admin uuid, _task uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_task public.staff_tasks;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_staff_task_cancel is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_admin, ARRAY['super_admin']);

    SELECT * INTO v_task FROM public.staff_tasks t WHERE t.id = _task FOR UPDATE;
    IF NOT FOUND OR v_task.cancelled_at IS NOT NULL THEN
        RAISE EXCEPTION 'task_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF _admin <> v_task.assigned_by THEN
        RAISE EXCEPTION 'task_not_yours' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.staff_tasks t SET cancelled_at = clock_timestamp() WHERE t.id = _task RETURNING * INTO v_task;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_admin, v_email, v_task.tenant_id, 'staff_task_cancelled',
            jsonb_build_object('task_id', v_task.id, 'title', v_task.title, 'to', v_task.assigned_to));

    RETURN to_jsonb(v_task);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_staff_task_cancel(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_task_cancel(uuid, uuid) TO service_role;

-- ── One person's tasks ──
CREATE OR REPLACE FUNCTION public.admin_staff_tasks(_person uuid, _now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH day AS (
        SELECT (date_trunc('day', _now AT TIME ZONE 'Asia/Baghdad')) AT TIME ZONE 'Asia/Baghdad' AS start
    ),
    staff AS (
        SELECT a.user_id, a.is_active,
               coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Staff') AS name
          FROM public.admin_users a
    ),
    rows AS (
        SELECT t.*, g.name AS from_name, sh.business_name, sh.display_id,
               (t.done_at IS NULL AND t.due_at IS NOT NULL AND t.due_at < _now) AS late
          FROM public.staff_tasks t
          JOIN staff g ON g.user_id = t.assigned_by
          LEFT JOIN public.tenants sh ON sh.id = t.tenant_id
         WHERE t.assigned_to = _person AND t.cancelled_at IS NULL
           AND (t.done_at IS NULL OR t.done_at >= (SELECT start FROM day))
    ),
    item AS (
        SELECT r.*, jsonb_build_object(
                   'id', r.id, 'title', r.title, 'note', r.note,
                   'from_id', r.assigned_by, 'from_name', r.from_name,
                   'tenant_id', r.tenant_id, 'business_name', r.business_name, 'display_id', r.display_id,
                   'due_at', r.due_at, 'created_at', r.created_at, 'done_at', r.done_at, 'late', r.late
               ) AS j
          FROM rows r
    )
    SELECT jsonb_build_object(
        'open', coalesce((SELECT jsonb_agg(i.j ORDER BY i.late DESC, i.due_at ASC NULLS LAST, i.created_at DESC)
                            FROM item i WHERE i.done_at IS NULL), '[]'::jsonb),
        'done', coalesce((SELECT jsonb_agg(i.j ORDER BY i.done_at DESC)
                            FROM item i WHERE i.done_at IS NOT NULL), '[]'::jsonb),
        'team', coalesce((SELECT jsonb_object_agg(s.user_id, (
                                 SELECT count(*) FROM public.staff_tasks t
                                  WHERE t.assigned_to = s.user_id AND t.done_at IS NULL AND t.cancelled_at IS NULL))
                            FROM staff s WHERE s.is_active), '{}'::jsonb)
    )
$function$;

COMMENT ON FUNCTION public.admin_staff_tasks(uuid, timestamptz) IS
    'One staff member''s tasks from a super admin: open (late first), ticked off today (Baghdad), and every active person''s open count. Admin app only: service role.';

REVOKE ALL ON FUNCTION public.admin_staff_tasks(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_tasks(uuid, timestamptz) TO service_role;
