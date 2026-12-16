-- Throwaway Postgres 16 database for the plans and prices page (admin app
-- package 6, 20261216060100_plan_control): the money-check database (shops,
-- plans, orders, wallet and ledger, subscriptions, the fee trigger's
-- functions) plus what the page reads and writes: the tool switches, the
-- staff list, products, the trial clock and the plan a shop picked.
-- plan-control.migrations loads 20261216060100_plan_control whole, so its
-- tables, constraints, grants and the price-history seed are the ones under
-- test. Columns copied from the live project (information_schema, 2026-12-16).
-- NEVER run this against Supabase: it creates roles and an auth stub.

\ir money-check.fixture.sql

-- The test user (merchant side): auth.uid() reads test.uid.
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

ALTER TABLE public.tenants ADD COLUMN trial_ends_at timestamptz;
ALTER TABLE public.subscriptions ADD COLUMN pending_plan public.plan_tier;
ALTER TABLE public.plan_limits
    ADD COLUMN max_team_members integer NOT NULL DEFAULT -1,
    ADD COLUMN max_products integer NOT NULL DEFAULT -1,
    ADD COLUMN monthly_screenshot_reads integer,
    ADD COLUMN monthly_prime_statements integer,
    ADD COLUMN recommended boolean NOT NULL DEFAULT false,
    ADD COLUMN sort_order integer NOT NULL DEFAULT 0,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE public.plan_features (
    feature_key text PRIMARY KEY,
    min_plan public.plan_tier NOT NULL CHECK (min_plan::text IN ('starter', 'growth', 'professional')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    display_name text,
    email text
);

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    is_archived boolean DEFAULT false,
    is_supply boolean NOT NULL DEFAULT false
);

-- Who belongs to which shop (merchant side), as get_user_tenant_ids reads it.
CREATE TABLE public.tenant_members (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL DEFAULT 'admin',
    status text NOT NULL DEFAULT 'active'
);

-- Live definitions (20261210234119_plan_features), copied because that
-- migration also seeds and gates other tables this database does not hold.
CREATE FUNCTION public.plan_rank(p_plan public.plan_tier) RETURNS integer
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE p_plan::text WHEN 'starter' THEN 1 WHEN 'growth' THEN 2 WHEN 'professional' THEN 3 ELSE 4 END;
$$;
CREATE FUNCTION public.tenant_effective_plan(p_tenant_id uuid) RETURNS public.plan_tier
LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT CASE
               WHEN t.is_demo THEN 'internal'::public.plan_tier
               WHEN t.status::text = 'trial' AND t.plan::text = 'starter' THEN 'growth'::public.plan_tier
               ELSE t.plan
           END
      FROM public.tenants t WHERE t.id = p_tenant_id;
$$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT tm.tenant_id FROM public.tenant_members tm WHERE tm.user_id = auth.uid() AND tm.status = 'active';
$$;
-- Members holding a seat (live: active, not paused); enough for "over the new limit".
CREATE FUNCTION public.team_seats_used(_tenant_id uuid, _except_user uuid DEFAULT NULL) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT count(*)::integer FROM public.tenant_members tm
     WHERE tm.tenant_id = _tenant_id AND tm.status = 'active'
       AND (_except_user IS NULL OR tm.user_id <> _except_user);
$$;

-- As live: the API roles are granted on every table; row security keeps
-- the merchant roles out of the new ones.
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION auth.role(), auth.uid() TO anon, authenticated, service_role;
