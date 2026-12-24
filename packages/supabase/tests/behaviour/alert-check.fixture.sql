-- Throwaway database shaped like what alert_delivery_problems reads (columns
-- copied from the live project, 2026-12-24; only what it reads).
-- NEVER run this against Supabase: it creates a net stub.

CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, display_name character varying, is_active boolean DEFAULT true);
CREATE TABLE public.tenant_members (tenant_id uuid NOT NULL, user_id uuid NOT NULL, status text NOT NULL DEFAULT 'active');
CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    category text NOT NULL DEFAULT 'orders',
    audience text NOT NULL DEFAULT 'tenant',
    actor_name text,
    entity_type text,
    entity_id uuid,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.notification_prefs (
    user_id uuid NOT NULL, tenant_id uuid NOT NULL, category text NOT NULL,
    push boolean NOT NULL DEFAULT true, phone boolean,
    PRIMARY KEY (user_id, tenant_id, category)
);
CREATE TABLE public.notification_settings (
    user_id uuid NOT NULL, tenant_id uuid NOT NULL,
    quiet_hours_enabled boolean NOT NULL DEFAULT false,
    quiet_start smallint NOT NULL DEFAULT 1320, quiet_end smallint NOT NULL DEFAULT 420,
    time_zone text NOT NULL DEFAULT 'Asia/Baghdad'
);
CREATE TABLE public.chat_user_status (user_id uuid PRIMARY KEY, dnd boolean NOT NULL DEFAULT false);
CREATE TABLE public.notification_mutes (user_id uuid NOT NULL, entity_type text NOT NULL, entity_id uuid NOT NULL);
CREATE TABLE public.app_devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, tenant_id uuid NOT NULL,
    fcm_token text, alerts_on boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.chat_push_subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, tenant_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.notification_deliveries (
    id bigserial PRIMARY KEY, notification_id uuid, tenant_id uuid, user_id uuid,
    channel text NOT NULL, status text NOT NULL, detail text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE SCHEMA net;
CREATE TABLE net._http_response (
    id bigint, status_code integer, content_type text, headers jsonb, content text,
    timed_out boolean, error_msg text, created timestamptz NOT NULL DEFAULT now()
);

-- The migration calls the gate; its newest definition goes on top (alert-check.functions).
CREATE FUNCTION public.notify_device_on(p_user_id uuid, p_tenant_id uuid, p_switch text, p_device text)
RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT NULL::boolean $$;
