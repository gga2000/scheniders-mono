-- Throwaway Postgres database shaped like the live tables behind the product
-- tools: «آخر سعر», the cost history with the prices to raise, the products
-- sheet, and one product's report. The orders, offers, parcels and wallet are
-- the offer results fixture; the columns and tables added here are copied from
-- live (2026-12-24). NEVER run this against Supabase.

\ir offer-results.fixture.sql

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

-- The rights of the caller in the shop they are a member of: test.rights.
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id IN (SELECT public.get_user_tenant_ids())
       AND p_permission = ANY (string_to_array(coalesce(current_setting('test.rights', true), ''), ','))
$$;

ALTER TABLE public.products
    ADD COLUMN name text NOT NULL DEFAULT 'product',
    ADD COLUMN price numeric NOT NULL DEFAULT 0,
    ADD COLUMN compare_at_price numeric,
    ADD COLUMN website_price numeric,
    ADD COLUMN stock_quantity integer DEFAULT 0,
    ADD COLUMN is_visible boolean DEFAULT true,
    ADD COLUMN is_archived boolean NOT NULL DEFAULT false,
    ADD COLUMN is_supply boolean NOT NULL DEFAULT false,
    ADD COLUMN is_filler boolean NOT NULL DEFAULT false,
    ADD COLUMN image_url text,
    ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN updated_at timestamptz DEFAULT now();
ALTER TABLE public.product_variants
    ADD COLUMN price numeric,
    ADD COLUMN stock_quantity integer DEFAULT 0,
    ADD COLUMN is_enabled boolean DEFAULT true;
ALTER TABLE public.offers
    ADD COLUMN scope_kind text NOT NULL DEFAULT 'products',
    ADD COLUMN product_ids uuid[] NOT NULL DEFAULT '{}',
    ADD COLUMN group_id uuid,
    ADD COLUMN is_active boolean NOT NULL DEFAULT true,
    ADD COLUMN starts_at timestamptz,
    ADD COLUMN ends_at timestamptz,
    ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE public.product_groups (id uuid PRIMARY KEY, tenant_id uuid, product_ids uuid[] NOT NULL DEFAULT '{}');
CREATE TABLE public.product_images (id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE, image_url text NOT NULL);
CREATE TABLE public.product_price_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    variant_id uuid,
    tenant_id uuid,
    old_price numeric,
    new_price numeric NOT NULL,
    changed_by text,
    reason text,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.product_activity_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    tenant_id uuid,
    action text NOT NULL,
    changes_json jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.price_tests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    stopped_at timestamptz
);
CREATE TABLE public.inventory_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL,
    tenant_id uuid,
    change_type text NOT NULL,
    quantity_change integer NOT NULL,
    quantity_before integer,
    quantity_after integer,
    notes text,
    changed_by text,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.inventory_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    product_id uuid,
    variant_id uuid,
    order_id uuid,
    delta_reserved integer NOT NULL DEFAULT 0,
    delta_stock integer NOT NULL DEFAULT 0,
    delta_open_box integer NOT NULL DEFAULT 0,
    reason text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- The price history writes itself, as live.
CREATE FUNCTION public.stub_log_price() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    IF OLD.price IS DISTINCT FROM NEW.price THEN
        INSERT INTO public.product_price_history (product_id, tenant_id, old_price, new_price, reason, created_at)
        VALUES (NEW.id, NEW.tenant_id, OLD.price, NEW.price, nullif(current_setting('app.price_change_reason', true), ''), clock_timestamp());
    END IF;
    RETURN NULL;
END $$;
CREATE TRIGGER log_product_price_change AFTER UPDATE OF price ON public.products FOR EACH ROW EXECUTE FUNCTION public.stub_log_price();

-- The trigger on «آخر سعر» names it; product-tools.functions loads the real one.
CREATE FUNCTION public.enforce_parent_same_tenant() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;

-- What a member may read; the live row rules have their own suites.
GRANT SELECT ON public.products, public.product_variants, public.product_price_history, public.inventory_history TO authenticated;
-- set_product_prices and swap_product_main_photo write as their caller.
GRANT UPDATE ON public.products, public.product_variants TO authenticated;
GRANT SELECT, UPDATE ON public.product_images TO authenticated;

-- A product that had a cost before the history began.
INSERT INTO public.tenants VALUES ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b2');
INSERT INTO public.products (id, tenant_id, name, price, cost, stock_quantity, created_at) VALUES
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Oud', 30000, 10000, 10, now() - interval '200 days'),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'Musk', 20000, 4000, 5, now() - interval '200 days'),
    ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'Amber', 15000, NULL, 5, now() - interval '200 days'),
    ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'Shirt', 20000, 8000, 0, now() - interval '200 days'),
    ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000b2', 'Other shop', 15000, 5000, 5, now());
INSERT INTO public.product_variants (id, product_id, tenant_id, price, cost) VALUES
    ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 24000, 4500),
    -- One price and one cost for every size; the last one has none of its own.
    ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 20000, 8000),
    ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 20000, 8000),
    ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', NULL, NULL);
UPDATE public.products SET image_url = 'front.jpg' WHERE id = '10000000-0000-0000-0000-000000000001';
INSERT INTO public.product_images VALUES ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'side.jpg');
