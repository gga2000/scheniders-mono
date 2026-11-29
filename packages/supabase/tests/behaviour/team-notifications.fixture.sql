-- Throwaway Postgres 16 database shaped like the live objects the team
-- notification trigger touches (Fermi C15): tenants, user_profiles,
-- tenant_members and notifications (columns copied from the live project,
-- 2026-11-29; only what the trigger reads and writes), and the live trigger
-- on tenant_members. auth.uid() is a stub set per test.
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

CREATE TYPE public.member_status AS ENUM ('pending', 'active', 'suspended');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    business_name text NOT NULL
);

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    email character varying NOT NULL,
    display_name character varying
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

CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    category text NOT NULL,
    audience text NOT NULL,
    recipient_id uuid,
    actor_name text,
    actor_avatar text,
    entity_type text,
    entity_id uuid,
    entity_label text,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    priority text NOT NULL DEFAULT 'normal',
    group_key text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- The trigger as live (20260912100000). The function body is replaced by its
-- newest definition before the tests run, as a migration replaces it live.
CREATE FUNCTION public.log_team_notification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_log_team_notification
AFTER INSERT OR UPDATE ON public.tenant_members
FOR EACH ROW EXECUTE FUNCTION public.log_team_notification();
