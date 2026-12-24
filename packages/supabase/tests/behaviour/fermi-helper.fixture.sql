-- Throwaway Postgres 16 database for Fermi's helper
-- (20261224151207_fermi_helper.sql): roles, tenants and plan_limits with only
-- the columns its functions read, copied from the live shape (2026-12-24).
-- NEVER run this against Supabase: it creates roles.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise', 'internal');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    plan public.plan_tier NOT NULL,
    status text NOT NULL DEFAULT 'active',
    is_demo boolean NOT NULL DEFAULT false
);
CREATE TABLE public.plan_limits (plan public.plan_tier PRIMARY KEY);
GRANT SELECT ON public.tenants, public.plan_limits TO service_role;

INSERT INTO public.plan_limits (plan) VALUES ('starter'), ('growth'), ('professional'), ('enterprise'), ('internal');
INSERT INTO public.tenants (id, plan, status) VALUES
    ('00000000-0000-4000-8000-0000000000a1', 'starter', 'active'),
    ('00000000-0000-4000-8000-0000000000a2', 'starter', 'trial'),
    ('00000000-0000-4000-8000-0000000000a3', 'professional', 'active');

-- Stand-ins until run.sh puts the newest definitions on top: the migration's
-- SQL function is checked against them when it is created.
CREATE FUNCTION public.tenant_effective_plan(p_tenant_id uuid) RETURNS public.plan_tier LANGUAGE sql STABLE AS $$ SELECT NULL::public.plan_tier $$;
CREATE FUNCTION public.plan_month_start() RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT now() $$;
