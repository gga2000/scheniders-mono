-- Throwaway database shaped like the live objects the shop's road reads:
-- tenants, and the columns of orders that get_shop_road looks at (copied from
-- the live project, 2026-12-25). The two tables and their rules come from the
-- migration itself (shop-road.migrations). Who belongs to a shop, who manages
-- it, and who may see its money, are stubs read from settings.
-- NEVER run this against Supabase.

CREATE TABLE public.tenants (id uuid PRIMARY KEY);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'delivered',
    delivered_at timestamptz,
    completed_at timestamptz,
    deleted_at timestamptz,
    is_archived boolean NOT NULL DEFAULT false,
    is_return boolean DEFAULT false,
    is_test boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    take_kind text
);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;
CREATE FUNCTION public.is_tenant_admin(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id = nullif(current_setting('test.admin_of', true), '')::uuid
$$;
CREATE FUNCTION public.can_view_dashboard_money(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id = nullif(current_setting('test.money_of', true), '')::uuid
$$;
