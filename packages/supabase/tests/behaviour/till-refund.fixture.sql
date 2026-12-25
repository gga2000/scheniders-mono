-- The till's tables plus what a refund writes: the refund order's lines, the
-- stock it brings back, the saved requests.
-- NEVER run this against Supabase: it creates roles and an auth stub.
\ir till-sale.fixture.sql
ALTER TABLE public.tenants ADD COLUMN settings jsonb NOT NULL DEFAULT '{}';
ALTER TABLE public.till_settings
  ADD COLUMN return_days integer NOT NULL DEFAULT 7, ADD COLUMN pin_for_refunds boolean NOT NULL DEFAULT true;
ALTER TABLE public.products ADD COLUMN open_box_quantity integer DEFAULT 0, ADD COLUMN short_name text, ADD COLUMN sell_unit text, ADD COLUMN unit_step numeric;
ALTER TABLE public.product_variants ADD COLUMN open_box_quantity integer DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN reason_id uuid, ADD COLUMN rejection_reason text;
CREATE TABLE public.order_reasons (id uuid, tenant_id uuid, kind text);
CREATE TABLE public.order_split_log (original_order_id uuid, undone_at timestamptz);
CREATE TABLE public.order_events (tenant_id uuid, order_id uuid, kind text, actor_id uuid, actor_name text, data jsonb);
CREATE TABLE public.after_sale_adjustments (tenant_id uuid, order_id uuid, kind text, amount integer);
CREATE TABLE public.after_sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, order_id uuid NOT NULL, original_order_id uuid, direction text, original_line_index integer,
  product_id uuid, variant_id uuid, name text, variant_name text, unit_price integer, qty integer, amount integer, expects_back boolean,
  condition text, disposition text, received_at timestamptz, received_by text, inspected_note text, settled_at timestamptz
);
CREATE TABLE public.inventory_ledger (tenant_id uuid, product_id uuid, variant_id uuid, order_id uuid, delta_reserved integer, delta_stock integer, delta_open_box integer, reason text);
CREATE TABLE public.write_requests (tenant_id uuid, request_id uuid, kind text, result jsonb, created_at timestamptz DEFAULT now(), PRIMARY KEY (tenant_id, request_id, kind));
CREATE FUNCTION public.has_tenant_permission(uuid, text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
-- The PIN itself has its own rules; here 1234 is every manager's.
CREATE FUNCTION public.check_till_pin(uuid, uuid, p_pin text) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pin = '1234' THEN 'ok' ELSE 'wrong' END $$;
GRANT USAGE ON SCHEMA public, auth TO authenticated, service_role;
