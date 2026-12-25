-- Throwaway Postgres 16 database with the few objects the price lists touch
-- (20261224234500_price_lists): shops, products and orders, with only the
-- columns the functions read. auth and the two member checks are stubs: a
-- person's shop is test.member_of, and test.viewer makes them unable to edit.
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, name text);
CREATE TABLE public.products (
    id        uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id)
);
CREATE TABLE public.orders (
    id         uuid PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id),
    deleted_at timestamptz
);
GRANT SELECT ON public.products, public.orders TO service_role;

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_permission = 'products.edit'
       AND coalesce(current_setting('test.viewer', true), '') <> 'yes'
       AND p_tenant_id IN (SELECT public.get_user_tenant_ids())
$$;
