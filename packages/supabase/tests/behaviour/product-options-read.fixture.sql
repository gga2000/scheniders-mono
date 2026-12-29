-- Fixture for product-options-read.test.sql: only what 20261225120333 reads,
-- shaped like live (25 Dec 2026).
-- NEVER run this against Supabase: run.sh loads it into a throwaway database.
CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'suspended', 'cancelled');
CREATE TABLE public.tenants (id uuid PRIMARY KEY, status public.tenant_status NOT NULL DEFAULT 'active');
CREATE TABLE public.products (
    id uuid PRIMARY KEY, tenant_id uuid REFERENCES public.tenants, name text,
    is_visible boolean DEFAULT true, is_archived boolean DEFAULT false, is_supply boolean DEFAULT false);
CREATE TABLE public.product_options (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, product_id uuid REFERENCES public.products,
    name text, option_type text, "values" jsonb, values_metadata jsonb);
ALTER TABLE public.product_options ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.tenants, public.products TO anon, authenticated;
GRANT ALL ON public.product_options TO anon, authenticated;

-- The signed-in person's shop, set by the test. As live: a member reads and changes only their own.
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.shop', true), '')::uuid $$;
CREATE POLICY tenant_isolation_select ON public.product_options FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY product_options_update ON public.product_options FOR UPDATE TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
