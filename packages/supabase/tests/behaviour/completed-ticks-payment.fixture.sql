-- Throwaway Postgres database shaped like the live objects
-- 20261225160500_completed_ticks_the_payment.sql reads, as live on 25 Dec 2026.
-- NEVER run this against Supabase: it creates roles and an auth schema.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, is_demo boolean NOT NULL DEFAULT false);
CREATE TABLE public.prime_connections (tenant_id uuid PRIMARY KEY, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.app_settings (tenant_id uuid NOT NULL, key text NOT NULL, value jsonb, PRIMARY KEY (tenant_id, key));
CREATE TABLE public.orders (
    id text PRIMARY KEY,
    tenant_id uuid NOT NULL,
    status text NOT NULL,
    is_return boolean DEFAULT false,
    take_kind text,
    completed_at timestamptz,
    is_reviewed boolean DEFAULT false,
    reviewed_at timestamptz,
    reviewed_by uuid
);
-- Staff change orders and read none of the three tables the rule looks at.
GRANT SELECT, INSERT, UPDATE ON public.orders TO authenticated, service_role;
