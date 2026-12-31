-- Throwaway Postgres database shaped like the live tables behind the Stock tab
-- under Products: how each piece sells (stock_pulse) and where pieces went
-- (stock_exit_months, stock_exit_lines). Columns copied from live
-- (2026-12-24), only the ones these functions read. NEVER run this against
-- Supabase.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;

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

CREATE TABLE public.products (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text NOT NULL, image_url text, cost numeric,
    stock_quantity integer DEFAULT 0, reserved_quantity integer DEFAULT 0,
    is_supply boolean DEFAULT false, is_archived boolean DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now() - interval '200 days'
);
CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES public.products(id), tenant_id uuid NOT NULL, name text NOT NULL, cost numeric,
    stock_quantity integer DEFAULT 0, reserved_quantity integer DEFAULT 0,
    created_at timestamptz DEFAULT now() - interval '200 days'
);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL, order_id text NOT NULL, status text NOT NULL, items jsonb,
    take_kind text, taken_by text, is_return boolean DEFAULT false, is_test boolean DEFAULT false, guide_practice boolean DEFAULT false,
    deleted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.inventory_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, product_id uuid, variant_id uuid, order_id uuid,
    delta_reserved integer NOT NULL DEFAULT 0, delta_stock integer NOT NULL DEFAULT 0, delta_open_box integer NOT NULL DEFAULT 0,
    reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.after_sale_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, order_id uuid NOT NULL, product_id uuid, variant_id uuid,
    qty integer NOT NULL, received_at timestamptz, received_by text, disposition text, inspected_note text
);
CREATE TABLE public.inventory_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid, tenant_id uuid, quantity_change integer NOT NULL,
    notes text, changed_by text, created_at timestamptz DEFAULT now()
);
CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, display_name varchar);
CREATE TABLE public.till_testers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, product_id uuid, variant_id uuid, opened_by uuid, opened_at timestamptz
);
CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid, to_status text, changed_by text, notes text, changed_at timestamptz
);
-- Goods on trial that a count says were sold (tried in wholesale.test.sql, empty here).
CREATE TABLE public.wholesale_moves (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, kind text NOT NULL, at timestamptz NOT NULL, voided_at timestamptz);
CREATE TABLE public.wholesale_lines (move_id uuid NOT NULL, product_id uuid, variant_id uuid, qty integer NOT NULL);

-- Shop A: a perfume, a shirt in two sizes, an oil without a cost, packaging, a perfume added last week, and one the store kept selling past zero. Shop B has one product.
INSERT INTO public.products (id, tenant_id, name, cost, stock_quantity, reserved_quantity, is_supply, created_at) VALUES
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Perfume', 8000, 40, 0, false, now() - interval '200 days'),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'Shirt', 7000, 12, 0, false, now() - interval '200 days'),
    ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'Oil', NULL, 5, 0, false, now() - interval '200 days'),
    ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'Boxes', 500, 90, 0, true, now() - interval '200 days'),
    ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000a1', 'New one', 4000, 9, 0, false, now() - interval '7 days'),
    ('10000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000a1', 'Past zero', 4000, -3, 0, false, now() - interval '200 days'),
    ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000b1', 'Theirs', 1000, 9, 0, false, now() - interval '200 days');
INSERT INTO public.product_variants (id, product_id, tenant_id, name, cost, stock_quantity) VALUES
    ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'M', NULL, 12),
    ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'L', 9000, 0);
INSERT INTO public.user_profiles VALUES ('90000000-0000-0000-0000-000000000001', 'Noor');
