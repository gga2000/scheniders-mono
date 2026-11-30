-- Throwaway Postgres database shaped like the live objects the "admin needs
-- the app's say-so" trigger touches (security review round 3, R3-01):
-- tenants, user_profiles and tenant_members (columns copied from the live
-- project, 2026-11-30; only what the trigger reads), with auth.uid() and
-- auth.role() as stubs set per check. team_admin_grants and the trigger come
-- from the migrations themselves (team-admin-grant.migrations).
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
-- Empty: no JWT at all (a migration, the SQL editor, cron).
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.role', true), '')
$$;

CREATE TYPE public.member_status AS ENUM ('pending', 'active', 'suspended');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    business_name text NOT NULL
);

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    email character varying NOT NULL,
    display_name character varying,
    role text,
    is_active boolean DEFAULT true,
    current_tenant_id uuid
);

CREATE TABLE public.tenant_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    role text NOT NULL DEFAULT 'employee' CHECK (role IN ('admin', 'employee', 'viewer')),
    invited_by uuid REFERENCES public.user_profiles(id),
    invited_at timestamptz NOT NULL DEFAULT now(),
    joined_at timestamptz,
    status public.member_status NOT NULL DEFAULT 'active',
    UNIQUE (tenant_id, user_id)
);
