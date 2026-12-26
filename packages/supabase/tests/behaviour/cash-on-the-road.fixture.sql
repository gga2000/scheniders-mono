-- Throwaway Postgres 16 database shaped like the live objects that count the
-- money on the road (audit E-01, E-10): finance_summary_core's road (Finances)
-- and cash_on_the_road_core / get_cash_on_the_road (both pages since E-01).
-- Columns copied from the live project (information_schema, 2026-11-29); tables
-- carry only what the functions read. get_user_tenant_ids, is_tenant_admin,
-- has_tenant_permission and tenant_billing_lock are stubs read from settings.
--
-- finance_summary_core comes from cash-on-the-road.migrations: its newest file
-- writes it out in full, with the grants the suites check.
-- NEVER run this against Supabase: it creates roles.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    order_id text,
    customer_name text,
    status text NOT NULL DEFAULT 'new',
    price numeric,
    delivery_fee numeric,
    payment_status text,
    is_gift boolean,
    payer text,
    items jsonb DEFAULT '[]'::jsonb,
    item_unit_costs numeric[],
    delivered_at timestamptz,
    completed_at timestamptz,
    refund_paid_at timestamptz,
    deleted_at timestamptz,
    is_return boolean DEFAULT false,
    is_test boolean DEFAULT false,
    take_kind text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL,
    tenant_id uuid,
    from_status text,
    to_status text NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.prime_shipments (
    order_id uuid NOT NULL UNIQUE,
    tenant_id uuid NOT NULL,
    shipment_status text,
    shipment_charge integer,
    receipt_amount_iqd bigint,
    payment_id bigint,
    cancelled_at timestamptz,
    status_changed_at timestamptz
);

CREATE TABLE public.prime_connections (
    tenant_id uuid PRIMARY KEY
);

CREATE TABLE public.delivery_imports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    status text NOT NULL,
    receipt_number text,
    actual_amount_received integer,
    total_amount integer,
    payment_date timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.delivery_import_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    import_id uuid NOT NULL,
    order_id uuid,
    pdf_amount integer,
    pdf_net_amount integer,
    pdf_delivery_fee integer
);

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    name text,
    sku text,
    cost numeric,
    image_url text,
    stock_quantity integer,
    is_archived boolean DEFAULT false,
    product_type text DEFAULT 'physical'
);

CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    cost numeric,
    stock_quantity integer
);

CREATE TABLE public.expenses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    expense_date date NOT NULL,
    category text,
    amount numeric
);

CREATE TABLE public.payroll_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    status text,
    paid_at timestamptz,
    amount_paid numeric,
    net_salary numeric
);

CREATE TABLE public.salary_advances (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    amount numeric,
    carried_from_payroll_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.after_sale_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    order_id uuid NOT NULL,
    original_order_id uuid NOT NULL,
    direction text NOT NULL,
    original_line_index integer,
    product_id uuid,
    variant_id uuid,
    qty integer NOT NULL,
    disposition text,
    settled_at timestamptz
);

-- Stubs. The caller is set per test with set_config('test.member_of' / 'test.admin_of' / ...).
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;

CREATE FUNCTION public.is_tenant_admin(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id IS NOT DISTINCT FROM nullif(current_setting('test.admin_of', true), '')::uuid
$$;

CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean
LANGUAGE sql STABLE AS $$
    SELECT p_permission = 'system.financials.view'
       AND p_tenant_id IS NOT DISTINCT FROM nullif(current_setting('test.finance_viewer_of', true), '')::uuid
$$;

CREATE FUNCTION public.tenant_billing_lock(p_tenant_id uuid) RETURNS TABLE (reason text, since timestamptz)
LANGUAGE sql STABLE AS $$
    SELECT 'unpaid'::text, now()
    WHERE p_tenant_id IS NOT DISTINCT FROM nullif(current_setting('test.locked', true), '')::uuid
$$;
