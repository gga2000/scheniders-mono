-- Throwaway Postgres 16 database for what a signed-in browser may change on an
-- order (orders_guard_client_columns). Only the columns the guard reads.
-- NEVER run this against Supabase: it creates an auth stub.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.has_tenant_permission(uuid, text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
GRANT USAGE ON SCHEMA auth TO authenticated, service_role;
CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, display_name text, avatar_url text);
CREATE TABLE public.orders (
    id integer PRIMARY KEY,
    tenant_id uuid NOT NULL,
    status text NOT NULL,
    price numeric,
    net_profit numeric,
    deleted_at timestamptz,
    is_test boolean DEFAULT false,
    is_return boolean DEFAULT false,
    original_order_id uuid,
    take_kind text,
    risk_metadata jsonb,
    last_status_changed_by_name text,
    last_status_changed_by_avatar text,
    last_followup_by_name text,
    last_followup_by_avatar text
);
GRANT SELECT, UPDATE ON public.orders TO authenticated, service_role;
