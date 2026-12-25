-- Throwaway database shaped like the live objects get_shop_records reads:
-- the columns of orders that it looks at (copied from
-- the live project, 2026-12-24). Who belongs to a shop is a stub read from
-- settings.
-- NEVER run this against Supabase.

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    order_id text,
    customer_name text,
    city text,
    price numeric,
    status text NOT NULL DEFAULT 'new',
    created_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    is_archived boolean NOT NULL DEFAULT false,
    is_return boolean DEFAULT false,
    is_test boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    take_kind text
);

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_select ON public.orders FOR SELECT
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
GRANT SELECT ON public.orders TO authenticated;
