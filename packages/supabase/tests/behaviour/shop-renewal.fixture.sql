-- Throwaway database for set_shop_renewal (20261224190000): only the columns it
-- reads. is_tenant_admin and tenant_billing_lock are stubs set per test.
-- NEVER run this against Supabase: it creates roles and an auth stub.
DO $$ BEGIN
    EXECUTE format('ALTER DATABASE %I SET check_function_bodies = off', current_database());
END $$;
DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated'::text $$;
GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, plan text NOT NULL, status text NOT NULL, is_demo boolean NOT NULL DEFAULT false);
CREATE TABLE public.subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    status text NOT NULL,
    current_period_end timestamptz NOT NULL,
    auto_renew boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now() - interval '1 day'
);
CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid, actor_email text, admin_label text, tenant_id uuid, action text NOT NULL, details jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
-- support_tasks with the checks and indexes live before this migration.
CREATE TABLE public.support_tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    kind text NOT NULL,
    due_at timestamptz NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    done_at timestamptz,
    done_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    topic text CHECK (topic IN ('setup')),
    CONSTRAINT support_tasks_topic_on_call_back CHECK (topic IS NULL OR kind = 'call_back')
);
CREATE UNIQUE INDEX support_tasks_one_open_staff_call_back ON public.support_tasks USING btree (tenant_id)
    WHERE kind = 'staff_call_back' AND done_at IS NULL;

CREATE FUNCTION public.is_tenant_admin(_tenant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT _tenant::text = current_setting('test.admin_of', true)
$$;
CREATE FUNCTION public.tenant_billing_lock(_tenant uuid) RETURNS TABLE (reason text, since timestamptz) LANGUAGE sql STABLE AS $$
    SELECT 'unpaid'::text, now() WHERE _tenant::text = current_setting('test.locked', true)
$$;
CREATE FUNCTION public.tenant_is_demo(_tenant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT t.is_demo FROM public.tenants t WHERE t.id = _tenant
$$;
CREATE FUNCTION public.support_clock_start(p_at timestamptz) RETURNS timestamptz LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN extract(hour FROM p_at AT TIME ZONE 'Asia/Baghdad') >= 9 THEN p_at
        ELSE (date_trunc('day', p_at AT TIME ZONE 'Asia/Baghdad') + interval '9 hours') AT TIME ZONE 'Asia/Baghdad' END
$$;
