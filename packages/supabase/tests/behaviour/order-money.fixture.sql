-- Tables and stubs for order-money.test.sql: the sale day, the refund day, the
-- frozen cost, merge, split, refunds and Prime approvals of one order.
-- LOCAL THROWAWAY POSTGRES ONLY.
CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'service_role'::text $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid WHERE false $$;
CREATE FUNCTION public.mask_order_margin(_row jsonb, _tenant_id uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT _row $$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, settings jsonb);
CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, name text, short_name text, sku text,
    price numeric, cost numeric, image_url text, tag_color text, stock_quantity integer DEFAULT 0, open_box_quantity integer DEFAULT 0,
    sell_unit text, unit_step numeric(4, 2)
);
CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, product_id uuid, name text, price numeric, cost numeric,
    image_url text, is_enabled boolean DEFAULT true, stock_quantity integer DEFAULT 0, open_box_quantity integer DEFAULT 0
);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid, order_id text UNIQUE, sequence_number integer, status text, items jsonb,
    price numeric, discount_amount numeric, delivery_fee numeric, payment_status text,
    is_gift boolean, payer text, is_return boolean DEFAULT false, is_replacement boolean DEFAULT false,
    original_order_id uuid, is_archived boolean DEFAULT false, is_test boolean DEFAULT false, take_kind text,
    guide_practice boolean NOT NULL DEFAULT false, notes text, rejection_reason text, reason_id uuid,
    customer_name text, phone text, secondary_phone text, city text, address_details text,
    governorate_code text, validated_governorate_code text, source text, priority text,
    last_status_changed_by_name text, last_status_changed_by_avatar text,
    needs_attention boolean, attention_reasons text[], delivery_note text,
    last_batch_id uuid, delivery_order_id text, printed_at timestamptz, print_count integer, idempotency_key text, waseet_qr_id text,
    refund_status text, product_cost numeric, item_unit_costs numeric[],
    delivered_at timestamptz, completed_at timestamptz, cancelled_at timestamptz, refund_paid_at timestamptz, deleted_at timestamptz,
    created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.order_status_history (
    id bigserial PRIMARY KEY, order_id uuid, tenant_id uuid, from_status text, to_status text,
    changed_at timestamptz DEFAULT now(), changed_by text, notes text
);
CREATE TABLE public.order_events (id bigserial PRIMARY KEY, tenant_id uuid, order_id uuid, kind text, actor_id uuid, actor_name text, data jsonb, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.order_reasons (id uuid PRIMARY KEY, tenant_id uuid, kind text);
CREATE TABLE public.inventory_ledger (
    id bigserial PRIMARY KEY, tenant_id uuid, product_id uuid, variant_id uuid, order_id uuid,
    delta_reserved integer, delta_stock integer, delta_open_box integer, reason text, created_at timestamptz DEFAULT now()
);
CREATE TABLE public.order_merge_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, keep_order_id uuid, archive_order_id uuid,
    keep_before jsonb, archive_before jsonb, merged_by text, undone_at timestamptz
);
CREATE TABLE public.order_split_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, original_order_id uuid, return_order_id uuid,
    original_before jsonb, split_at timestamptz NOT NULL DEFAULT now(), undone_at timestamptz
);
CREATE TABLE public.after_sale_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, order_id uuid, original_order_id uuid, direction text,
    original_line_index integer, product_id uuid, variant_id uuid, name text, variant_name text,
    unit_price integer, qty integer, amount integer, expects_back boolean
);
CREATE TABLE public.after_sale_adjustments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, order_id uuid, kind text, amount integer);
CREATE TABLE public.prime_shipments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, order_id uuid, case_id bigint,
    shipment_status text, status_changed_at timestamptz, cancelled_at timestamptz
);
CREATE TABLE public.delivery_imports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, receipt_number text, payment_date timestamptz, receiving_agent text,
    total_orders integer, total_amount bigint, status text, imported_by uuid, confirmed_by uuid, confirmed_at timestamptz,
    raw_data jsonb, processed_count integer, skipped_count integer, created_at timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX uq_delivery_imports_tenant_receipt ON public.delivery_imports (tenant_id, receipt_number) WHERE status <> 'cancelled';
CREATE TABLE public.delivery_import_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, import_id uuid, order_id uuid, pdf_row_number integer,
    pdf_shipment_number text, pdf_amount integer, pdf_delivery_fee integer, pdf_net_amount integer, match_category text,
    match_details jsonb, action text, previous_status text, new_status text, previous_values jsonb
);

-- Stub: the live create_order_atomic checks stock and numbers; here only the row matters.
CREATE FUNCTION public.create_order_atomic(_order jsonb, _tenant_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r public.orders%ROWTYPE;
BEGIN
    r := jsonb_populate_record(NULL::public.orders, _order);
    r.id := gen_random_uuid(); r.tenant_id := _tenant_id;
    r.is_return := coalesce(r.is_return, false); r.guide_practice := false; r.is_archived := false; r.is_test := false;
    INSERT INTO public.orders SELECT r.*;
    RETURN to_jsonb(r);
END $$;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, UPDATE ON public.orders TO authenticated;
-- The server's own rights, as live.
GRANT USAGE ON SCHEMA public, auth TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
