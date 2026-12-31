-- Throwaway Postgres database shaped like the live tables wholesale touches:
-- the shop, its products and variants, the two stock books and the orders.
-- Columns copied from live (2026-12-30), only the ones these functions read
-- or write. NEVER run this against Supabase.

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.user', true), '')::uuid
$$;

-- The caller: the shop in test.member_of, with the rights in test.rights.
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id IN (SELECT public.get_user_tenant_ids())
       AND p_permission = ANY (string_to_array(coalesce(current_setting('test.rights', true), ''), ','))
$$;
CREATE FUNCTION public.can_see_product_cost(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT public.has_tenant_permission(p_tenant_id, 'products.manage')
$$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, name text, locked boolean NOT NULL DEFAULT false);
CREATE FUNCTION public.tenant_billing_lock(_tenant_id uuid) RETURNS TABLE(reason text, since timestamptz) LANGUAGE sql STABLE AS $$
    SELECT 'unpaid', now() FROM public.tenants t WHERE t.id = _tenant_id AND t.locked
$$;

CREATE TABLE public.products (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text NOT NULL, short_name text, image_url text,
    price numeric, website_price numeric, cost numeric, stock_quantity integer DEFAULT 0, reserved_quantity integer DEFAULT 0,
    is_supply boolean DEFAULT false, is_archived boolean DEFAULT false, status text NOT NULL DEFAULT 'active', is_visible boolean NOT NULL DEFAULT true, made_to_order boolean DEFAULT false,
    product_type text DEFAULT 'physical', sell_unit text, category_id uuid, brand text, created_at timestamptz NOT NULL DEFAULT now() - interval '200 days'
);
CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE, tenant_id uuid NOT NULL, name text NOT NULL,
    price numeric, cost numeric, stock_quantity integer DEFAULT 0, reserved_quantity integer DEFAULT 0, display_order integer DEFAULT 0,
    image_url text, created_at timestamptz DEFAULT now() - interval '200 days'
);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, order_id text, status text NOT NULL, items jsonb, price numeric,
    till_session_id uuid, take_kind text, taken_by text, is_return boolean DEFAULT false, is_test boolean DEFAULT false, guide_practice boolean DEFAULT false,
    deleted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz, completed_at timestamptz, refund_paid_at timestamptz
);
CREATE TABLE public.inventory_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, product_id uuid, variant_id uuid, order_id uuid,
    delta_reserved integer NOT NULL DEFAULT 0, delta_stock integer NOT NULL DEFAULT 0, delta_open_box integer NOT NULL DEFAULT 0,
    reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.inventory_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL, tenant_id uuid, change_type text NOT NULL, quantity_change integer NOT NULL,
    quantity_before integer, quantity_after integer, reference_id text, notes text, changed_by text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.after_sale_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, order_id uuid NOT NULL, product_id uuid, variant_id uuid,
    qty integer NOT NULL, received_at timestamptz, received_by text, disposition text, inspected_note text
);
CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, display_name varchar);
CREATE TABLE public.till_testers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, product_id uuid, variant_id uuid, opened_by uuid, opened_at timestamptz
);
CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid, to_status text, changed_by text, notes text, changed_at timestamptz
);
-- Where a shop's own page tells the merchant.
CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, type text NOT NULL, category text NOT NULL,
    audience text NOT NULL CHECK (audience IN ('tenant', 'user')), recipient_id uuid, actor_name text, entity_type text, entity_id uuid, entity_label text,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb, priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    group_key text, created_at timestamptz NOT NULL DEFAULT now()
);

-- Shop A sells wholesale: three perfumes (one without a cost), a shirt in two
-- sizes, packaging, one put away, one made to order. Shop B does not sell
-- wholesale and has one product.
INSERT INTO public.tenants (id, name) VALUES
    ('00000000-0000-0000-0000-0000000000a1', 'A'), ('00000000-0000-0000-0000-0000000000b1', 'B');
INSERT INTO public.products (id, tenant_id, name, price, website_price, cost, stock_quantity, reserved_quantity, is_supply, is_archived, made_to_order) VALUES
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Weaver', 40000, 36750, 11005, 100, 4, false, false, false),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'Identity', 38500, NULL, 14200, 60, 0, false, false, false),
    ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'Volaris', 43000, NULL, NULL, 50, 0, false, false, false),
    ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'Shirt', 25000, NULL, 7000, 0, 0, false, false, false),
    ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000a1', 'Boxes', 500, NULL, 100, 900, 0, true, false, false),
    ('10000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000a1', 'Put away', 9000, NULL, 100, 9, 0, false, true, false),
    ('10000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000a1', 'Cake', 9000, NULL, 100, 9, 0, false, false, true),
    ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000b1', 'Theirs', 1000, NULL, 500, 90, 0, false, false, false);
INSERT INTO public.product_variants (id, product_id, tenant_id, name, price, cost, stock_quantity) VALUES
    ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'M', NULL, NULL, 40),
    ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'L', 27000, 8000, 30);
