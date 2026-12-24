-- Throwaway database for the offer codes, partners and offer limits suite
-- (migration 20261224180500). It starts from the discount code suite's
-- fixture (orders, merges, the checkout's helpers) and adds what the new
-- functions read: the shop's products, permissions, expenses, and the order
-- columns the money rule names. Columns copied from live (2026-12-24).
-- NEVER run this against Supabase.
\ir coupons.fixture.sql

-- As on live, where the service role has every right on the orders tables.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT SELECT ON public.tenants TO anon;

CREATE TYPE public.refund_status AS ENUM ('none', 'requested', 'pending', 'refunded', 'rejected');
ALTER TABLE public.tenants ADD COLUMN status text NOT NULL DEFAULT 'active';
ALTER TABLE public.orders
    ADD COLUMN source text DEFAULT 'storefront',
    ADD COLUMN item_unit_costs numeric[],
    ADD COLUMN refunded_amount integer NOT NULL DEFAULT 0,
    ADD COLUMN refund_status public.refund_status NOT NULL DEFAULT 'none',
    ADD COLUMN take_kind text,
    ADD COLUMN abandoned_cart_order_id uuid,
    ADD COLUMN is_return boolean DEFAULT false,
    ADD COLUMN is_replacement boolean DEFAULT false,
    ADD COLUMN guide_practice boolean NOT NULL DEFAULT false;

CREATE TABLE public.products (
    id uuid PRIMARY KEY,
    tenant_id uuid REFERENCES public.tenants(id),
    slug text,
    price numeric,
    website_price numeric,
    cost numeric DEFAULT 0,
    is_archived boolean DEFAULT false,
    is_supply boolean DEFAULT false
);
CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY,
    product_id uuid NOT NULL REFERENCES public.products(id),
    tenant_id uuid,
    cost numeric,
    is_enabled boolean DEFAULT true
);
CREATE TABLE public.expenses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    expense_date date NOT NULL,
    category text NOT NULL,
    description text,
    amount numeric NOT NULL,
    notes text,
    source text,
    external_key text
);
CREATE UNIQUE INDEX expenses_tenant_external_key_uidx ON public.expenses (tenant_id, external_key) WHERE external_key IS NOT NULL;
CREATE TABLE public.prime_shipments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, order_id uuid, shipment_charge integer, cancelled_at timestamptz);
CREATE TABLE public.delivery_imports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, status text, created_at timestamptz DEFAULT now());
CREATE TABLE public.delivery_import_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), import_id uuid, order_id uuid, pdf_delivery_fee integer);
CREATE TABLE public.wallet_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, type text, amount_iqd numeric, reference_id text,
    created_at timestamptz NOT NULL DEFAULT now());

-- test.member_of names the caller's shop, test.can lists what they may do.
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id::text = current_setting('test.member_of', true)
       AND p_permission = ANY (string_to_array(coalesce(current_setting('test.can', true), ''), ','))
$$;
CREATE FUNCTION public.can_see_product_cost(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;

-- From migration 20261107154658.
CREATE FUNCTION public.enforce_parent_same_tenant() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_ref text := to_jsonb(NEW) ->> TG_ARGV[0];
  v_parent uuid;
BEGIN
  IF v_ref IS NULL THEN RETURN NEW; END IF;
  EXECUTE format('SELECT tenant_id FROM public.%I WHERE %I = $1::%s', TG_ARGV[1], TG_ARGV[2], TG_ARGV[3]) INTO v_parent USING v_ref;
  IF v_parent IS DISTINCT FROM NEW.tenant_id THEN
    RAISE EXCEPTION 'linked record belongs to another store' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

-- A stored column of offer_partners uses it, so it must exist before the
-- migration; the newest body replaces it right after.
CREATE FUNCTION public.loyalty_phone_key(_phone text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN _phone ~ '^07[0-9]{9}$' THEN _phone END
$$;

-- As the suite's own stub, plus the price and delivery the order carries.
CREATE OR REPLACE FUNCTION public.create_order_atomic(_order_data jsonb, _tenant_id uuid) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
    _row public.orders%ROWTYPE;
BEGIN
    SELECT * INTO _row FROM public.orders
     WHERE tenant_id = _tenant_id AND idempotency_key = nullif(_order_data->>'idempotency_key', '');
    IF FOUND THEN
        RETURN to_jsonb(_row) || jsonb_build_object('idempotent_replay', true);
    END IF;
    INSERT INTO public.orders (tenant_id, order_id, status, phone, items, idempotency_key, received, price, delivery_fee)
    VALUES (_tenant_id, _order_data->>'order_id', coalesce(_order_data->>'status', 'new'),
            _order_data->>'phone', coalesce(_order_data->'items', '[]'::jsonb),
            nullif(_order_data->>'idempotency_key', ''), _order_data,
            (_order_data->>'price')::numeric, coalesce((_order_data->>'delivery_fee')::numeric, 0))
    RETURNING * INTO _row;
    RETURN to_jsonb(_row);
END;
$$;

-- The plan lock (20261224161305): the shop's plan opens the offers tool unless
-- test.plan_closed says otherwise.
CREATE OR REPLACE FUNCTION public.require_plan_feature(p_tenant_id uuid, VARIADIC p_keys text[]) RETURNS void LANGUAGE plpgsql STABLE AS $$
BEGIN
    IF current_setting('test.plan_closed', true) = 'on' THEN
        RAISE EXCEPTION 'plan_locked_%', p_keys[1] USING ERRCODE = 'P0001';
    END IF;
END;
$$;
CREATE OR REPLACE FUNCTION public.plan_tool_row_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM public.require_plan_feature(NEW.tenant_id, TG_ARGV[0]);
    RETURN NEW;
END;
$$;
