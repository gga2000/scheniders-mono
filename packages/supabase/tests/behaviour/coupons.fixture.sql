-- Throwaway Postgres 16 database shaped like the live objects the discount
-- code use limits touch (security week #7, migration
-- 20261129190300_coupon_use_limits): tenants and orders (only the columns
-- create_storefront_order and the counted-uses view read), and
-- order_status_history for order_was_delivered. Columns copied from the live
-- project (information_schema, 2026-11-29).
-- create_order_atomic, take_lock_order_slot, get_user_tenant_ids and auth are
-- stubs; normalize_phone, loyalty_phone_key and order_was_delivered are the
-- migrations' own definitions (coupons.functions).
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
-- The caller is set per test with set_config('test.role' / 'test.uid').
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    name text
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    order_id text,
    status text NOT NULL DEFAULT 'new',
    phone text,
    items jsonb DEFAULT '[]'::jsonb,
    idempotency_key text,
    deleted_at timestamptz,
    is_test boolean DEFAULT false,
    delivered_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    -- Test only: the _order_data create_order_atomic was handed.
    received jsonb
);

CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL,
    tenant_id uuid,
    from_status text,
    to_status text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Replaced by the migrations' definition (coupons.functions); here only so
-- the migration's view can be created against it.
CREATE FUNCTION public.order_was_delivered(p_order_id uuid, p_delivered_at timestamptz)
RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT p_delivered_at IS NOT NULL $$;

-- Inserts the order (a same-key resend returns the first one, as live).
CREATE FUNCTION public.create_order_atomic(_order_data jsonb, _tenant_id uuid) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
    _row public.orders%ROWTYPE;
BEGIN
    SELECT * INTO _row FROM public.orders
     WHERE tenant_id = _tenant_id AND idempotency_key = nullif(_order_data->>'idempotency_key', '');
    IF FOUND THEN
        RETURN to_jsonb(_row) || jsonb_build_object('idempotent_replay', true);
    END IF;
    INSERT INTO public.orders (tenant_id, order_id, status, phone, items, idempotency_key, received)
    VALUES (_tenant_id, _order_data->>'order_id', coalesce(_order_data->>'status', 'new'),
            _order_data->>'phone', coalesce(_order_data->'items', '[]'::jsonb),
            nullif(_order_data->>'idempotency_key', ''), _order_data)
    RETURNING * INTO _row;
    RETURN to_jsonb(_row);
END;
$$;

-- A store is paused for billing while test.paused names it.
CREATE FUNCTION public.take_lock_order_slot(_tenant_id uuid) RETURNS boolean LANGUAGE sql AS $$
    SELECT _tenant_id IS DISTINCT FROM nullif(current_setting('test.paused', true), '')::uuid
$$;

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;
