-- Fixture for cron-latest-runs.test.sql: a pg_cron stand-in with the columns
-- of cron.job and cron.job_run_details that staff_cron_latest_runs reads
-- (live, 2026-11-30), owned by the superuser as live, so only a security
-- definer function can read them for the service role. auth.role() is the
-- live body (pg_get_functiondef, 2026-11-30): the role claim of the request's
-- JWT, NULL in a session with none.
--
-- NEVER run this against Supabase: it creates the cron and auth schemas.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  select
  coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;

CREATE SCHEMA cron;
CREATE TABLE cron.job (
    jobid bigint PRIMARY KEY,
    jobname text UNIQUE,
    schedule text NOT NULL,
    command text NOT NULL,
    active boolean NOT NULL DEFAULT true
);
CREATE TABLE cron.job_run_details (
    runid bigint PRIMARY KEY,
    jobid bigint NOT NULL,
    status text,
    return_message text,
    start_time timestamptz
);
