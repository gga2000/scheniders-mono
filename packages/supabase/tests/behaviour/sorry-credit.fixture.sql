-- The coupons fixture (tenants, orders, the order functions' stubs) plus what
-- the sorry credit reads on top: names and roles, an order's own money, and
-- what the real merge and split functions read. A person's role is set per
-- test: test.member_of names their shop, test.admin says they run it.
-- NEVER run this against Supabase: it creates roles and an auth stub.
\ir coupons.fixture.sql

ALTER TABLE public.orders
    ADD COLUMN payment_status text DEFAULT 'cod',
    ADD COLUMN abandoned_cart_at timestamptz,
    ADD COLUMN is_return boolean DEFAULT false,
    ADD COLUMN is_replacement boolean DEFAULT false,
    ADD COLUMN original_order_id uuid,
    ADD COLUMN is_gift boolean,
    ADD COLUMN payer text,
    ADD COLUMN waseet_qr_id text,
    ADD COLUMN refund_status text;
CREATE TABLE public.order_split_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, original_order_id uuid, return_order_id uuid,
    original_before jsonb, split_at timestamptz NOT NULL DEFAULT now(), undone_at timestamptz
);
CREATE TABLE public.order_events (order_id uuid, kind text, data jsonb, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.prime_shipments (order_id uuid, shipment_status text, status_changed_at timestamptz, cancelled_at timestamptz);
CREATE TABLE public.inventory_ledger (tenant_id uuid, order_id uuid, delta_stock integer, delta_open_box integer, reason text, created_at timestamptz);
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, UPDATE ON public.orders TO authenticated;
GRANT SELECT ON public.orders, public.prime_shipments TO service_role;

-- The coupons stub, with the order's money kept too.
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
    INSERT INTO public.orders (tenant_id, order_id, status, phone, items, idempotency_key, price, discount_amount, is_return, original_order_id, received)
    VALUES (_tenant_id, _order_data->>'order_id', coalesce(_order_data->>'status', 'new'),
            _order_data->>'phone', coalesce(_order_data->'items', '[]'::jsonb),
            nullif(_order_data->>'idempotency_key', ''), (_order_data->>'price')::numeric, (_order_data->>'discount_amount')::numeric,
            coalesce((_order_data->>'is_return')::boolean, false), (_order_data->>'original_order_id')::uuid, _order_data)
    RETURNING * INTO _row;
    RETURN to_jsonb(_row);
END;
$$;

CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, display_name text, email text);

-- Only so the migration can be read in; the newest definition replaces it
-- (sorry-credit.functions).
CREATE FUNCTION public.loyalty_phone_key(_phone text) RETURNS text LANGUAGE sql IMMUTABLE AS 'SELECT _phone';

CREATE FUNCTION public.is_tenant_admin(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce(current_setting('test.admin', true), '') = 'yes'
       AND p_tenant_id IN (SELECT public.get_user_tenant_ids())
$$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_permission = 'orders.edit'
       AND coalesce(current_setting('test.viewer', true), '') <> 'yes'
       AND p_tenant_id IN (SELECT public.get_user_tenant_ids())
$$;
