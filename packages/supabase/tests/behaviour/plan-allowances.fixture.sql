-- Throwaway Postgres 16 database shaped like the live objects Start's monthly
-- allowances touch (plans phase 2, round 5): tenants, plan_limits,
-- plan_features, delivery_imports and the team tables the migration replaces
-- functions for. Columns copied from the live project (2026-12-12); tables
-- carry only what the functions read. auth.role() and get_user_tenant_ids
-- are stubs set per test.
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise', 'internal');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    plan public.plan_tier NOT NULL,
    status text NOT NULL DEFAULT 'active',
    is_demo boolean NOT NULL DEFAULT false
);

CREATE TABLE public.plan_limits (
    plan public.plan_tier PRIMARY KEY,
    max_team_members integer NOT NULL
);
INSERT INTO public.plan_limits (plan, max_team_members) VALUES
    ('starter', 1), ('growth', 3), ('professional', 8), ('enterprise', -1), ('internal', -1);

CREATE TABLE public.plan_features (
    feature_key text PRIMARY KEY,
    min_plan public.plan_tier NOT NULL
);

CREATE TABLE public.delivery_imports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
    receipt_number text,
    status text DEFAULT 'pending',
    created_at timestamptz DEFAULT now()
);

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    email character varying NOT NULL,
    is_active boolean DEFAULT true,
    updated_at timestamptz
);
CREATE TABLE public.tenant_members (
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'active'
);
CREATE TABLE public.team_invites (
    tenant_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;
