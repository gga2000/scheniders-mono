-- Throwaway Postgres 16 database shaped like the live objects the team
-- notification trigger touches (Fermi C15): tenants, user_profiles,
-- tenant_members, team_invites and notifications (columns copied from the
-- live project, 2026-11-29; only what the functions under test read and
-- write), the live trigger on tenant_members, and the live push trigger on
-- notifications with what dispatch_notification reads. auth.uid() and
-- auth.role() are stubs set per test; net.http_post records each push it is
-- asked to send in test_pushes instead of sending it.
-- NEVER run this against Supabase: it creates roles, an auth stub and a net stub.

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
-- Empty: the service role's key, which carries no user (accept_team_invite, create-user).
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

CREATE TABLE public.team_invites (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    email text,
    role text NOT NULL DEFAULT 'employee',
    display_name text,
    status text NOT NULL DEFAULT 'pending',
    invited_by uuid REFERENCES public.user_profiles(id),
    accepted_user_id uuid REFERENCES public.user_profiles(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    accepted_at timestamptz,
    phone text,
    token_hash text,
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days')
);

-- push_rings (inside dispatch_notification) looks for a Prime parcel.
CREATE TABLE public.prime_shipments (order_id uuid NOT NULL, shipment_status text);

-- What dispatch_notification reads to pick who gets a phone push.
CREATE TABLE public.chat_push_config (
    id integer PRIMARY KEY,
    order_function_url text,
    edge_secret text
);
INSERT INTO public.chat_push_config (id, order_function_url, edge_secret)
VALUES (1, 'https://push.example.test/send-order-push', 'test-secret');

CREATE TABLE public.chat_push_subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    tenant_id uuid,
    endpoint text NOT NULL DEFAULT 'https://push.example.test/endpoint'
);

CREATE TABLE public.notification_mutes (
    user_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    tenant_id uuid NOT NULL
);

-- Every member may see every category and has push on: only the "never push
-- someone their own action" rule decides here.
CREATE FUNCTION public.member_has_permission(p_tenant_id uuid, p_user_id uuid, p_permission text)
RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION public.notify_device_on(p_user_id uuid, p_tenant_id uuid, p_switch text, p_device text)
RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;

-- pg_net's http_post, recording the push it was asked to send.
CREATE TABLE public.test_pushes (body jsonb NOT NULL);
CREATE SCHEMA net;
CREATE FUNCTION net.http_post(
    url text,
    body jsonb DEFAULT '{}'::jsonb,
    params jsonb DEFAULT '{}'::jsonb,
    headers jsonb DEFAULT '{}'::jsonb,
    timeout_milliseconds integer DEFAULT 5000
) RETURNS bigint LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.test_pushes (body) VALUES (body);
    RETURN 1;
END;
$$;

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

-- The push trigger as live; its function is the newest definition too.
CREATE FUNCTION public.dispatch_notification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_dispatch_notification
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.dispatch_notification();
