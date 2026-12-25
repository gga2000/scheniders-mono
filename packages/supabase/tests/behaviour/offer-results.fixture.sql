-- Throwaway Postgres database shaped like the live tables the offer results
-- page (offer_results, offer_result_detail) reads: orders, the offer and code
-- rows checkout writes, parcels, courier payment files and wallet charges,
-- each with only the columns the functions name. Copied from live
-- (2026-12-24). get_user_tenant_ids and can_see_product_cost are stubs.
-- NEVER run this against Supabase.

-- As live: what a migration makes, the service role may use.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;

CREATE TYPE public.refund_status AS ENUM ('none', 'requested', 'pending', 'refunded', 'rejected');

CREATE TABLE public.tenants (id uuid PRIMARY KEY);

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    -- No row for a non-member, as live: never a null one.
    SELECT m::uuid FROM nullif(current_setting('test.member_of', true), '') m WHERE m IS NOT NULL
$$;
CREATE FUNCTION public.can_see_product_cost(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce(current_setting('test.sees_cost', true), '') = 'yes'
$$;

CREATE TABLE public.products (
    id uuid PRIMARY KEY,
    tenant_id uuid REFERENCES public.tenants(id),
    cost numeric DEFAULT 0
);
CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY,
    product_id uuid NOT NULL REFERENCES public.products(id),
    tenant_id uuid,
    cost numeric
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    order_id text,
    delivered_at timestamptz,
    status text NOT NULL DEFAULT 'new',
    source text,
    items jsonb NOT NULL DEFAULT '[]',
    item_unit_costs numeric[],
    price numeric NOT NULL DEFAULT 0,
    delivery_fee numeric DEFAULT 0,
    discount_amount numeric DEFAULT 0,
    refunded_amount integer NOT NULL DEFAULT 0,
    refund_status public.refund_status NOT NULL DEFAULT 'none',
    rejection_reason text,
    take_kind text,
    abandoned_cart_order_id uuid,
    deleted_at timestamptz,
    is_test boolean DEFAULT false,
    is_return boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    guide_practice boolean NOT NULL DEFAULT false
);

CREATE TABLE public.offers (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    name text
);
CREATE TABLE public.offer_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    order_id uuid,
    source text NOT NULL,
    offer_id uuid NOT NULL,
    placement text NOT NULL,
    event text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.coupon_redemptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    code_lower text NOT NULL,
    phone_normalized text NOT NULL,
    order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    -- Which code and partner brought the order (20261224210307).
    code_id uuid,
    partner_id uuid,
    commission_kind text,
    commission_value integer,
    own_order boolean NOT NULL DEFAULT false,
    UNIQUE (tenant_id, code_lower, order_id)
);
-- Creators; what one earned is under test in the offer-codes suite.
CREATE TABLE public.offer_partners (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id)
);
CREATE TABLE public.order_merge_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    keep_order_id uuid NOT NULL,
    archive_order_id uuid NOT NULL,
    merged_at timestamptz NOT NULL DEFAULT now(),
    undone_at timestamptz
);
CREATE TABLE public.prime_shipments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    order_id uuid NOT NULL REFERENCES public.orders(id),
    shipment_charge integer,
    cancelled_at timestamptz
);
CREATE TABLE public.delivery_imports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid REFERENCES public.tenants(id),
    status text NOT NULL DEFAULT 'pending',
    created_at timestamptz DEFAULT now()
);
CREATE TABLE public.delivery_import_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    import_id uuid NOT NULL REFERENCES public.delivery_imports(id),
    order_id uuid REFERENCES public.orders(id),
    pdf_delivery_fee integer
);
CREATE TABLE public.wallet_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    type text NOT NULL,
    amount_iqd numeric NOT NULL,
    reference_id text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- The plan's lock has its own suite (plan-server-lock); this shop's plan opens offers.
CREATE FUNCTION public.require_plan_feature(p_tenant_id uuid, VARIADIC p_keys text[]) RETURNS void LANGUAGE sql STABLE AS $$ SELECT $$;
