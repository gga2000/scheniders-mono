-- Throwaway database shaped like the live tables the Prime returns numbers
-- read: tenants, orders and prime_shipments (only the columns they touch),
-- with the member-read rule on both. test.tenant names the caller's store.
-- NEVER run this against Supabase.

CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.tenant', true), '')::uuid
$$;

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    status text NOT NULL,
    rejection_reason text,
    items jsonb
);
CREATE TABLE public.prime_shipments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    order_id uuid NOT NULL REFERENCES public.orders(id),
    shipment_status text,
    step_code text,
    return_reason text,
    cancelled_at timestamptz,
    sent_at timestamptz NOT NULL DEFAULT now(),
    status_changed_at timestamptz
);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prime_shipments ENABLE ROW LEVEL SECURITY;
CREATE POLICY orders_member_read ON public.orders FOR SELECT TO authenticated USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY prime_shipments_member_read ON public.prime_shipments FOR SELECT TO authenticated USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
GRANT SELECT ON public.orders, public.prime_shipments TO authenticated, service_role;
-- Live default rights: the server may call every new function.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;
