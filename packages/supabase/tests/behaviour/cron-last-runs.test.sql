-- Behaviour test for record_cron_run and staff_vercel_cron_runs (round 5,
-- WJ-R4-02), run against the newest definitions in packages/supabase/migrations
-- (run.sh). Every check raises on a wrong result.
--
-- Rules under test:
--   a run writes the job's one row; an ok run sets last_ok_at, a failed run
--   keeps the older last_ok_at and stores the first 300 characters of its
--   message; the next ok run clears the message; a bad call is refused;
--   only the service role may call either function, and no browser role can
--   touch the table.

\set ON_ERROR_STOP 1

DO $t$
DECLARE
    r record;
    first_ok timestamptz;
BEGIN
    PERFORM set_config('request.jwt.claims', '{"role": "service_role"}', true);
    SET LOCAL ROLE service_role;

    PERFORM public.record_cron_run('billing-lock', true, NULL, 3600);
    SELECT * INTO r FROM public.staff_vercel_cron_runs() WHERE job = 'billing-lock';
    IF r.last_status <> 'ok' OR r.last_ok_at IS NULL OR r.last_message IS NOT NULL OR r.every_seconds <> 3600 THEN
        RAISE EXCEPTION 'an ok run: %', to_jsonb(r);
    END IF;
    first_ok := r.last_ok_at;

    PERFORM pg_sleep(0.05);
    PERFORM public.record_cron_run('billing-lock', false, repeat('x', 400), 3600);
    SELECT * INTO r FROM public.staff_vercel_cron_runs() WHERE job = 'billing-lock';
    IF r.last_status <> 'failed' OR r.last_ok_at IS DISTINCT FROM first_ok OR length(r.last_message) <> 300 OR r.last_run_at <= first_ok THEN
        RAISE EXCEPTION 'a failed run keeps the older ok time and cuts the message: %', to_jsonb(r);
    END IF;

    PERFORM public.record_cron_run('billing-lock', true, 'ignored', 7200);
    SELECT * INTO r FROM public.staff_vercel_cron_runs() WHERE job = 'billing-lock';
    IF r.last_status <> 'ok' OR r.last_message IS NOT NULL OR r.every_seconds <> 7200 OR r.last_ok_at <= first_ok THEN
        RAISE EXCEPTION 'the next ok run clears the message and moves the ok time: %', to_jsonb(r);
    END IF;

    PERFORM public.record_cron_run('prime-sync', false, 'first run failed', 300);
    SELECT * INTO r FROM public.staff_vercel_cron_runs() WHERE job = 'prime-sync';
    IF r.last_ok_at IS NOT NULL OR r.last_status <> 'failed' THEN
        RAISE EXCEPTION 'a job that has never been ok: %', to_jsonb(r);
    END IF;
    IF (SELECT count(*) FROM public.staff_vercel_cron_runs()) <> 2 THEN
        RAISE EXCEPTION 'one row per job';
    END IF;

    BEGIN
        PERFORM public.record_cron_run('x', true, NULL, 0);
        RAISE EXCEPTION 'a zero interval was accepted' USING ERRCODE = 'P0001';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;
    BEGIN
        PERFORM public.record_cron_run(NULL, true, NULL, 60);
        RAISE EXCEPTION 'a missing job was accepted' USING ERRCODE = 'P0001';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;
    RESET ROLE;
END;
$t$;

-- A session with no JWT (NULL role) and an authenticated JWT are both refused.
DO $t$
BEGIN
    PERFORM set_config('request.jwt.claims', '', true);
    BEGIN
        PERFORM public.record_cron_run('a', true, NULL, 60);
        RAISE EXCEPTION 'a session with no JWT could write' USING ERRCODE = 'P0001';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    BEGIN
        PERFORM 1 FROM public.staff_vercel_cron_runs();
        RAISE EXCEPTION 'a session with no JWT could read' USING ERRCODE = 'P0001';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    PERFORM set_config('request.jwt.claims', '{"role": "authenticated"}', true);
    BEGIN
        PERFORM public.record_cron_run('a', true, NULL, 60);
        RAISE EXCEPTION 'an authenticated JWT could write' USING ERRCODE = 'P0001';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END;
$t$;

-- No browser role has EXECUTE or any table right; RLS is on.
DO $t$
DECLARE
    r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF has_function_privilege(r, 'public.record_cron_run(text, boolean, text, integer)', 'EXECUTE')
           OR has_function_privilege(r, 'public.staff_vercel_cron_runs()', 'EXECUTE') THEN
            RAISE EXCEPTION 'role % has EXECUTE', r;
        END IF;
        IF has_table_privilege(r, 'public.cron_last_runs', 'SELECT, INSERT, UPDATE, DELETE') THEN
            RAISE EXCEPTION 'role % has a table right', r;
        END IF;
    END LOOP;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.cron_last_runs'::regclass) THEN
        RAISE EXCEPTION 'RLS is off on cron_last_runs';
    END IF;
END;
$t$;
