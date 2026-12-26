-- =============================================================================
-- Fixture for my-work.test.sql (admin app package 4: admin_my_work,
-- admin_find, admin_mask_phone).
--
-- NEVER run this against Supabase: it creates roles and stand-ins. run.sh
-- loads it into a fresh database, then the migration and the test.
--
-- Columns are copied from the live tables (2026-12-16), only those the
-- functions and the test use. support_shops_needing_us is a stand-in that
-- answers the rows the test stores in test_trouble: its own rules have their
-- own suite; here only "whose shop is it" is under test.
-- =============================================================================

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
-- As live: functions are open to every role unless revoked, so the
-- migration's REVOKE is what the test checks. Tables are granted to the
-- service role as on Supabase.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;

CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'suspended', 'cancelled', 'limited');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name text NOT NULL,
    display_id bigint UNIQUE,
    slug text,
    city text,
    contact_phone text,
    contact_email text,
    status public.tenant_status NOT NULL DEFAULT 'trial',
    restrictions jsonb NOT NULL DEFAULT '{}'::jsonb,
    is_demo boolean NOT NULL DEFAULT false,
    is_prospect boolean NOT NULL DEFAULT false,
    trial_ends_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    display_name text,
    email text
);

CREATE TABLE public.support_shop_owners (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants (id) ON DELETE CASCADE,
    admin_id uuid NOT NULL,
    assigned_at timestamptz NOT NULL DEFAULT now(),
    assigned_by uuid
);

CREATE TABLE public.support_tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    kind text NOT NULL,
    due_at timestamptz NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    done_at timestamptz,
    done_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    phone text,
    requested_by_name text,
    topic text
);

CREATE TABLE public.support_calls (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    task_id uuid,
    admin_id uuid,
    admin_name text,
    outcome text NOT NULL,
    note text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.support_cases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('waiting_us', 'waiting_merchant', 'solved')),
    owner_admin_id uuid,
    owner_name text,
    waiting_since timestamptz,
    last_message_at timestamptz NOT NULL DEFAULT now(),
    last_message_preview text NOT NULL DEFAULT '',
    CONSTRAINT support_cases_wait_clock CHECK ((status = 'waiting_us') = (waiting_since IS NOT NULL))
);

CREATE TABLE public.support_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id uuid NOT NULL REFERENCES public.support_cases (id) ON DELETE CASCADE,
    tenant_id uuid NOT NULL,
    sender_kind text NOT NULL CHECK (sender_kind IN ('merchant', 'staff', 'system')),
    sender_id uuid,
    body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_topup_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    amount_iqd integer NOT NULL,
    method text NOT NULL DEFAULT 'qi_transfer',
    created_at timestamptz NOT NULL DEFAULT now(),
    decided_at timestamptz
);

CREATE TABLE public.wallet_topup_checks (
    request_id uuid PRIMARY KEY REFERENCES public.wallet_topup_requests (id) ON DELETE CASCADE,
    claimed_by uuid,
    claimed_name text,
    claimed_at timestamptz
);

CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    tenant_id uuid REFERENCES public.tenants (id) ON DELETE SET NULL,
    action text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    order_id text NOT NULL,
    customer_name text,
    phone text,
    secondary_phone text,
    city text,
    address_details text,
    status text NOT NULL DEFAULT 'pending',
    price numeric NOT NULL DEFAULT 0,
    delivery_fee numeric,
    is_return boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    is_test boolean DEFAULT false,
    courier_name text,
    delivery_company text,
    items jsonb DEFAULT '[]'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    delivered_at timestamptz,
    cancelled_at timestamptz,
    deleted_at timestamptz
);

-- Stand-in for support_shops_needing_us (its own suite tests its rules).
CREATE TABLE public.test_trouble (tenant_id uuid NOT NULL, problems jsonb NOT NULL);
CREATE FUNCTION public.support_shops_needing_us(p_now timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'tenant_id', t.id, 'business_name', t.business_name, 'display_id', t.display_id,
               'problems', x.problems)), '[]'::jsonb)
      FROM public.test_trouble x JOIN public.tenants t ON t.id = x.tenant_id
$$;

CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;

-- The migration is loaded whole (for its grants) before the newest
-- definitions of the functions it calls: check bodies only when they run.
DO $$ BEGIN EXECUTE format('ALTER DATABASE %I SET check_function_bodies = off', current_database()); END $$;
