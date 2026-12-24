-- =============================================================================
-- Fixture for staff-pay-paid.test.sql (Team > Commissions: staff pay marked
-- as paid).
--
-- NEVER run this against Supabase: it creates roles and stand-ins. run.sh
-- loads it into a fresh database, then the migration and the test.
-- Columns are copied from the migrations (20260410200000 and later), only
-- those the functions and the test use.
-- =============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
-- Supabase gives new objects in public to every API role: the migration takes it back itself.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    display_name text,
    email text
);
CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    actor_email text,
    tenant_id uuid REFERENCES public.tenants (id) ON DELETE SET NULL,
    action text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION public.staff_actor_email(_admin_user_id uuid, _roles text[]) RETURNS text LANGUAGE sql AS $$ SELECT NULL::text $$;

-- Ali and Sara (super admins), Noor and Karrar (support), Old (switched off).
INSERT INTO public.admin_users (user_id, admin_role, is_active, display_name, email) VALUES
    ('a0000000-0000-4000-8000-000000000001', 'super_admin', true, 'Ali', 'ali@example.test'),
    ('a0000000-0000-4000-8000-000000000002', 'support_staff', true, 'Noor', 'noor@example.test'),
    ('a0000000-0000-4000-8000-000000000003', 'support_staff', true, NULL, 'karrar@example.test'),
    ('a0000000-0000-4000-8000-000000000004', 'support_staff', false, 'Old', 'old@example.test'),
    ('a0000000-0000-4000-8000-000000000005', 'super_admin', true, 'Sara', 'sara@example.test');
