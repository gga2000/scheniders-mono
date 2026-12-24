-- Throwaway tables for day-brief.test.sql, with the live columns the day
-- brief reads. Membership and the money right are stand-ins the test sets.
-- NEVER run this against Supabase: it creates an auth schema and stubs.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.test_members (tenant_id uuid, user_id uuid, money boolean);

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT tenant_id FROM public.test_members WHERE user_id = auth.uid()
$$;
CREATE FUNCTION public.can_view_dashboard_money(p_tenant_id uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT EXISTS (SELECT 1 FROM public.test_members WHERE tenant_id = p_tenant_id AND user_id = auth.uid() AND money)
$$;

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'new',
    price numeric NOT NULL DEFAULT 10000,
    created_at timestamptz NOT NULL,
    delivered_at timestamptz,
    completed_at timestamptz,
    deleted_at timestamptz,
    is_archived boolean DEFAULT false,
    is_return boolean DEFAULT false,
    is_test boolean DEFAULT false,
    guide_practice boolean NOT NULL DEFAULT false,
    take_kind text
);

CREATE TABLE public.prime_shipments (
    order_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    step_code text,
    shipment_status text,
    cancelled_at timestamptz,
    resent_at timestamptz,
    status_changed_at timestamptz
);

GRANT SELECT ON public.tenants, public.orders, public.prime_shipments TO service_role;
