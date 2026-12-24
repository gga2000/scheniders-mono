-- =============================================================================
-- Fixture for subscription-desk.test.sql: the staff-list-filters fixture
-- (shops, subscriptions, wallet, orders, wallet lines) plus what the
-- Subscriptions view reads on top: renewal switch, waiting plan, plan prices,
-- the shop's named staff member and their calls.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates roles and tables. run.sh loads
-- it into a fresh database, then the migrations and the test.
--
-- Column names, types and nullability are copied from the live project
-- (information_schema, 2026-12-13). Tables carry only the columns the
-- functions and the test use.
-- =============================================================================

\ir staff-list-filters.fixture.sql


ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS contact_phone text;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS contact_email text;

ALTER TABLE public.subscriptions ADD COLUMN auto_renew boolean NOT NULL DEFAULT true;
ALTER TABLE public.subscriptions ADD COLUMN pending_plan public.plan_tier;

CREATE TABLE public.plan_limits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan public.plan_tier NOT NULL UNIQUE,
    base_price_iqd integer NOT NULL
);
INSERT INTO public.plan_limits (plan, base_price_iqd) VALUES
    ('starter', 9000), ('growth', 25000), ('professional', 89000), ('enterprise', 100000), ('internal', 0);

-- What the cards say of each shop on top (20261214195339): logo, lock allowance,
-- products, Prime link and the last sign-in of anyone in the shop.
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS branding jsonb DEFAULT '{}'::jsonb;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS lock_orders_left integer;
ALTER TABLE public.plan_limits ADD COLUMN lock_order_allowance integer NOT NULL DEFAULT 50;

-- Add-ons and their prices: what a month costs on top of the plan.
ALTER TABLE public.plan_limits ADD COLUMN extra_member_price_iqd integer;
ALTER TABLE public.plan_limits ADD COLUMN pos_branch_price_iqd integer;
ALTER TABLE public.plan_limits ADD COLUMN extra_brand_price_iqd integer;
UPDATE public.plan_limits SET extra_member_price_iqd = 5000, pos_branch_price_iqd = 15000 WHERE plan IN ('growth', 'professional');
CREATE TABLE public.tenant_addons (
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    kind text NOT NULL,
    quantity integer NOT NULL,
    PRIMARY KEY (tenant_id, kind)
);

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    is_archived boolean DEFAULT false
);

CREATE TABLE public.prime_connections (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants (id) ON DELETE CASCADE,
    is_active boolean NOT NULL DEFAULT true
);

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
    id uuid PRIMARY KEY,
    last_sign_in_at timestamptz
);

CREATE TABLE public.support_shop_owners (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants (id) ON DELETE CASCADE,
    admin_id uuid NOT NULL,
    assigned_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.support_calls (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    admin_id uuid NOT NULL,
    admin_name text NOT NULL,
    outcome text NOT NULL,
    note text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Stand-in so the migration's functions can be created; run.sh puts the real
-- definition (named in subscription-desk.functions) on top before the test.
CREATE FUNCTION public.tenant_effective_status(_status public.tenant_status, _restrictions jsonb)
RETURNS public.tenant_status
LANGUAGE sql IMMUTABLE
AS $$ SELECT _status $$;

-- The console calls as the service role. As on the live project it may read
-- every table and view in public and may enter the auth schema, but it has no
-- right on auth.users: a function that reads it directly fails for the console.
GRANT USAGE ON SCHEMA public, auth TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
