-- =============================================================================
-- Fixture for support-view.test.sql: shops, members, staff, a stand-in for
-- auth (uid and jwt from test settings) and for storage.objects.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates roles and the auth and storage
-- schemas. run.sh loads it into a fresh database, then the migration and the
-- test.
--
-- Columns are copied from the live tables (2026-11-16). Tables carry only the
-- columns the migration and the test use.
-- =============================================================================

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb
$$;
-- The console calls start and end with the service key; staff_actor_email
-- (20261130031531) is service-role only.
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
-- app_metadata as the auth server keeps it: the console flags a viewer
-- account support_viewer (20261129211707 signs out only such accounts).
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    raw_app_meta_data jsonb
);
-- Sign-in sessions, as live: support_view_start and support_view_end end the
-- viewer's, and support_view_tenant needs the token's own (20261129211707).
CREATE TABLE auth.sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL
);
CREATE INDEX sessions_user_id_idx ON auth.sessions (user_id);

CREATE SCHEMA storage;
CREATE TABLE storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text NOT NULL,
    name text NOT NULL
);

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name text NOT NULL
);

-- Staff as live: start and end take the staff member, and the email in the
-- log, from here (20261130031531).
CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    display_name text,
    admin_role text NOT NULL DEFAULT 'support_staff',
    is_active boolean NOT NULL DEFAULT true,
    email text
);

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    email varchar NOT NULL,
    role text NOT NULL DEFAULT 'employee',
    is_active boolean DEFAULT true,
    current_tenant_id uuid,
    updated_at timestamptz DEFAULT now()
);

CREATE TABLE public.admin_push_subscriptions (
    admin_user_id uuid NOT NULL,
    endpoint text NOT NULL UNIQUE
);

-- What shield_report_wrong asks before its own checks.
CREATE FUNCTION public.require_current_tenant() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT '10000000-0000-4000-8000-000000000001'::uuid
$$;
CREATE FUNCTION public.normalize_phone_for_search(_p text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT ltrim(_p, '0') $$;

CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    admin_label text,
    actor_email text,
    tenant_id uuid,
    action text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tenant_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL,
    status text NOT NULL DEFAULT 'active'
);

CREATE TABLE public.role_permissions (
    role text NOT NULL,
    permission text NOT NULL
);

CREATE TABLE public.user_permissions (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    permission text NOT NULL,
    is_granted boolean NOT NULL
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    note text
);

-- An RPC that writes as its owner, as many app functions do.
CREATE FUNCTION public.rename_order(p_id uuid, p_note text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
    UPDATE public.orders SET note = p_note WHERE id = p_id;
$$;
