-- Throwaway Postgres 16 database shaped like the live objects the paid custom
-- WhatsApp messages touch (20261126142528_custom_whatsapp_templates.sql and
-- 20261129190805_custom_whatsapp_take_down_and_link_fold.sql, applied whole
-- by custom-whatsapp.migrations): shops, staff, notifications and delivery
-- receipts. Columns copied from the live project (information_schema,
-- 2026-11-29); tables carry only what the functions read. auth.role(),
-- auth.uid(), get_user_tenant_ids, is_tenant_admin, tenant_is_demo and the
-- wallet calls are stubs set per test: the wallet ones record each call.
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

-- As live: Supabase gives new functions to the API roles unless revoked.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE TABLE auth.users (id uuid PRIMARY KEY);

CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise', 'internal');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    plan public.plan_tier NOT NULL DEFAULT 'starter',
    display_id bigint,
    business_name text NOT NULL DEFAULT 'Shop'
);

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    display_name text,
    email text
);

CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    category text NOT NULL,
    audience text NOT NULL CHECK (audience IN ('tenant', 'user')),
    recipient_id uuid,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    group_key text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 20261116052907_fermi_whatsapp_trial_cap.sql: one row per delivered message.
CREATE TABLE public.whatsapp_message_charges (
    interakt_message_id text PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    order_id text,
    template_name text,
    category text NOT NULL CHECK (category IN ('utility', 'marketing')),
    charged_iqd integer NOT NULL DEFAULT 0 CHECK (charged_iqd >= 0),
    paid_by text NOT NULL CHECK (paid_by IN ('shop', 'trial', 'internal', 'unpaid')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;
CREATE FUNCTION public.is_tenant_admin(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id = nullif(current_setting('test.admin_of', true), '')::uuid
$$;
CREATE FUNCTION public.tenant_is_demo(_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT false
$$;

CREATE TABLE public.wallet_calls (
    n bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind text NOT NULL,
    tenant_id uuid NOT NULL,
    amount numeric NOT NULL,
    reference text NOT NULL
);
CREATE FUNCTION public.charge_wallet_core(_tenant_id uuid, _amount numeric, _description text, _reference text)
RETURNS jsonb LANGUAGE sql AS $$
    INSERT INTO public.wallet_calls (kind, tenant_id, amount, reference) VALUES ('charge', _tenant_id, _amount, _reference);
    SELECT jsonb_build_object('success', true);
$$;
CREATE FUNCTION public.refund_wallet_charge_core(_tenant_id uuid, _amount numeric, _description text, _reference text)
RETURNS jsonb LANGUAGE sql AS $$
    INSERT INTO public.wallet_calls (kind, tenant_id, amount, reference) VALUES ('refund', _tenant_id, _amount, _reference);
    SELECT jsonb_build_object('success', true);
$$;
CREATE TABLE public.wallet (tenant_id uuid PRIMARY KEY, balance_iqd numeric NOT NULL DEFAULT 0);
