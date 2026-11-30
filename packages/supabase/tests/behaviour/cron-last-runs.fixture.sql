-- Fixture for cron-last-runs.test.sql: the roles' schema grant and the auth
-- stub the two functions read (auth.role() is the live body: the role claim of
-- the request's JWT, NULL in a session with none).
--
-- NEVER run this against Supabase: it creates the auth schema.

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
