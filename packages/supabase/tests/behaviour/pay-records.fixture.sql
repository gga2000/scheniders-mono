-- Fixture for pay-records.test.sql (merchant app audit round 2, 24 Dec 2026):
-- the columns its functions read and write, as live, with the live insert
-- rule on activity_logs. NEVER run this against Supabase.
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role') $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);

CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, display_name text);
CREATE TABLE public.tenant_members (tenant_id uuid, user_id uuid, status text DEFAULT 'active');
CREATE TABLE public.orders (
    id uuid PRIMARY KEY, tenant_id uuid, status text, rejection_reason text, last_status_changed_by_name text
);
CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid, from_status text, to_status text, changed_by text,
    changed_at timestamptz DEFAULT now(), notes text, tenant_id uuid, changed_by_id uuid
);
CREATE TABLE public.activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, action text, entity_id text,
    created_at timestamptz DEFAULT now(), tenant_id uuid
);
GRANT SELECT, UPDATE ON public.orders, public.user_profiles TO authenticated;
GRANT SELECT ON public.order_status_history TO authenticated;
GRANT SELECT, INSERT ON public.activity_logs TO authenticated, service_role;
