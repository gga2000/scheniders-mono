-- Throwaway Postgres 16 database shaped like the live objects that
-- team_last_sign_ins reads (new-merchant test C9, 20261129192437): tenants,
-- user_profiles, tenant_members and auth.users. Columns copied from the live
-- project (information_schema, 2026-11-29); tables carry only what the
-- functions read, plus a password column to show it is never returned.
-- auth.uid() is a stub set per test; is_tenant_admin is the shipped one.
-- NEVER run this against Supabase: it creates roles and an auth schema.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    email character varying,
    encrypted_password character varying,
    last_sign_in_at timestamptz
);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

CREATE TYPE public.member_status AS ENUM ('pending', 'active', 'suspended');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY
);
CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    email character varying NOT NULL,
    is_active boolean DEFAULT true,
    last_login_at timestamptz
);
CREATE TABLE public.tenant_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    role text NOT NULL DEFAULT 'employee',
    status public.member_status NOT NULL DEFAULT 'active',
    UNIQUE (tenant_id, user_id)
);
