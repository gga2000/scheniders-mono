-- =============================================================================
-- Fixture for system-status.test.sql: shops, orders, Prime links, phone alert
-- results, receipts, staff with phones, and stand-ins for pg_net and pg_cron.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates roles, tables and the net,
-- cron and auth schemas. run.sh loads it into a fresh database, then the
-- migration and the test.
--
-- Columns are the live ones (checked 2026-12-16) that migration
-- 20261216010000_admin_status_and_page_opens.sql reads. Tables carry only
-- those columns.
-- =============================================================================

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
-- Supabase grants new objects in public to every API role; the migration must take that back itself.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;

CREATE TYPE public.tenant_status AS ENUM ('active', 'trial', 'limited', 'suspended', 'cancelled');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name text NOT NULL,
    display_id integer,
    slug text,
    plan text NOT NULL DEFAULT 'starter',
    is_demo boolean NOT NULL DEFAULT false,
    is_prospect boolean NOT NULL DEFAULT false,
    trial_ends_at timestamptz,
    status public.tenant_status NOT NULL DEFAULT 'active',
    restrictions jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id),
    status text NOT NULL DEFAULT 'new',
    price numeric NOT NULL DEFAULT 0,
    is_test boolean,
    guide_practice boolean,
    take_kind text,
    is_return boolean,
    delivered_at timestamptz,
    completed_at timestamptz,
    deleted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- The console's real orders, as live (20261116075307), with the columns the
-- brief reads.
CREATE VIEW public.admin_order_facts WITH (security_invoker = true) AS
SELECT o.id, o.tenant_id, o.status, o.price, o.created_at,
       o.status IN ('delivered', 'completed') AND NOT coalesce(o.is_return, false) AS is_earned,
       coalesce(o.delivered_at, o.completed_at) AT TIME ZONE 'Asia/Baghdad' AS earned_local
  FROM public.orders o
 WHERE o.deleted_at IS NULL AND o.status <> 'pending_checkout' AND NOT coalesce(o.is_test, false)
   AND NOT coalesce(o.guide_practice, false) AND o.take_kind IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.tenants dt WHERE dt.id = o.tenant_id AND dt.is_demo);

CREATE TABLE public.prime_connections (
    tenant_id uuid PRIMARY KEY,
    is_active boolean NOT NULL DEFAULT true,
    last_synced_at timestamptz,
    last_error text
);

CREATE TABLE public.prime_shipments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    push_needed_at timestamptz,
    cancel_needed_at timestamptz,
    cancelled_at timestamptz
);

CREATE TABLE public.notification_deliveries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    channel text NOT NULL,
    status text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_topup_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    amount_iqd integer NOT NULL,
    outcome text,
    decided_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    amount_iqd numeric NOT NULL,
    payment_method text,
    reference_id text,
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    email text,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.admin_push_subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid NOT NULL,
    endpoint text NOT NULL UNIQUE
);

CREATE TABLE public.chat_push_config (
    id integer PRIMARY KEY,
    staff_function_url text,
    edge_secret text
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

-- auth.role() as Supabase has it: the JWT's role claim, null without one.
CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.role', true), '')
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.role() TO anon, authenticated, service_role;

-- pg_net stand-in: remembers every queued request.
CREATE SCHEMA net;
CREATE TABLE net.sent (url text, headers jsonb, body jsonb);
CREATE FUNCTION net.http_post(url text, headers jsonb, body jsonb) RETURNS bigint
LANGUAGE sql AS $$ INSERT INTO net.sent VALUES (url, headers, body); SELECT 1::bigint; $$;
-- The test reads the queue as service_role, which has no rights on net.
CREATE FUNCTION public.test_net_sent() RETURNS SETOF net.sent
LANGUAGE sql SECURITY DEFINER AS $$ SELECT * FROM net.sent $$;
GRANT EXECUTE ON FUNCTION public.test_net_sent() TO service_role;

-- pg_cron stand-in: remembers every scheduled job.
CREATE SCHEMA cron;
CREATE TABLE cron.job (jobname text PRIMARY KEY, schedule text, command text);
CREATE FUNCTION cron.schedule(job_name text, schedule text, command text) RETURNS bigint
LANGUAGE sql AS $$
    INSERT INTO cron.job VALUES (job_name, schedule, command)
    ON CONFLICT (jobname) DO UPDATE SET schedule = excluded.schedule, command = excluded.command;
    SELECT 1::bigint;
$$;

-- What the order rehearsal sells, and a stand-in for the function every store
-- order goes through; the real one is rehearsed in packages/e2e.
CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id),
    name text, price numeric,
    is_visible boolean DEFAULT true, is_archived boolean DEFAULT false, is_supply boolean DEFAULT false
);
CREATE TABLE public.product_variants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES public.products (id));
CREATE FUNCTION public.create_storefront_order(_order_data jsonb, _tenant_id uuid, _paid_product_ids uuid[], _duplicate_window_minutes integer)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE _id uuid;
BEGIN
    IF (_order_data->>'price')::numeric = 666 THEN RAISE EXCEPTION 'boom'; END IF;
    IF (_order_data->>'price')::numeric = 777 THEN RETURN '{"duplicate": true}'; END IF;
    INSERT INTO public.orders (tenant_id, price) VALUES (_tenant_id, (_order_data->>'price')::numeric) RETURNING id INTO _id;
    RETURN jsonb_build_object('id', _id);
END $$;
