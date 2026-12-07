-- Throwaway Postgres 16 database shaped like the live objects the push round 2
-- gate (notify_device_on) and the phone dispatcher (dispatch_app_alert) read
-- (columns copied from the live project, 2026-12-07; only what they read).
-- net.http_post records each alert in test_alerts instead of sending it.
-- NEVER run this against Supabase: it creates roles and a net stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    display_name character varying,
    is_active boolean DEFAULT true
);

CREATE TABLE public.tenant_members (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'active'
);

CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    category text NOT NULL,
    audience text NOT NULL DEFAULT 'tenant',
    recipient_id uuid,
    actor_name text,
    entity_type text,
    entity_id uuid,
    entity_label text,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    priority text NOT NULL DEFAULT 'normal'
);

CREATE TABLE public.notification_prefs (
    user_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    category text NOT NULL,
    in_app boolean NOT NULL DEFAULT true,
    push boolean NOT NULL DEFAULT true,
    sound boolean NOT NULL DEFAULT true,
    phone boolean,
    PRIMARY KEY (user_id, tenant_id, category)
);

CREATE TABLE public.notification_settings (
    user_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    quiet_hours_enabled boolean NOT NULL DEFAULT false,
    quiet_start smallint NOT NULL DEFAULT 1320,
    quiet_end smallint NOT NULL DEFAULT 420,
    time_zone text NOT NULL DEFAULT 'Asia/Baghdad'
);

CREATE TABLE public.chat_user_status (user_id uuid PRIMARY KEY, dnd boolean NOT NULL DEFAULT false);

CREATE TABLE public.notification_mutes (
    user_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    tenant_id uuid NOT NULL
);

CREATE TABLE public.app_devices (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    fcm_token text,
    alerts_on boolean NOT NULL DEFAULT true
);

CREATE TABLE public.chat_push_config (id integer PRIMARY KEY, app_function_url text, edge_secret text);
INSERT INTO public.chat_push_config VALUES (1, 'https://push.example.test/send-app-alert', 'test-secret');

-- Wallet lines go only to people who may see money: the second admin may not.
CREATE FUNCTION public.member_has_permission(p_tenant_id uuid, p_user_id uuid, p_permission text)
RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT p_user_id <> '22000000-0000-4000-8000-000000000003' $$;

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

-- The phone trigger as live; its function is the newest definition.
CREATE FUNCTION public.dispatch_app_alert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_dispatch_app_alert
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.dispatch_app_alert();
