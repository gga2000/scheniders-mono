-- order-path.fixture.sql plus the columns and tables that refunds, stock counts
-- and today's stock read.
\ir order-path.fixture.sql

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
CREATE OR REPLACE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$ SELECT '10000000-0000-4000-8000-000000000001'::uuid $$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, settings jsonb);
ALTER TABLE public.products
  ADD COLUMN name text NOT NULL DEFAULT 'p', ADD COLUMN short_name text, ADD COLUMN sku text, ADD COLUMN image_url text,
  ADD COLUMN tag_color text, ADD COLUMN price numeric, ADD COLUMN is_filler boolean NOT NULL DEFAULT false,
  ADD COLUMN is_supply boolean NOT NULL DEFAULT false, ADD COLUMN is_archived boolean DEFAULT false,
  ADD COLUMN low_stock_threshold integer, ADD COLUMN display_order integer;
ALTER TABLE public.product_variants
  ADD COLUMN product_id uuid, ADD COLUMN name text, ADD COLUMN sku text, ADD COLUMN image_url text, ADD COLUMN price numeric,
  ADD COLUMN is_enabled boolean DEFAULT true, ADD COLUMN low_stock_threshold integer;
ALTER TABLE public.orders
  ALTER COLUMN id SET DEFAULT gen_random_uuid(), ADD COLUMN sequence_number bigint, ADD COLUMN customer_name text, ADD COLUMN phone text,
  ADD COLUMN secondary_phone text, ADD COLUMN city text, ADD COLUMN address_details text, ADD COLUMN governorate_code text,
  ADD COLUMN validated_governorate_code text, ADD COLUMN source text;
ALTER TABLE public.order_events ADD COLUMN tenant_id uuid, ADD COLUMN actor_name text;
ALTER TABLE public.after_sale_items
  ADD COLUMN original_order_id uuid, ADD COLUMN original_line_index integer, ADD COLUMN product_id uuid, ADD COLUMN variant_id uuid,
  ADD COLUMN name text, ADD COLUMN variant_name text, ADD COLUMN unit_price integer, ADD COLUMN expects_back boolean;
CREATE TABLE public.after_sale_adjustments (tenant_id uuid, order_id uuid, kind text, amount integer);
CREATE TABLE public.inventory_history (
    product_id uuid, tenant_id uuid, change_type text, quantity_change integer, quantity_before integer, quantity_after integer,
    notes text, changed_by text
);

-- Saves what create_after_sale_order hands over; the real one has its own suite.
CREATE FUNCTION public.create_order_atomic(_o jsonb, _tenant_id uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$
  INSERT INTO public.orders (tenant_id, order_id, status, items, price, delivery_fee, is_return, is_replacement, original_order_id)
  VALUES (_tenant_id, _o->>'order_id', _o->>'status', _o->'items', (_o->>'price')::numeric, (_o->>'delivery_fee')::numeric,
          (_o->>'is_return')::boolean, (_o->>'is_replacement')::boolean, (_o->>'original_order_id')::uuid)
  RETURNING jsonb_build_object('id', id, 'order_id', order_id, 'price', price)
$$;

-- As live: the server role reaches every table and function here.
GRANT USAGE ON SCHEMA public, auth TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
