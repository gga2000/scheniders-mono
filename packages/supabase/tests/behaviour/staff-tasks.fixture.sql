-- =============================================================================
-- Fixture for staff-tasks.test.sql (My work round 2: tasks from Ali).
--
-- NEVER run this against Supabase: it creates roles and stand-ins. run.sh
-- loads it into a fresh database, then the migration and the test.
-- Columns are copied from the live tables (2026-12-16), only those the
-- functions and the test use. net.http_post records each alert in
-- test_alerts instead of sending it.
-- =============================================================================

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name text NOT NULL,
    display_id bigint UNIQUE
);

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    display_name text,
    email text
);

CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    actor_email text,
    tenant_id uuid REFERENCES public.tenants (id) ON DELETE SET NULL,
    action text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.admin_push_subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid NOT NULL,
    endpoint text NOT NULL
);

CREATE TABLE public.chat_push_config (id integer PRIMARY KEY, staff_function_url text, edge_secret text);
INSERT INTO public.chat_push_config VALUES (1, 'https://push.example.test/send-staff-push', 'test-secret');

CREATE TABLE public.test_alerts (body jsonb NOT NULL);
GRANT ALL ON public.test_alerts TO service_role;
CREATE SCHEMA net;
GRANT USAGE ON SCHEMA net TO service_role;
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

-- Ali (super admin), Noor (support, has a phone), Karrar (support, no phone),
-- Old (switched off), and one shop.
INSERT INTO public.admin_users (user_id, admin_role, is_active, display_name, email) VALUES
    ('a0000000-0000-4000-8000-000000000001', 'super_admin', true, 'Ali', 'ali@example.test'),
    ('a0000000-0000-4000-8000-000000000002', 'support_staff', true, 'Noor', 'noor@example.test'),
    ('a0000000-0000-4000-8000-000000000003', 'support_staff', true, NULL, 'karrar@example.test'),
    ('a0000000-0000-4000-8000-000000000004', 'support_staff', false, 'Old', 'old@example.test');
INSERT INTO public.admin_push_subscriptions (admin_user_id, endpoint) VALUES
    ('a0000000-0000-4000-8000-000000000002', 'https://push.example.test/noor');
INSERT INTO public.tenants (id, business_name, display_id) VALUES
    ('b0000000-0000-4000-8000-000000000001', 'Rose perfumes', 100171);
