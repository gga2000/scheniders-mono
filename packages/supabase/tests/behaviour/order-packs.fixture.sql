-- =============================================================================
-- Fixture for order-packs.test.sql: the shops, orders and permission check the
-- packing station table (20261216013351_order_packs.sql) leans on.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates an auth schema and tables.
-- run.sh loads it into a fresh database, then the migration and the test.
-- =============================================================================

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
-- The signed-in member: the test sets test.uid; the service role has none.
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id)
);
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.orders TO authenticated, service_role;

-- Live: the member's role in the shop holds the permission. Here a member is
-- allowed exactly the permissions named in test.perms for test.tenant.
CREATE FUNCTION public.has_tenant_permission(p_tenant uuid, p_perm text) RETURNS boolean
LANGUAGE sql STABLE AS $$
    SELECT p_tenant::text = current_setting('test.tenant', true)
       AND p_perm = ANY (string_to_array(coalesce(current_setting('test.perms', true), ''), ','))
$$;
GRANT EXECUTE ON FUNCTION public.has_tenant_permission(uuid, text) TO authenticated, service_role;

INSERT INTO public.tenants (id) VALUES
    ('00000000-0000-0000-0000-00000000000a'),
    ('00000000-0000-0000-0000-00000000000b');
INSERT INTO public.orders (id, tenant_id) VALUES
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a'),
    ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a'),
    ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b');
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-0000000000f1');
