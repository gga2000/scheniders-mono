-- Fixture for order-path.test.sql (order path audit, round 1, 24 Dec 2026): the
-- columns those functions read and write, types copied from the live project
-- (information_schema, 2026-12-24). The triggers under test are made in the
-- test file, after the newest functions are loaded.
-- NEVER run this against Supabase: it creates the auth schema and tables.

CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid WHERE false $$;
CREATE FUNCTION public.has_tenant_permission(uuid, text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION public.mask_order_margin(_order jsonb, _tenant uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT _order $$;
CREATE TYPE public.refund_status AS ENUM ('none', 'pending', 'refunded', 'partial', 'failed');

CREATE TABLE public.products (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL,
    stock_quantity integer DEFAULT 0, reserved_quantity integer DEFAULT 0, open_box_quantity integer DEFAULT 0
);
CREATE TABLE public.product_variants (LIKE public.products INCLUDING ALL);
CREATE TABLE public.till_holds (
    tenant_id uuid, product_id uuid, variant_id uuid, quantity integer, ended_at timestamptz
);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL DEFAULT '10000000-0000-4000-8000-000000000001',
    order_id text NOT NULL, status text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz DEFAULT now(),
    items jsonb NOT NULL DEFAULT '[]', price numeric NOT NULL DEFAULT 0,
    delivery_fee numeric DEFAULT 0, discount_amount numeric DEFAULT 0, notes text,
    rejection_reason text, reason_id uuid,
    last_status_changed_by_name text, last_status_changed_by_avatar text,
    is_return boolean DEFAULT false, is_replacement boolean DEFAULT false, original_order_id uuid,
    is_archived boolean DEFAULT false, is_test boolean DEFAULT false, guide_practice boolean NOT NULL DEFAULT false,
    deleted_at timestamptz, delivered_at timestamptz, refund_paid_at timestamptz,
    refund_status public.refund_status DEFAULT 'none', refunded_amount integer DEFAULT 0, refunded_at timestamptz,
    scheduled_date date, last_contacted_at timestamptz, waseet_qr_id text,
    payment_status text, is_gift boolean, payer text
);
CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid, from_status text, to_status text,
    changed_by text, changed_at timestamptz DEFAULT now(), notes text, tenant_id uuid
);
CREATE TABLE public.inventory_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, product_id uuid, variant_id uuid, order_id uuid,
    delta_reserved integer NOT NULL DEFAULT 0, delta_stock integer NOT NULL DEFAULT 0, delta_open_box integer NOT NULL DEFAULT 0,
    reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.after_sale_items (
    order_id uuid NOT NULL, tenant_id uuid, direction text, qty integer, amount integer
);
CREATE TABLE public.order_reasons (
    id uuid PRIMARY KEY, tenant_id uuid, kind text NOT NULL, label_ar text NOT NULL, label_en text NOT NULL,
    sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE public.order_events (
    order_id uuid, kind text, actor_id uuid, data jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.order_merge_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, keep_order_id uuid, archive_order_id uuid,
    keep_before jsonb, archive_before jsonb, merged_by text, merged_at timestamptz DEFAULT now(), undone_at timestamptz
);
CREATE TABLE public.order_split_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, original_order_id uuid, return_order_id uuid,
    original_before jsonb, split_at timestamptz NOT NULL DEFAULT now(), undone_at timestamptz
);
CREATE TABLE public.prime_shipments (
    order_id uuid, tenant_id uuid, push_needed_at timestamptz, cancel_needed_at timestamptz,
    cancelled_at timestamptz, cancel_refused_at timestamptz
);
CREATE TABLE public.whatsapp_logs (tenant_id uuid, order_uuid uuid, direction text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.notifications (
    tenant_id uuid, type text, category text, audience text, actor_name text, entity_type text, entity_id uuid,
    entity_label text, payload jsonb, priority text, group_key text, created_at timestamptz DEFAULT now()
);
