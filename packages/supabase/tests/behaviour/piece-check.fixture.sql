-- =============================================================================
-- Fixture for piece-check.test.sql: the shops, products, sizes and orders
-- «فحص القطعة الأصلية» (20261224235500_piece_check) reads, under the
-- serial-per-piece migration it stands on.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates an auth schema and tables.
-- run.sh loads it into a fresh database, then the migrations and the test.
-- =============================================================================

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated' $$;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO anon, authenticated, service_role;
CREATE SCHEMA extensions;

CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE TABLE public.products (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    name text NOT NULL,
    display_name text,
    image_url text,
    size_ml integer
);
CREATE TABLE public.product_variants (id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE, name text NOT NULL);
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
    status text NOT NULL,
    is_return boolean,
    original_order_id uuid,
    deleted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.orders, public.products, public.product_variants TO service_role;
GRANT SELECT, DELETE ON public.products TO authenticated;

-- The limiter of 20260909150000_int4_api_rate_limit.
CREATE TABLE public.api_rate_limits (
    bucket_key text PRIMARY KEY,
    window_start timestamptz NOT NULL DEFAULT now(),
    request_count integer NOT NULL DEFAULT 0
);

-- What the serials migration's order search calls.
CREATE FUNCTION public.search_fold_phone(_phone text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT _phone $$;
CREATE FUNCTION public.search_fold_arabic(_text text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT _text $$;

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
