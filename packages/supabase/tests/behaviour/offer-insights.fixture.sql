-- Throwaway Postgres database shaped like the live objects «فيرمي لاحظ»
-- (offer_insights) reads, and the table its «مو هسه» writes: orders with the
-- columns it filters on and row level security by membership, and
-- offer_suggestion_dismissals with its live policies. Copied from live
-- (2026-12-08). get_user_tenant_ids and has_tenant_permission are stubs.
-- NEVER run this against Supabase: it creates an auth stub.

-- As on Supabase: a function made in public is open to the API roles until a
-- migration takes it away, so our server keeps what a REVOKE FROM PUBLIC leaves.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;

CREATE TABLE public.tenants (id uuid PRIMARY KEY);

CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.member_of', true), '')::uuid
$$;
CREATE FUNCTION public.has_tenant_permission(p_tenant uuid, p_perm text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant = nullif(current_setting('test.member_of', true), '')::uuid
       AND coalesce(current_setting('test.can_edit', true), '') = 'yes'
$$;

-- test.role = 'service_role' is our server (live reads the caller's token, so
-- the answer is the same inside a definer function); test.sees_cost = 'no' is
-- a member who may not see costs.
CREATE FUNCTION public.is_internal_caller() RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce(current_setting('test.role', true), '') = 'service_role'
$$;
CREATE FUNCTION public.can_see_product_cost(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce(current_setting('test.sees_cost', true), '') <> 'no'
$$;

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid REFERENCES public.tenants(id),
    phone text,
    status text NOT NULL DEFAULT 'new',
    items jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    is_test boolean DEFAULT false,
    guide_practice boolean DEFAULT false,
    is_return boolean DEFAULT false,
    is_replacement boolean DEFAULT false
);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY orders_member_read ON public.orders FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
GRANT SELECT ON public.orders TO authenticated;

-- As live (20261207234615_offers_phase2_dates_insights.sql), without the
-- auth.users foreign key.
CREATE TABLE public.offer_suggestion_dismissals (
    tenant_id      uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    suggestion_key text NOT NULL CHECK (char_length(suggestion_key) BETWEEN 1 AND 200),
    until          timestamptz NOT NULL,
    dismissed_by   uuid DEFAULT auth.uid(),
    created_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, suggestion_key)
);
ALTER TABLE public.offer_suggestion_dismissals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "offer_suggestion_dismissals_select" ON public.offer_suggestion_dismissals
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY "offer_suggestion_dismissals_insert" ON public.offer_suggestion_dismissals
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
CREATE POLICY "offer_suggestion_dismissals_update" ON public.offer_suggestion_dismissals
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
GRANT SELECT, INSERT, UPDATE ON public.offer_suggestion_dismissals TO authenticated;

-- offer_insights (in offer-insights.migrations) calls normalize_phone; this
-- stub lets the migration run, and the newest real definition replaces it
-- (offer-insights.functions).
CREATE FUNCTION public.normalize_phone(input_phone text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT input_phone $$;

-- What save_quantity_ladder reads and writes (cost columns are hidden from
-- members without the cost permission live; the function runs as its owner).
CREATE TABLE public.products (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    cost numeric
);
CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES public.products(id),
    cost numeric,
    is_enabled boolean
);
CREATE TABLE public.product_tiered_pricing (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES public.products(id),
    tenant_id uuid,
    min_quantity integer NOT NULL,
    max_quantity integer,
    price numeric NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
