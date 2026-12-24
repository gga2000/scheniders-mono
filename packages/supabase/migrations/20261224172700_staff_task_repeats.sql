-- Admin app round 1 (Ali, 24 Dec 2026), idea "Tasks that repeat": a super
-- admin writes a daily, weekly or monthly job once, and a task lands on the
-- person's My work on its day.
--
--   staff_task_repeats           the job: who, words, how often, at what time.
--   staff_task_repeat_day        whether a job falls on a Baghdad day. A
--                                monthly job on the 31st falls on the last
--                                day of a shorter month.
--   staff_task_repeats_land      just after midnight Baghdad: one task per job
--                                that falls on the day. Safe to run twice (one
--                                task per job and day). While the person has
--                                not ticked off the last one, no second is
--                                added: the old one stays, marked late.
--                                Jobs for people whose access was removed wait.
--   admin_staff_repeat_add       a super admin adds a job. When it falls on
--                                today and its time is still ahead, today's
--                                task lands at once.
--   admin_staff_repeat_end       any super admin stops a job; tasks already
--                                given stay.
--   admin_staff_repeats          the running jobs, for the My work page.
-- Service role only; RLS on with no policy.
-- Rollback: SELECT cron.unschedule('staff-task-repeats');
--           DROP FUNCTION public.admin_staff_repeats(), public.admin_staff_repeat_end(uuid, uuid),
--             public.admin_staff_repeat_add(uuid, uuid, text, text, text, integer, integer, time),
--             public.staff_task_repeats_land(timestamptz), public.staff_task_repeat_day(text, integer, integer, date);
--           ALTER TABLE public.staff_tasks DROP COLUMN repeat_id, DROP COLUMN repeat_day;
--           DROP TABLE public.staff_task_repeats;

CREATE TABLE public.staff_task_repeats (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assigned_to uuid NOT NULL REFERENCES public.admin_users (user_id) ON DELETE CASCADE,
    assigned_by uuid NOT NULL REFERENCES public.admin_users (user_id) ON DELETE CASCADE,
    title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
    note text CHECK (note IS NULL OR char_length(note) <= 1000),
    every text NOT NULL CHECK (every IN ('day', 'week', 'month')),
    -- 0 = Sunday, as extract(dow).
    weekday integer CHECK (weekday BETWEEN 0 AND 6),
    monthday integer CHECK (monthday BETWEEN 1 AND 31),
    -- Baghdad wall clock.
    at_time time NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz,
    CONSTRAINT staff_task_repeats_day CHECK (
        (every = 'day' AND weekday IS NULL AND monthday IS NULL)
        OR (every = 'week' AND weekday IS NOT NULL AND monthday IS NULL)
        OR (every = 'month' AND weekday IS NULL AND monthday IS NOT NULL))
);
CREATE INDEX staff_task_repeats_running ON public.staff_task_repeats (assigned_to) WHERE ended_at IS NULL;

ALTER TABLE public.staff_task_repeats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.staff_task_repeats FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.staff_task_repeats TO service_role;
COMMENT ON TABLE public.staff_task_repeats IS
    'Daily, weekly and monthly jobs that land as staff_tasks on their day. Admin app only: service role.';

ALTER TABLE public.staff_tasks
    ADD COLUMN repeat_id uuid REFERENCES public.staff_task_repeats (id) ON DELETE SET NULL,
    ADD COLUMN repeat_day date;
CREATE UNIQUE INDEX staff_tasks_one_per_repeat_day ON public.staff_tasks (repeat_id, repeat_day)
    WHERE repeat_id IS NOT NULL;

CREATE FUNCTION public.staff_task_repeat_day(_every text, _weekday integer, _monthday integer, _day date)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
    SELECT CASE _every
        WHEN 'day' THEN true
        WHEN 'week' THEN extract(dow FROM _day)::integer = _weekday
        WHEN 'month' THEN extract(day FROM _day)::integer = least(_monthday,
            extract(day FROM (date_trunc('month', _day::timestamp) + interval '1 month - 1 day'))::integer)
        ELSE false
    END
$function$;
REVOKE ALL ON FUNCTION public.staff_task_repeat_day(text, integer, integer, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_task_repeat_day(text, integer, integer, date) TO service_role;

CREATE FUNCTION public.staff_task_repeats_land(_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_day date := (_now AT TIME ZONE 'Asia/Baghdad')::date;
    v_count integer;
BEGIN
    INSERT INTO public.staff_tasks (assigned_to, assigned_by, title, note, due_at, created_at, repeat_id, repeat_day)
    SELECT r.assigned_to, r.assigned_by, r.title, r.note, (v_day + r.at_time) AT TIME ZONE 'Asia/Baghdad', _now, r.id, v_day
      FROM public.staff_task_repeats r
      JOIN public.admin_users a ON a.user_id = r.assigned_to AND a.is_active
     WHERE r.ended_at IS NULL
       AND public.staff_task_repeat_day(r.every, r.weekday, r.monthday, v_day)
       -- Added after its time today: it starts on its next day.
       AND r.created_at < (v_day + r.at_time) AT TIME ZONE 'Asia/Baghdad'
       AND NOT EXISTS (SELECT 1 FROM public.staff_tasks t
                        WHERE t.repeat_id = r.id AND t.done_at IS NULL AND t.cancelled_at IS NULL)
    ON CONFLICT (repeat_id, repeat_day) WHERE repeat_id IS NOT NULL DO NOTHING;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$function$;
REVOKE ALL ON FUNCTION public.staff_task_repeats_land(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_task_repeats_land(timestamptz) TO service_role;

CREATE FUNCTION public.admin_staff_repeat_add(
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
    RETURN to_jsonb(v_row);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_staff_repeat_add(uuid, uuid, text, text, text, integer, integer, time) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_repeat_add(uuid, uuid, text, text, text, integer, integer, time) TO service_role;

CREATE FUNCTION public.admin_staff_repeat_end(_admin uuid, _repeat uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_row public.staff_task_repeats;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_staff_repeat_end is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_admin, ARRAY['super_admin']);

    UPDATE public.staff_task_repeats r SET ended_at = clock_timestamp()
     WHERE r.id = _repeat AND r.ended_at IS NULL
    RETURNING * INTO v_row;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'repeat_not_found' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
    VALUES (_admin, v_email, 'staff_repeat_ended',
            jsonb_build_object('repeat_id', v_row.id, 'to', v_row.assigned_to, 'title', v_row.title));
    RETURN to_jsonb(v_row);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_staff_repeat_end(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_repeat_end(uuid, uuid) TO service_role;

CREATE FUNCTION public.admin_staff_repeats()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', r.id, 'title', r.title, 'note', r.note, 'every', r.every,
               'weekday', r.weekday, 'monthday', r.monthday, 'at', to_char(r.at_time, 'HH24:MI'),
               'to_id', r.assigned_to,
               'to_name', coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''), 'Staff'),
               'to_active', a.is_active,
               'last_done_at', (SELECT max(t.done_at) FROM public.staff_tasks t WHERE t.repeat_id = r.id))
               ORDER BY array_position(ARRAY['day', 'week', 'month'], r.every), r.at_time, r.created_at), '[]'::jsonb)
      FROM public.staff_task_repeats r
      JOIN public.admin_users a ON a.user_id = r.assigned_to
     WHERE r.ended_at IS NULL
$function$;
REVOKE ALL ON FUNCTION public.admin_staff_repeats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_repeats() TO service_role;

-- 00:05 Baghdad.
SELECT cron.schedule('staff-task-repeats', '5 21 * * *', 'SELECT public.staff_task_repeats_land()');
