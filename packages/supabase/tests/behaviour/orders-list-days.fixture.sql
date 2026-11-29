-- Throwaway Postgres 16 database shaped like the live objects the orders date
-- picker counts from (audit E-04): get_orders_list_days, and get_orders_per_day
-- beside it (the ads page's "orders placed" rule, unchanged). Columns copied
-- from the live project (information_schema, 2026-11-29); the table carries
-- only what the functions read. The orders row policy is live's
-- tenant_isolation_select; get_user_tenant_ids is a stub read from a setting.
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
    status text NOT NULL DEFAULT 'new',
    created_at timestamptz NOT NULL DEFAULT now(),
    scheduled_date date,
    deleted_at timestamptz,
    is_archived boolean DEFAULT false,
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
