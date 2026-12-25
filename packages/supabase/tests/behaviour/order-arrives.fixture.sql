-- Fixture for order-arrives.test.sql: the columns its functions read and write.
-- NEVER run this against Supabase: it creates the auth schema and tables.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, status text NOT NULL, plan text, restrictions jsonb);
CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, display_name text, avatar_url text);
CREATE TABLE public.products (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL, stock_quantity integer DEFAULT 0, is_supply boolean NOT NULL DEFAULT false,
    slug text, is_visible boolean DEFAULT true, is_archived boolean DEFAULT false
);
CREATE TABLE public.product_variants (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, product_id uuid);
CREATE TABLE public.bom_items (tenant_id uuid NOT NULL, product_id uuid NOT NULL, supply_id uuid NOT NULL, quantity numeric NOT NULL, unit text NOT NULL);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL, order_id text NOT NULL, status text NOT NULL, source text,
    customer_name text, phone text, governorate_code text, items jsonb NOT NULL DEFAULT '[]',
    is_return boolean DEFAULT false, is_replacement boolean DEFAULT false, deleted_at timestamptz,
    guide_practice boolean NOT NULL DEFAULT false, take_kind text,
    last_status_changed_by_name text, last_status_changed_by_avatar text,
    abandoned_cart_at timestamptz, abandoned_cart_outcome text, abandoned_cart_resolved_at timestamptz, abandoned_cart_order_id uuid
);
-- No shop here is behind on its bill.
CREATE FUNCTION public.tenant_billing_lock(_tenant_id uuid) RETURNS TABLE (reason text) LANGUAGE sql STABLE AS $$ SELECT NULL::text WHERE false $$;
CREATE TABLE public.abandoned_carts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, phone text, recovered_at timestamptz);
CREATE TABLE public.notifications (
    tenant_id uuid, type text, category text, audience text, actor_name text, actor_avatar text,
    entity_type text, entity_id uuid, entity_label text, payload jsonb, group_key text
);
CREATE TABLE public.inventory_history (
    product_id uuid, tenant_id uuid, change_type text, quantity_change integer, quantity_before integer,
    quantity_after integer, reference_id text, notes text, changed_by uuid
);
CREATE TABLE public.inventory_ledger (
    tenant_id uuid, product_id uuid, variant_id uuid, order_id uuid,
    delta_reserved integer, delta_stock integer, delta_open_box integer, reason text
);
