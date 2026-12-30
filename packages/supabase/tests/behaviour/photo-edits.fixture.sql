-- Throwaway Postgres 16 database for the professional photos
-- (20261225092858_product_photo_edits.sql, applied whole by
-- photo-edits.migrations): shops, products and their photos, the wallet and
-- its ledger, with the columns the functions read as they are live
-- (24 Dec 2026). The wallet, demo, month and same-shop functions are the
-- repo's newest (photo-edits.functions). auth.role() is the setting test.role
-- (the service role when unset); get_user_tenant_ids() gives the shop in
-- test.member_of. Supabase's default rights are stood in, so the migration
-- has to take them back itself.
-- NEVER run this against Supabase: it creates roles and an auth schema.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE TABLE auth.users (id uuid PRIMARY KEY);

CREATE TYPE public.plan_tier AS ENUM ('starter', 'growth', 'professional', 'enterprise', 'internal');

CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'suspended', 'cancelled', 'limited');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan public.plan_tier NOT NULL DEFAULT 'growth',
    status public.tenant_status NOT NULL DEFAULT 'trial',
    is_demo boolean NOT NULL DEFAULT false,
    store_config_v2 jsonb,
    store_config_v2_draft jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
    name text NOT NULL DEFAULT 'عطر',
    price numeric NOT NULL DEFAULT 25000,
    image_url text
);
CREATE TABLE public.product_images (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    image_url text NOT NULL,
    alt_text text,
    display_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
    balance_iqd numeric NOT NULL DEFAULT 0,
    total_charged_iqd numeric NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.wallet_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    type text NOT NULL,
    amount_iqd numeric NOT NULL,
    balance_after_iqd numeric NOT NULL DEFAULT 0,
    description text,
    reference_id text,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- The bell's lines, as in 20260911190000. Their triggers are tested in push-devices.
CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    type text NOT NULL,
    category text NOT NULL,
    audience text NOT NULL CHECK (audience IN ('tenant', 'user')),
    recipient_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
    actor_name text,
    entity_type text,
    entity_id uuid,
    entity_label text,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (audience <> 'user' OR recipient_id IS NOT NULL)
);

-- What the store counts, as in 20260909233640.
CREATE TABLE public.storefront_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    visitor_key text NOT NULL,
    event_type text NOT NULL,
    product_id uuid,
    order_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- pg_cron, as far as a migration needs it.
CREATE SCHEMA cron;
CREATE FUNCTION cron.schedule(text, text, text) RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;

-- Only so the migration can make its trigger; the repo's own replaces it.
-- Its body comes with the newest functions; the migrations only need its name.
CREATE FUNCTION public.plan_month_start() RETURNS timestamptz LANGUAGE sql STABLE AS $$
    SELECT NULL::timestamptz
$$;

CREATE FUNCTION public.enforce_parent_same_tenant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'the newest enforce_parent_same_tenant was not loaded';
END $$;
