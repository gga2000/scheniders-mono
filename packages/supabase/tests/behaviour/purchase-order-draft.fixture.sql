-- Throwaway Postgres database shaped like the live tables create_purchase_order
-- writes. Columns copied from live (2026-12-25), only the ones it reads or
-- writes. NEVER run this against Supabase.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '90000000-0000-0000-0000-000000000001'::uuid $$;

-- The caller: the shop in test.member_of, with the rights in test.rights.
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id = nullif(current_setting('test.member_of', true), '')::uuid
       AND p_permission = ANY (string_to_array(coalesce(current_setting('test.rights', true), ''), ','))
$$;
CREATE FUNCTION public.can_see_product_cost(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT public.has_tenant_permission(p_tenant_id, 'products.manage')
$$;

CREATE TABLE public.products (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text NOT NULL, sku text);
CREATE TABLE public.product_variants (id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES public.products(id), tenant_id uuid NOT NULL, name text NOT NULL, sku text);
CREATE TABLE public.purchase_orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, po_number text NOT NULL, supplier_name text NOT NULL,
    supplier_contact text, supplier_email text, status text NOT NULL, total_cost numeric, notes text, expected_date date,
    created_by text, UNIQUE (tenant_id, po_number)
);
CREATE TABLE public.purchase_order_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), po_id uuid NOT NULL REFERENCES public.purchase_orders(id), product_id uuid NOT NULL,
    variant_id uuid, product_name text NOT NULL, variant_name text, sku text, quantity_ordered integer NOT NULL, unit_cost numeric NOT NULL
);
CREATE UNIQUE INDEX purchase_order_items_one_line_per_product ON public.purchase_order_items (po_id, product_id, variant_id) NULLS NOT DISTINCT;

INSERT INTO public.products VALUES
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Perfume', 'P-1'),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'Shirt', NULL),
    ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000b1', 'Theirs', NULL);
INSERT INTO public.product_variants VALUES
    ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'M', 'S-M');
