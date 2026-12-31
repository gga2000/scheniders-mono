-- =============================================================================
-- Fixture for staff-signup-alert.test.sql (sign-up alerts for the staff phone
-- app).
--
-- NEVER run this against Supabase: it creates roles and stand-ins. run.sh
-- loads it into a fresh database, then the migration and the test.
-- Columns are copied from the live tables (2026-12-31), only those the trigger
-- and the test use. net.http_post records each alert in test_alerts instead of
-- sending it.
-- =============================================================================

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    display_id bigint,
    business_name text NOT NULL,
    business_types text[] NOT NULL DEFAULT '{}',
    city text,
    signup_source text,
    is_demo boolean NOT NULL DEFAULT false,
    is_prospect boolean DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tenant_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL
);

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.admin_push_subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid NOT NULL,
    endpoint text NOT NULL
);

CREATE TABLE public.chat_push_config (id integer PRIMARY KEY, staff_function_url text, edge_secret text);
INSERT INTO public.chat_push_config VALUES (1, 'https://push.example.test/send-staff-push', 'test-secret');

CREATE TABLE public.test_alerts (body jsonb NOT NULL);
CREATE SCHEMA net;
CREATE FUNCTION net.http_post(
    url text,
    body jsonb DEFAULT '{}'::jsonb,
    params jsonb DEFAULT '{}'::jsonb,
    headers jsonb DEFAULT '{}'::jsonb,
    timeout_milliseconds integer DEFAULT 5000
) RETURNS bigint LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.test_alerts (body) VALUES (body);
    RETURN 1;
END;
$$;
