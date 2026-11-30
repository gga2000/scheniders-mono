-- Round 5, WJ-R4-02 (security audit, 30 Nov 2026): 13 of 14 Sentry cron
-- monitors are off while the error quota is used up, so a Vercel cron that
-- stopped firing, timed out or failed went unseen. Each Vercel cron now
-- writes its own last run here, and the console's hourly check
-- (apps/admin lib/hourly-check.ts) reads it next to the pg_cron runs.
--
-- cron_last_runs: one row per job. last_run_at is the newest authorised run,
-- last_ok_at the newest run that did not fail. every_seconds is how often the
-- job is meant to run (the platform writes it from the same monitor table as
-- vercel.json), so the console can call a job stopped without knowing
-- schedules.
--
-- Server-only: RLS on and no policy, so a browser role reads and writes
-- nothing; the grants go to service_role alone. record_cron_run and
-- staff_vercel_cron_runs use the strict service-role check, which also
-- refuses a session with no JWT.
--
-- Additive: a new table and two new functions. Nothing deployed calls them.

CREATE TABLE IF NOT EXISTS public.cron_last_runs (
  job text PRIMARY KEY CHECK (length(job) BETWEEN 1 AND 80),
  last_run_at timestamptz NOT NULL,
  last_ok_at timestamptz,
  last_status text NOT NULL CHECK (last_status IN ('ok', 'failed')),
  last_message text,
  every_seconds integer NOT NULL CHECK (every_seconds > 0)
);

ALTER TABLE public.cron_last_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cron_last_runs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cron_last_runs TO service_role;

COMMENT ON TABLE public.cron_last_runs IS
  'Newest run of each Vercel cron job, written by the platform and read by the console''s hourly check. Server-side only. See audit round 5 WJ-R4-02.';

CREATE OR REPLACE FUNCTION public.record_cron_run(
  _job text,
  _ok boolean,
  _message text,
  _every_seconds integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: service role only' USING ERRCODE = '42501';
  END IF;
  IF _job IS NULL OR _ok IS NULL OR _every_seconds IS NULL OR _every_seconds < 1 THEN
    RAISE EXCEPTION 'record_cron_run needs a job, a result and a run interval of at least one second'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.cron_last_runs AS c (job, last_run_at, last_ok_at, last_status, last_message, every_seconds)
  VALUES (_job, clock_timestamp(), CASE WHEN _ok THEN clock_timestamp() END, CASE WHEN _ok THEN 'ok' ELSE 'failed' END,
          CASE WHEN _ok THEN NULL ELSE left(_message, 300) END, _every_seconds)
  ON CONFLICT (job) DO UPDATE
     SET last_run_at = clock_timestamp(),
         last_ok_at = CASE WHEN _ok THEN clock_timestamp() ELSE c.last_ok_at END,
         last_status = CASE WHEN _ok THEN 'ok' ELSE 'failed' END,
         last_message = CASE WHEN _ok THEN NULL ELSE left(_message, 300) END,
         every_seconds = _every_seconds;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_cron_run(text, boolean, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_cron_run(text, boolean, text, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.staff_vercel_cron_runs()
RETURNS TABLE(job text, last_run_at timestamptz, last_ok_at timestamptz, last_status text, last_message text, every_seconds integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: service role only' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT c.job, c.last_run_at, c.last_ok_at, c.last_status, c.last_message, c.every_seconds
    FROM public.cron_last_runs c
   ORDER BY c.job;
END;
$function$;

REVOKE ALL ON FUNCTION public.staff_vercel_cron_runs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_vercel_cron_runs() TO service_role;
