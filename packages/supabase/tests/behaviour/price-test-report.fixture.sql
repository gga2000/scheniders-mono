-- Throwaway Postgres database for the price test report's fee (money audit
-- round 1, PG-18): the tables the price test migration, its report and
-- plan_order_fee read, with only the columns they use.
-- NEVER run this against Supabase.

CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'service_role'::text $$;
CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise');
CREATE TABLE public.tenants (id uuid PRIMARY KEY, plan public.plan_tier NOT NULL);
CREATE TABLE public.products (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, cost numeric);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    status text NOT NULL,
    source text,
    items jsonb,
    price numeric,
    delivery_fee numeric,
    abandoned_cart_order_id uuid,
    is_test boolean DEFAULT false,
    deleted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.prime_shipments (order_id uuid, tenant_id uuid, shipment_charge integer);
CREATE TABLE public.plan_limits (plan public.plan_tier PRIMARY KEY, order_price_iqd numeric);
CREATE TABLE public.plan_price_history (id bigserial PRIMARY KEY, plan public.plan_tier, order_price_iqd integer, valid_from timestamptz);
CREATE TABLE public.subscriptions (
    tenant_id uuid, status text, current_period_start timestamptz, current_period_end timestamptz, created_at timestamptz DEFAULT now()
);
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid WHERE false $$;
CREATE FUNCTION public.has_tenant_permission(uuid, text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
-- refresh_tenant_public_stats is in the same migration; it is only created here.

-- The plan's lock has its own suite (plan-server-lock); this shop's plan opens price tests.
CREATE FUNCTION public.require_plan_feature(p_tenant_id uuid, VARIADIC p_keys text[]) RETURNS void LANGUAGE sql STABLE AS $$ SELECT $$;
