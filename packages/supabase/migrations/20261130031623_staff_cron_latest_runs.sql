-- R3-WH-02 (round 3, webhooks and jobs): nothing alerted when a pg_cron job
-- failed, except the two hourly jobs the console asks staff_job_runs about.
-- promote-abandoned-carts, support-late-alert, topup-alert-waiting and the
-- other jobs failed only into cron.job_run_details. This returns every active
-- job's newest run, so the console's hourly check (apps/admin
-- lib/hourly-check.ts, /api/cron/hourly-jobs) can raise any job whose newest
-- run failed, through the alert path it already has.
--
-- Read-only and service role only: the console's server calls it with the
-- service role key. The strict check refuses a session with no JWT (a NULL
-- role) as well as every browser role; no anon or authenticated EXECUTE.
-- staff_job_runs stays as it is for the code deployed today.
--
-- Newest run by runid, the order pg_cron starts runs in; a run still starting
-- (no start time yet) is passed over, as staff_job_runs does. The message is
-- cut at 300 characters. Each row carries the job's jobid: cron.job.jobname
-- is nullable (cron.schedule with no name), and the console names such a job
-- by its jobid.
--
-- No deployed code calls this function, so the DROP only clears an earlier
-- draft of its row shape (CREATE OR REPLACE cannot change a return type).

DROP FUNCTION IF EXISTS public.staff_cron_latest_runs();

CREATE FUNCTION public.staff_cron_latest_runs()
RETURNS TABLE(jobid bigint, jobname text, schedule text, last_start timestamptz, last_status text, last_message text)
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
    SELECT j.jobid, j.jobname::text, j.schedule::text, r.start_time, r.status::text, left(r.return_message, 300)
      FROM cron.job j
      LEFT JOIN LATERAL (
            SELECT d.start_time, d.status, d.return_message
              FROM cron.job_run_details d
             WHERE d.jobid = j.jobid
               AND d.start_time IS NOT NULL
             ORDER BY d.runid DESC
             LIMIT 1
      ) r ON true
     WHERE j.active
     ORDER BY j.jobname, j.jobid;
END;
$function$;

REVOKE ALL ON FUNCTION public.staff_cron_latest_runs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_cron_latest_runs() TO service_role;
