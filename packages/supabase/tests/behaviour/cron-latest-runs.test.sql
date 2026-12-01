-- Behaviour test for staff_cron_latest_runs (round 3, R3-WH-02), run against
-- the newest definition in packages/supabase/migrations (run.sh). Every check
-- raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   every ACTIVE job answers its jobid, its schedule and its newest run only
--   (by runid), with the run's start, status and the first 300 characters of
--   its message; a run still starting (no start time yet) is passed over; a
--   job that never ran answers with no run; a job switched off answers no row;
--   a job scheduled with no name (cron.job.jobname is nullable) answers with a
--   NULL name and its jobid, so the console can name it;
--   only the service role may call it: a session with no JWT (NULL role) is
--   refused by the strict check, and no browser role has EXECUTE.

\set ON_ERROR_STOP 1

INSERT INTO cron.job (jobid, jobname, schedule, command, active) VALUES
  (1, 'lift-ended-pauses', '21 * * * *', 'SELECT public.lift_ended_pauses()', true),
  (2, 'promote-abandoned-carts', '* * * * *', 'SELECT public.promote_abandoned_carts(5);', true),
  (3, 'support-weekly-report', '0 7 * * 0', 'SELECT public.support_weekly_report()', true),
  (4, 'never-ran', '0 * * * *', 'SELECT 1', true),
  (5, 'switched-off', '* * * * *', 'SELECT 1', false),
  (6, NULL, '*/5 * * * *', 'SELECT 1', true);
INSERT INTO cron.job_run_details VALUES
  (10, 1, 'failed', 'ERROR: old failure', now() - interval '2 hours'),
  (11, 1, 'succeeded', '1 row', now() - interval '1 hour'),
  (20, 2, 'succeeded', '1 row', now() - interval '2 minutes'),
  (21, 2, 'failed', repeat('x', 400), now() - interval '1 minute'),
  (22, 2, 'starting', NULL, NULL),
  (30, 3, 'succeeded', '1 row', now() - interval '3 days'),
  (50, 5, 'failed', 'off', now()),
  (60, 6, 'failed', 'ERROR: unnamed', now() - interval '5 minutes');

-- As the console's server: the service role's JWT.
DO $t$
DECLARE
    rows jsonb;
BEGIN
    PERFORM set_config('request.jwt.claims', '{"role": "service_role"}', true);
    SET LOCAL ROLE service_role;
    SELECT jsonb_object_agg(coalesce(jobname, '#' || jobid), jsonb_build_object('jobid', jobid, 'named', jobname IS NOT NULL,
               'schedule', schedule, 'status', last_status,
               'message', CASE WHEN length(last_message) > 20 THEN length(last_message)::text ELSE last_message END,
               'hours_ago', round(extract(epoch FROM now() - last_start) / 3600)))
      INTO rows
      FROM public.staff_cron_latest_runs();
    RESET ROLE;

    IF rows->'lift-ended-pauses' IS DISTINCT FROM '{"jobid": 1, "named": true, "schedule": "21 * * * *", "status": "succeeded", "message": "1 row", "hours_ago": 1}'::jsonb THEN
        RAISE EXCEPTION 'newest run only, after an older failure: %', rows->'lift-ended-pauses';
    END IF;
    IF rows->'promote-abandoned-carts' IS DISTINCT FROM '{"jobid": 2, "named": true, "schedule": "* * * * *", "status": "failed", "message": "300", "hours_ago": 0}'::jsonb THEN
        RAISE EXCEPTION 'a failed newest run, cut at 300 characters, with a run still starting after it: %', rows->'promote-abandoned-carts';
    END IF;
    IF rows->'support-weekly-report' IS DISTINCT FROM '{"jobid": 3, "named": true, "schedule": "0 7 * * 0", "status": "succeeded", "message": "1 row", "hours_ago": 72}'::jsonb THEN
        RAISE EXCEPTION 'a weekly job: %', rows->'support-weekly-report';
    END IF;
    IF rows->'never-ran' IS DISTINCT FROM '{"jobid": 4, "named": true, "schedule": "0 * * * *", "status": null, "message": null, "hours_ago": null}'::jsonb THEN
        RAISE EXCEPTION 'a job that never ran: %', rows->'never-ran';
    END IF;
    IF rows ? 'switched-off' THEN
        RAISE EXCEPTION 'a job switched off is not watched: %', rows;
    END IF;
    IF rows->'#6' IS DISTINCT FROM '{"jobid": 6, "named": false, "schedule": "*/5 * * * *", "status": "failed", "message": "ERROR: unnamed", "hours_ago": 0}'::jsonb THEN
        RAISE EXCEPTION 'a job with no name answers its jobid and a NULL name: %', rows->'#6';
    END IF;
    IF (SELECT count(*) FROM jsonb_object_keys(rows)) <> 5 THEN
        RAISE EXCEPTION 'every active job, and only those: %', rows;
    END IF;
END;
$t$;

-- A session with no JWT (NULL role), as postgres or any login with EXECUTE,
-- is not the service role.
DO $t$
BEGIN
    PERFORM set_config('request.jwt.claims', '', true);
    BEGIN
        PERFORM 1 FROM public.staff_cron_latest_runs();
        RAISE EXCEPTION 'a session with no JWT could read the runs' USING ERRCODE = 'P0001';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    -- An authenticated JWT on a role that had EXECUTE is refused too.
    PERFORM set_config('request.jwt.claims', '{"role": "authenticated"}', true);
    BEGIN
        PERFORM 1 FROM public.staff_cron_latest_runs();
        RAISE EXCEPTION 'an authenticated JWT could read the runs' USING ERRCODE = 'P0001';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END;
$t$;

-- No browser role may call it at all.
DO $t$
DECLARE
    r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF has_function_privilege(r, 'public.staff_cron_latest_runs()', 'EXECUTE') THEN
            RAISE EXCEPTION 'role % has EXECUTE on staff_cron_latest_runs', r;
        END IF;
    END LOOP;
    IF NOT has_function_privilege('service_role', 'public.staff_cron_latest_runs()', 'EXECUTE') THEN
        RAISE EXCEPTION 'the service role cannot call staff_cron_latest_runs';
    END IF;
END;
$t$;
