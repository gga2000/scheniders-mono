-- The two saved-filter tables with their live policies (2026-12-25).
-- NEVER run this against Supabase: it creates an auth stub.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.member_of', true), '')::uuid $$;
CREATE FUNCTION public.has_tenant_permission(p_tenant uuid, p_perm text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant IN (SELECT public.get_user_tenant_ids()) AND p_perm = nullif(current_setting('test.may', true), '')
$$;
CREATE TABLE public.filter_presets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, filters jsonb NOT NULL DEFAULT '{}', page text NOT NULL DEFAULT 'orders', created_by text, created_at timestamptz NOT NULL DEFAULT now(), tenant_id uuid);
CREATE TABLE public.customer_filter_presets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, user_id text, filters jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), tenant_id uuid);
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['filter_presets', 'customer_filter_presets'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "tenant_isolation_select" ON public.%I FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()))', t);
    EXECUTE format('CREATE POLICY "tenant_isolation_insert" ON public.%I FOR INSERT WITH CHECK (tenant_id IN (SELECT public.get_user_tenant_ids()))', t);
    EXECUTE format('CREATE POLICY "tenant_isolation_update" ON public.%I FOR UPDATE USING (tenant_id IN (SELECT public.get_user_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.get_user_tenant_ids()))', t);
    EXECUTE format('CREATE POLICY "tenant_isolation_delete" ON public.%I FOR DELETE USING (tenant_id IN (SELECT public.get_user_tenant_ids()))', t);
  END LOOP;
END $$;
GRANT USAGE ON SCHEMA auth, public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.filter_presets, public.customer_filter_presets TO authenticated;
