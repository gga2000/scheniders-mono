-- Fixture for shop-stop.test.sql: the shop window's tables (its pace is the
-- one the stop day uses), with the billing columns, types and price tables of
-- live on top. NEVER run this against Supabase; run.sh loads it.
\ir shop-window.fixture.sql

CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise', 'internal');
CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'suspended', 'cancelled', 'limited');
CREATE TYPE public.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'cancelled', 'incomplete');
ALTER TABLE public.tenants ALTER COLUMN status DROP DEFAULT, ALTER COLUMN plan DROP DEFAULT;
ALTER TABLE public.tenants
    ALTER COLUMN status TYPE public.tenant_status USING status::public.tenant_status,
    ALTER COLUMN plan TYPE public.plan_tier USING plan::public.plan_tier,
    ADD COLUMN restrictions jsonb NOT NULL DEFAULT '{}'::jsonb;

DROP TABLE public.subscriptions;
CREATE TABLE public.subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    plan public.plan_tier NOT NULL,
    status public.subscription_status NOT NULL,
    current_period_start timestamptz NOT NULL,
    current_period_end timestamptz NOT NULL,
    pending_plan public.plan_tier,
    auto_renew boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.plan_limits (
    plan public.plan_tier PRIMARY KEY,
    base_price_iqd integer NOT NULL,
    extra_member_price_iqd integer,
    pos_branch_price_iqd integer,
    extra_brand_price_iqd integer
);
CREATE TABLE public.plan_price_history (
    id bigserial PRIMARY KEY,
    plan public.plan_tier NOT NULL,
    base_price_iqd integer NOT NULL,
    valid_from timestamptz NOT NULL
);
CREATE TABLE public.tenant_addons (tenant_id uuid NOT NULL, kind text NOT NULL, quantity integer NOT NULL, PRIMARY KEY (tenant_id, kind));
