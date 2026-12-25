-- Throwaway Postgres 16 database for fermi_caught («فيرمي انتبهلك هالأسبوع»
-- on Home). Its migration is loaded whole (fermi-caught.migrations) for the
-- event kinds and the grants. Columns and row rules copied from the live
-- orders, order_events and order_status_history (25 Dec 2026), only what the
-- function reads. auth.uid and get_user_tenant_ids are stubs, set per test.
-- NEVER run this against Supabase: it creates an auth schema.

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;

CREATE TABLE public.test_members (user_id uuid NOT NULL, tenant_id uuid NOT NULL);
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
    SELECT tenant_id FROM public.test_members WHERE user_id = auth.uid()
$$;

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    order_id text NOT NULL,
    customer_name text NOT NULL,
    status text NOT NULL DEFAULT 'new',
    is_test boolean DEFAULT false,
    shield_snapshot jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz
);

CREATE TABLE public.order_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    order_id uuid NOT NULL REFERENCES public.orders (id),
    kind text NOT NULL,
    actor_name text NOT NULL,
    data jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_events_kind_check CHECK (kind = 'edit')
);

CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    order_id uuid NOT NULL REFERENCES public.orders (id),
    from_status text,
    to_status text NOT NULL,
    changed_by text,
    changed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_select ON public.orders FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY order_events_member_read ON public.order_events FOR SELECT TO authenticated USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY tenant_isolation_select ON public.order_status_history FOR SELECT USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
GRANT SELECT ON public.orders, public.order_events, public.order_status_history TO authenticated, service_role;
