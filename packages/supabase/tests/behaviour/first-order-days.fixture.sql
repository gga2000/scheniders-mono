-- =============================================================================
-- Fixture for first-order-days.test.sql (20261225073618_first_order_days.sql,
-- loaded whole by first-order-days.migrations for its table, grants and cron
-- job).
--
-- Columns are copied from the live tenants, subscriptions, products, orders,
-- wallet, wallet_transactions, admin_activity_logs, tenant_members and
-- notifications, with only the columns the functions and the test use.
-- admin_order_facts is the live view word for word. subscription_price_iqd is
-- a stand-in: a plan's list price.
-- NEVER run this against Supabase: it creates roles, an auth stub and a cron stub.
-- =============================================================================

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

CREATE SCHEMA auth;
-- The caller the function sees (test.role); the database role is set with
-- SET LOCAL ROLE as the admin app's server connects.
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email varchar(255));
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.role() TO anon, authenticated, service_role;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
-- As live before 20261025173233: functions are open to every role unless
-- revoked, so the migration's REVOKE is what the test checks. Live, the
-- service role keeps every right on new tables and functions.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;

-- pg_cron, as far as the migration's schedule call needs it.
CREATE SCHEMA cron;
CREATE TABLE cron.job (jobname text PRIMARY KEY, schedule text NOT NULL, command text NOT NULL);
CREATE FUNCTION cron.schedule(job_name text, schedule text, command text) RETURNS bigint LANGUAGE sql AS $$
    INSERT INTO cron.job VALUES (job_name, schedule, command)
    ON CONFLICT (jobname) DO UPDATE SET schedule = excluded.schedule, command = excluded.command;
    SELECT 1::bigint;
$$;

CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise', 'internal');
CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'suspended', 'cancelled', 'limited');
CREATE TYPE public.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'cancelled', 'incomplete');
CREATE TYPE public.member_status AS ENUM ('pending', 'active', 'suspended');

CREATE SEQUENCE public.tenant_display_id_seq START 100001;

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    display_id bigint NOT NULL DEFAULT nextval('public.tenant_display_id_seq'),
    business_name text NOT NULL,
    slug text UNIQUE NOT NULL DEFAULT gen_random_uuid()::text,
    plan public.plan_tier NOT NULL DEFAULT 'starter',
    status public.tenant_status NOT NULL DEFAULT 'trial',
    restrictions jsonb NOT NULL DEFAULT '{}'::jsonb,
    is_demo boolean NOT NULL DEFAULT false,
    is_prospect boolean NOT NULL DEFAULT false,
    contact_phone text,
    trial_ends_at timestamptz,
    branding jsonb DEFAULT '{}'::jsonb,
    store_config_v2 jsonb,
    store_config_rev bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.plan_limits (
    plan public.plan_tier PRIMARY KEY,
    base_price_iqd integer
);
INSERT INTO public.plan_limits (plan, base_price_iqd) VALUES ('starter', 9000), ('growth', 25000);

CREATE FUNCTION public.subscription_price_iqd(p_tenant uuid, p_plan public.plan_tier) RETURNS integer
LANGUAGE sql STABLE AS $$ SELECT base_price_iqd FROM public.plan_limits WHERE plan = p_plan $$;

CREATE TABLE public.subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants (id),
    plan public.plan_tier NOT NULL,
    status public.subscription_status NOT NULL,
    current_period_start timestamptz NOT NULL,
    current_period_end timestamptz NOT NULL,
    pending_plan public.plan_tier,
    auto_renew boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants (id),
    balance_iqd numeric NOT NULL DEFAULT 0
);

-- With the live rule for a gift row (20261129225951_free_days_gift_rows.sql).
CREATE TABLE public.wallet_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id),
    type text NOT NULL CHECK (type IN ('topup', 'charge', 'refund', 'adjustment', 'gift')),
    amount_iqd numeric NOT NULL,
    balance_after_iqd numeric NOT NULL,
    description text,
    reference_id text,
    created_by uuid,
    gift_kind text,
    gift_days integer,
    gift_worth_iqd integer,
    gift_until timestamptz,
    created_at timestamptz DEFAULT now(),
    CONSTRAINT wallet_transactions_gift_shape CHECK (
        CASE WHEN type = 'gift' THEN
             coalesce(amount_iqd = 0 AND gift_kind IN ('trial_days', 'month_days', 'free_unlock', 'paid_month')
                      AND gift_days BETWEEN 1 AND 365 AND gift_worth_iqd >= 0 AND gift_until IS NOT NULL
                      AND reference_id LIKE 'gift:%', false)
        ELSE gift_kind IS NULL AND gift_days IS NULL AND gift_worth_iqd IS NULL AND gift_until IS NULL
        END)
);

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id),
    status text NOT NULL DEFAULT 'active',
    is_visible boolean NOT NULL DEFAULT true,
    is_archived boolean DEFAULT false,
    is_supply boolean NOT NULL DEFAULT false
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id),
    status text NOT NULL,
    price numeric NOT NULL DEFAULT 0,
    city text,
    governorate_code text,
    source text,
    is_return boolean DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    delivered_at timestamptz,
    completed_at timestamptz,
    deleted_at timestamptz,
    is_test boolean DEFAULT false,
    guide_practice boolean DEFAULT false,
    take_kind text
);

-- The live view (pg_get_viewdef, 2026-11-18).
CREATE VIEW public.admin_order_facts AS
 SELECT id,
    tenant_id,
    status,
    price,
    city,
    governorate_code,
    source,
    COALESCE(is_return, false) AS is_return,
    created_at,
    (created_at AT TIME ZONE 'Asia/Baghdad'::text) AS created_local,
    (status = ANY (ARRAY['delivered'::text, 'completed'::text])) AND NOT COALESCE(is_return, false) AS is_earned,
    (COALESCE(delivered_at, completed_at) AT TIME ZONE 'Asia/Baghdad'::text) AS earned_local
   FROM orders o
  WHERE deleted_at IS NULL AND status <> 'pending_checkout'::text AND NOT COALESCE(is_test, false) AND NOT COALESCE(guide_practice, false) AND take_kind IS NULL AND NOT (EXISTS ( SELECT 1
           FROM tenants dt
          WHERE dt.id = o.tenant_id AND dt.is_demo));

CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    admin_label text,
    actor_email text,
    tenant_id uuid,
    action text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tenant_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users (id),
    role text NOT NULL,
    joined_at timestamptz,
    status public.member_status NOT NULL DEFAULT 'active',
    UNIQUE (tenant_id, user_id)
);

-- As live (20260911190000_unified_notifications), with its checks.
CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    type text NOT NULL,
    category text NOT NULL,
    audience text NOT NULL CHECK (audience IN ('tenant', 'user')),
    recipient_id uuid REFERENCES auth.users (id) ON DELETE CASCADE,
    actor_name text,
    actor_avatar text,
    entity_type text,
    entity_id uuid,
    entity_label text,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    group_key text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT notifications_recipient_required CHECK (audience <> 'user' OR recipient_id IS NOT NULL)
);
