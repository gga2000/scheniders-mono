-- Throwaway Postgres 16 database with what the two order lines of the bell
-- read and write: log_order_notification (a new order) and
-- log_order_update_notifications (a new status, an edit). Columns copied from
-- the live orders, notifications and user_profiles (25 Dec 2026), only those
-- the functions and the test use. auth.uid is a stub, set per test.
-- NEVER run this against Supabase: it creates an auth schema.

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    display_name character varying,
    avatar_url text
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    order_id text NOT NULL,
    customer_name text NOT NULL,
    phone text NOT NULL DEFAULT '',
    secondary_phone text,
    governorate_code text,
    city text,
    address_details text,
    price numeric NOT NULL DEFAULT 0,
    delivery_fee numeric,
    discount_amount numeric,
    items jsonb NOT NULL DEFAULT '[]'::jsonb,
    source text,
    status text NOT NULL DEFAULT 'new',
    is_test boolean DEFAULT false,
    guide_practice boolean DEFAULT false,
    last_status_changed_by_name text,
    last_status_changed_by_avatar text,
    created_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz
);

CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    category text NOT NULL,
    audience text NOT NULL CHECK (audience IN ('tenant', 'user')),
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
