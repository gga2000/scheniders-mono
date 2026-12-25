-- Fixture for plan-server-lock.test.sql: the plan tables, the tables whose
-- new rows need a plan, and what the paid reports read, as live. auth.role(),
-- the caller's shop and rights are stubs set per check.
-- NEVER run this against Supabase.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;

CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.role', true), '') $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '00000000-0000-0000-0000-0000000000aa'::uuid $$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT m::uuid FROM nullif(current_setting('test.shop', true), '') m WHERE m IS NOT NULL
$$;
CREATE FUNCTION public.require_current_tenant() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT current_setting('test.shop')::uuid $$;
CREATE FUNCTION public.is_tenant_admin(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_permission <> 'system.financials.view' OR coalesce(current_setting('test.money', true), '') <> 'off'
$$;
CREATE FUNCTION public.can_see_product_cost(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;

CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise', 'internal');
CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    plan public.plan_tier,
    status text NOT NULL DEFAULT 'active',
    is_demo boolean NOT NULL DEFAULT false,
    business_name text,
    store_config_v2 jsonb
);
CREATE TABLE public.plan_features (feature_key text PRIMARY KEY, min_plan public.plan_tier NOT NULL);
INSERT INTO public.plan_features VALUES
    ('team.activity', 'growth'), ('team.performance', 'professional'), ('analytics.pro', 'professional'),
    ('offers', 'growth'), ('price.tests', 'professional'), ('stock.pro', 'professional'), ('team.chat', 'growth'),
    ('expenses.pro', 'growth'), ('store.growth', 'growth'), ('store.versions', 'professional'), ('loyalty.referrals', 'professional');
CREATE TABLE public.shop_feature_overrides (
    tenant_id uuid, feature_key text, is_on boolean, starts_at timestamptz, ends_at timestamptz, closed_at timestamptz
);
CREATE TABLE public.admin_settings (key text PRIMARY KEY, value jsonb NOT NULL DEFAULT '{}', updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE public.team_goals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL);
CREATE TABLE public.purchase_orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, status text DEFAULT 'draft');
CREATE TABLE public.chat_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, body text, is_system boolean NOT NULL DEFAULT false);
CREATE TABLE public.expenses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, amount numeric, is_recurring boolean DEFAULT false);

CREATE TABLE public.activity_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, user_id uuid, user_email text, action text, created_at timestamptz DEFAULT now());
CREATE TABLE public.price_tests (id uuid PRIMARY KEY, tenant_id uuid);
CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, role text);
CREATE TABLE public.tenant_members (tenant_id uuid, user_id uuid, status text);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, status text, price numeric, is_archived boolean DEFAULT false,
    created_at timestamptz DEFAULT now(), delivered_at timestamptz, completed_at timestamptz, deleted_at timestamptz,
    is_test boolean DEFAULT false, take_kind text
);
GRANT SELECT ON public.orders, public.user_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.team_goals, public.purchase_orders, public.chat_messages, public.expenses, public.tenants TO authenticated;

-- The migration names it; the real one (plan-server-lock.functions) replaces this.
CREATE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_key text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
