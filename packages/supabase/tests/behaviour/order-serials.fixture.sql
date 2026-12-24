-- =============================================================================
-- Fixture for order-serials.test.sql: the shops, orders, products and checks
-- the serial-per-piece migration (order_serials) leans on.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates an auth schema and tables.
-- run.sh loads it into a fresh database, then the migration and the test.
-- =============================================================================

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN nullif(current_setting('test.uid', true), '') IS NULL THEN 'service_role' ELSE 'authenticated' END
$$;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO anon, authenticated, service_role;
CREATE SCHEMA extensions;

CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE TABLE public.products (id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    order_id text NOT NULL,
    sequence_number integer,
    delivery_order_id text,
    waseet_qr_id text,
    phone text,
    secondary_phone text,
    customer_name text,
    city text,
    address_details text,
    notes text,
    original_order_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.orders TO authenticated, service_role;

-- Live formulas (20261116152931); here only what the search calls.
CREATE FUNCTION public.search_fold_phone(_phone text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT regexp_replace(regexp_replace(_phone, '\D', '', 'g'), '^0', '')
$$;
CREATE FUNCTION public.search_fold_arabic(_text text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT lower(btrim(_text))
$$;

-- Live: the member's role in the shop holds the permission. Here a member is
-- in test.tenant and holds exactly the permissions named in test.perms.
CREATE FUNCTION public.has_tenant_permission(p_tenant uuid, p_perm text) RETURNS boolean
LANGUAGE sql STABLE AS $$
    SELECT p_tenant::text = current_setting('test.tenant', true)
       AND p_perm = ANY (string_to_array(coalesce(current_setting('test.perms', true), ''), ','))
$$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.tenant', true), '')::uuid
$$;
GRANT EXECUTE ON FUNCTION public.has_tenant_permission(uuid, text), public.get_user_tenant_ids() TO authenticated, service_role;

INSERT INTO public.tenants (id) VALUES
    ('00000000-0000-0000-0000-00000000000a'),
    ('00000000-0000-0000-0000-00000000000b');
INSERT INTO public.products (id, tenant_id, name) VALUES
    ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'Phone'),
    ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'Charger');
INSERT INTO public.orders (id, tenant_id, order_id, sequence_number, customer_name, phone, city) VALUES
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', '4261200001', 1, 'Ahmed', '07701234567', 'Baghdad'),
    ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '4261200002', 2, 'Sara', '07707654321', 'Basra'),
    ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', '4261200009', 1, 'Omar', '07709999999', 'Erbil');
INSERT INTO auth.users (id) VALUES
    ('00000000-0000-0000-0000-0000000000f1'),
    ('00000000-0000-0000-0000-0000000000f2');
