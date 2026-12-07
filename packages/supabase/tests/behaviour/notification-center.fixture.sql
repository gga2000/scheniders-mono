-- Throwaway Postgres 16 database shaped like the live objects the bell reads
-- (notification center rounds 1 and 2, 7 Dec 2026): notifications and the per-user
-- read/dismiss/mute/prefs state, plus the orders, carts, products, Prime
-- parcels and wallet the new functions look at (columns copied from the live
-- project; only what the functions read). auth.uid(), the reader's shops,
-- the shop they have open and money permission are stubs set per test.
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

-- Who belongs to which shop, who may see money and who may open orders.
CREATE TABLE public.test_members (
    user_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    money boolean NOT NULL DEFAULT true,
    orders boolean NOT NULL DEFAULT true
);
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT tenant_id FROM public.test_members WHERE user_id = auth.uid()
$$;
CREATE FUNCTION public.get_current_tenant_id() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.tenant', true), '')::uuid
$$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text)
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce((SELECT CASE p_permission WHEN 'orders.view' THEN orders ELSE money END
                     FROM public.test_members
                     WHERE user_id = auth.uid() AND tenant_id = p_tenant_id), false)
$$;

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    display_name character varying,
    avatar_url text
);

CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    category text NOT NULL,
    audience text NOT NULL DEFAULT 'tenant',
    recipient_id uuid,
    actor_name text,
    actor_avatar text,
    entity_type text,
    entity_id uuid,
    entity_label text,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    priority text NOT NULL DEFAULT 'normal',
    group_key text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notification_feed_state (
    user_id uuid PRIMARY KEY,
    cleared_before timestamptz,
    read_before timestamptz
);

CREATE TABLE public.notification_user_state (
    notification_id uuid NOT NULL,
    user_id uuid NOT NULL,
    read_at timestamptz,
    dismissed_at timestamptz
);

CREATE TABLE public.notification_mutes (
    user_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notification_prefs (
    user_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    category text NOT NULL,
    in_app boolean NOT NULL DEFAULT true,
    push boolean NOT NULL DEFAULT true,
    sound boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    order_id text,
    customer_name text,
    phone text,
    secondary_phone text,
    governorate_code text,
    city text,
    address_details text,
    price numeric,
    delivery_fee numeric,
    discount_amount numeric,
    items jsonb,
    source text,
    status text NOT NULL DEFAULT 'new',
    is_archived boolean DEFAULT false,
    is_test boolean DEFAULT false,
    deleted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- An order's history: one 'edit' row per update with what changed (log_order_events).
CREATE TABLE public.order_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    order_id uuid NOT NULL,
    kind text NOT NULL,
    actor_id uuid,
    actor_name text,
    data jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- The order lines' trigger as live (statement level); the function is
-- replaced by the migration under test.
CREATE FUNCTION public.log_order_update_notifications() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RETURN NULL;
END;
$$;
CREATE TRIGGER trg_log_order_update_notifications
AFTER UPDATE ON public.orders
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
FOR EACH STATEMENT EXECUTE FUNCTION public.log_order_update_notifications();

CREATE TABLE public.abandoned_carts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    subtotal_iqd integer,
    customer_name text,
    created_at timestamptz NOT NULL DEFAULT now(),
    recovered_at timestamptz,
    recovery_kind text
);

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    stock_quantity integer,
    low_stock_threshold integer,
    is_archived boolean DEFAULT false
);

CREATE TABLE public.prime_shipments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    order_id uuid,
    problem_checked_at timestamptz
);

CREATE TABLE public.wallet (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    balance_iqd numeric NOT NULL DEFAULT 0,
    threshold_iqd numeric
);

-- The cart trigger as live (20260912100000); the function is replaced by the
-- migration under test.
CREATE FUNCTION public.log_cart_recovered_notification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_log_cart_recovered_notification
AFTER UPDATE ON public.abandoned_carts
FOR EACH ROW EXECUTE FUNCTION public.log_cart_recovered_notification();

-- The old feed, so the migration's DROP of the old signature is exercised.
CREATE FUNCTION public.notification_feed(p_limit integer DEFAULT 50, p_before timestamptz DEFAULT NULL, p_filter text DEFAULT 'all')
RETURNS TABLE(id uuid) LANGUAGE sql STABLE AS $$ SELECT NULL::uuid WHERE false $$;

-- Replaced by its newest definition (the per-category in-app switch) before
-- the tests run; the migration only needs it to exist.
CREATE FUNCTION public.notification_channel_enabled(p_user_id uuid, p_tenant_id uuid, p_category text, p_channel text)
RETURNS boolean LANGUAGE plpgsql STABLE AS $$ BEGIN RETURN true; END; $$;
