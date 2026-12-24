-- Throwaway database for the small per-row rules made cheaper on 24 Dec 2026:
-- the billing and trial rules on an order, and the order_reasons policies.
-- Shaped like live. NEVER run this against Supabase.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    label text NOT NULL,
    status text NOT NULL,
    is_test boolean,
    guide_practice boolean,
    take_kind text,
    till_session_id uuid,
    deleted_at timestamptz
);

CREATE TABLE public.test_members (user_id uuid, tenant_id uuid, role text);
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT tenant_id FROM public.test_members WHERE user_id = auth.uid()
$$;
CREATE FUNCTION public.is_tenant_admin(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT EXISTS (SELECT 1 FROM public.test_members
                    WHERE user_id = auth.uid() AND tenant_id = p_tenant_id AND role = 'admin')
$$;

CREATE TABLE public.order_reasons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    label_ar text NOT NULL
);
ALTER TABLE public.order_reasons ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_reasons_select ON public.order_reasons FOR SELECT
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY order_reasons_write ON public.order_reasons FOR ALL
    USING (public.is_tenant_admin(tenant_id)) WITH CHECK (public.is_tenant_admin(tenant_id));

GRANT USAGE ON SCHEMA public, auth TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_reasons TO authenticated;
GRANT SELECT ON public.orders TO service_role;
