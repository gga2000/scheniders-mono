-- Throwaway Postgres 16 database shaped like the live objects the money
-- check reads (fee audit F-02, admin_money_check): shops, plans, orders, the
-- wallet and its rows, subscriptions, staff log, leads, message fees,
-- transfer requests and card payments. Columns copied from the live project
-- (information_schema, 2026-11-29); tables carry only what the functions read.
-- The wallet's rows are as live before 20261129225951_free_days_gift_rows,
-- which money-check.migrations loads whole to add the gift rows.
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE TABLE auth.users (id uuid PRIMARY KEY);

CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise', 'internal');
CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'suspended', 'cancelled', 'limited');
CREATE TYPE public.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'cancelled', 'incomplete');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    display_id bigint,
    business_name text,
    plan public.plan_tier NOT NULL,
    status public.tenant_status NOT NULL,
    restrictions jsonb NOT NULL DEFAULT '{}'::jsonb,
    is_demo boolean NOT NULL DEFAULT false,
    is_prospect boolean NOT NULL DEFAULT false
);

CREATE TABLE public.plan_limits (
    plan public.plan_tier PRIMARY KEY,
    base_price_iqd integer NOT NULL DEFAULT 0,
    order_price_iqd integer,
    extra_member_price_iqd integer,
    pos_branch_price_iqd integer,
    extra_brand_price_iqd integer,
    whatsapp_message_price_iqd integer,
    whatsapp_marketing_price_iqd integer,
    trial_whatsapp_cap integer
);

CREATE TABLE public.tenant_addons (
    tenant_id uuid NOT NULL,
    kind text NOT NULL,
    quantity integer NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, kind)
);

CREATE TABLE public.wallet (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL UNIQUE,
    balance_iqd numeric NOT NULL DEFAULT 0,
    total_charged_iqd numeric NOT NULL DEFAULT 0,
    total_topped_up_iqd numeric NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    amount_iqd numeric NOT NULL,
    balance_after_iqd numeric NOT NULL,
    description text,
    reference_id text,
    payment_method text,
    created_by uuid REFERENCES auth.users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    -- As live before 20261129225951_free_days_gift_rows (money-check.migrations),
    -- which replaces it with one that knows the gift row.
    CONSTRAINT wallet_transactions_type_check CHECK (type IN ('topup', 'charge', 'refund', 'adjustment'))
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    order_id text,
    status text NOT NULL,
    is_test boolean DEFAULT false,
    is_return boolean DEFAULT false,
    original_order_id uuid,
    price numeric DEFAULT 0,
    guide_practice boolean DEFAULT false,
    take_kind text,
    till_session_id uuid,
    billing_phase text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- What the courier says about the parcel (20261103184319_prime_courier_link).
CREATE TABLE public.prime_shipments (
    order_id uuid NOT NULL UNIQUE,
    shipment_status text
);


CREATE TABLE public.subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL UNIQUE,
    plan public.plan_tier NOT NULL,
    status public.subscription_status NOT NULL,
    current_period_start timestamptz NOT NULL,
    current_period_end timestamptz NOT NULL,
    auto_renew boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.subscription_plan_changes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    from_plan public.plan_tier,
    to_plan public.plan_tier,
    changed_at timestamptz NOT NULL DEFAULT now(),
    from_trial boolean
);

CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    actor_email text,
    tenant_id uuid,
    action text NOT NULL,
    details jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.leads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    converted_tenant_id uuid,
    converted_at timestamptz
);

CREATE TABLE public.whatsapp_message_charges (
    interakt_message_id text PRIMARY KEY,
    tenant_id uuid NOT NULL,
    category text NOT NULL,
    paid_by text NOT NULL,
    charged_iqd integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_topup_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    amount_iqd integer NOT NULL,
    outcome text,
    credited_iqd integer,
    decided_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.qi_payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    amount_iqd integer NOT NULL,
    status text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    settled_at timestamptz
);

-- Stand-in so 20261129225951_free_days_gift_rows (money-check.migrations) can
-- load: its backfill prices earlier staff steps. The newest definition
-- (money-check.functions) replaces it before the test runs.
CREATE FUNCTION public.subscription_price_iqd(_tenant_id uuid, _plan public.plan_tier) RETURNS numeric
LANGUAGE sql STABLE AS $$ SELECT pl.base_price_iqd::numeric FROM public.plan_limits pl WHERE pl.plan = _plan $$;

\ir plan-fee-part.sql
