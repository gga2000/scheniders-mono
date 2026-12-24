-- Throwaway Postgres 16 database shaped like the live objects the one-trial
-- check touches (Fermi B5, 20261116103536_trial_one_per_merchant.sql and the
-- customer overlap, 20261122163224): tenants, subscriptions, tenant_members,
-- admin_users, prime_connections, admin_activity_logs, orders, auth.users,
-- pg_cron's schedule, and Supabase's Vault and pgcrypto (extensions schema).
-- Columns copied from the live project (2026-11-16, orders 2026-11-22);
-- tables carry only what the functions read. vault.* is a plain-text stub of
-- Supabase Vault. normalize_phone and tenant_billing_lock are created here so
-- the migration's SQL functions compile; the newest definitions replace them.
-- NEVER run this against Supabase: it creates roles, an auth stub and a vault stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;

CREATE SCHEMA vault;
CREATE TABLE vault.secrets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text UNIQUE,
    description text,
    secret text NOT NULL
);
CREATE VIEW vault.decrypted_secrets AS SELECT id, name, description, secret AS decrypted_secret FROM vault.secrets;
CREATE FUNCTION vault.create_secret(new_secret text, new_name text, new_description text) RETURNS uuid
LANGUAGE sql AS $$
    INSERT INTO vault.secrets (secret, name, description) VALUES (new_secret, new_name, new_description) RETURNING id
$$;

CREATE SCHEMA auth;
-- The caller is set per test with set_config('test.role' / 'test.uid').
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    email varchar(255),
    encrypted_password varchar(255),
    confirmation_sent_at timestamptz,
    email_confirmed_at timestamptz,
    invited_at timestamptz,
    raw_app_meta_data jsonb
);

CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise', 'internal');
CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'suspended', 'cancelled', 'limited');
CREATE TYPE public.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'cancelled', 'incomplete');
CREATE TYPE public.member_status AS ENUM ('pending', 'active', 'suspended');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    business_name text NOT NULL DEFAULT 'shop',
    plan public.plan_tier NOT NULL,
    status public.tenant_status NOT NULL,
    restrictions jsonb NOT NULL DEFAULT '{}'::jsonb,
    trial_ends_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    contact_email text,
    contact_phone text,
    is_prospect boolean DEFAULT false,
    is_demo boolean NOT NULL DEFAULT false
);

CREATE TABLE public.subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    plan public.plan_tier NOT NULL,
    status public.subscription_status NOT NULL,
    current_period_start timestamptz NOT NULL,
    current_period_end timestamptz NOT NULL,
    -- The plan renewal moves to (admin_extend_trial values trial days at it).
    pending_plan public.plan_tier,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tenant_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id),
    role text NOT NULL DEFAULT 'admin',
    status public.member_status DEFAULT 'pending'
);

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id),
    admin_role text NOT NULL DEFAULT 'support_staff',
    is_active boolean NOT NULL DEFAULT true,
    email text
);

CREATE TABLE public.prime_connections (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    merchant_login_id text NOT NULL,
    shop_id integer NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    merchant_key text NOT NULL,
    merchant_key_hash text NOT NULL
);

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

-- Only what the customer-overlap signal reads (20261122163224, and updated_at
-- since only delivered orders count).
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    phone text NOT NULL,
    status text NOT NULL DEFAULT 'new',
    created_at timestamptz NOT NULL DEFAULT now(),
    is_test boolean DEFAULT false,
    guide_practice boolean NOT NULL DEFAULT false,
    is_return boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    deleted_at timestamptz,
    updated_at timestamptz DEFAULT now()
);
-- As live (trg_orders_updated_at): every change sets updated_at.
CREATE FUNCTION public.set_orders_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.set_orders_updated_at();

-- pg_cron, as far as the migration's schedule call needs it.
CREATE SCHEMA cron;
CREATE TABLE cron.job (jobname text PRIMARY KEY, schedule text NOT NULL, command text NOT NULL);
CREATE FUNCTION cron.schedule(job_name text, schedule text, command text) RETURNS bigint LANGUAGE sql AS $$
    INSERT INTO cron.job VALUES (job_name, schedule, command)
    ON CONFLICT (jobname) DO UPDATE SET schedule = excluded.schedule, command = excluded.command;
    SELECT 1::bigint;
$$;

-- Replaced by the newest definitions (trial-check.functions).
CREATE FUNCTION public.normalize_phone(input_phone text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT input_phone $$;
CREATE FUNCTION public.tenant_billing_lock(_tenant_id uuid) RETURNS TABLE (reason text, since timestamptz)
LANGUAGE sql STABLE AS $$ SELECT NULL::text, NULL::timestamptz WHERE false $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- "Allow the trial" gives free trial days through admin_extend_trial, which
-- writes a gift row worth the plan's price per day
-- (20261129225951_free_days_gift_rows): the price list, add-ons, wallet and
-- ledger record_free_days_gift and subscription_price_iqd read.
CREATE TABLE public.plan_limits (
    plan public.plan_tier PRIMARY KEY,
    base_price_iqd integer NOT NULL DEFAULT 0,
    extra_member_price_iqd integer,
    pos_branch_price_iqd integer,
    extra_brand_price_iqd integer
);
CREATE TABLE public.tenant_addons (
    tenant_id uuid NOT NULL,
    kind text NOT NULL,
    quantity integer NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, kind)
);
CREATE TABLE public.wallet (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
    balance_iqd numeric NOT NULL DEFAULT 0
);
CREATE TABLE public.wallet_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    type text NOT NULL,
    amount_iqd numeric NOT NULL,
    balance_after_iqd numeric,
    description text,
    payment_method text,
    created_by uuid REFERENCES auth.users(id),
    reference_id text,
    created_at timestamptz DEFAULT now(),
    gift_kind text,
    gift_days integer,
    gift_worth_iqd integer,
    gift_until timestamptz,
    CONSTRAINT wallet_transactions_type_check
        CHECK (type IN ('topup', 'charge', 'refund', 'adjustment', 'gift')),
    CONSTRAINT wallet_transactions_gift_shape CHECK (
        CASE WHEN type = 'gift' THEN
             coalesce(amount_iqd = 0
                      AND gift_kind IN ('trial_days', 'month_days', 'free_unlock', 'paid_month')
                      AND gift_days BETWEEN 1 AND 365
                      AND gift_worth_iqd >= 0
                      AND gift_until IS NOT NULL
                      AND reference_id LIKE 'gift:%', false)
        ELSE gift_kind IS NULL AND gift_days IS NULL AND gift_worth_iqd IS NULL AND gift_until IS NULL
        END)
);
CREATE UNIQUE INDEX uq_wallet_tx_gift ON public.wallet_transactions (reference_id) WHERE type = 'gift';
