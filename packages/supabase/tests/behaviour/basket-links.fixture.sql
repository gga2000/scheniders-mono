-- Fixture for basket-links.test.sql: only what 20261225101500 reads, shaped
-- like live (25 Dec 2026).
-- NEVER run this against Supabase: run.sh loads it into a throwaway database.
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants,
    idempotency_key text);
CREATE UNIQUE INDEX uq_orders_tenant_idempotency ON public.orders (tenant_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT INSERT ON public.orders TO authenticated, service_role;

-- The signed-in person's shop and right, set by the test.
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id::text = current_setting('test.shop', true)
       AND p_permission = current_setting('test.right', true) $$;

CREATE SCHEMA cron;
CREATE TABLE cron.asked (name text, schedule text, command text);
CREATE FUNCTION cron.schedule(name text, schedule text, command text) RETURNS bigint LANGUAGE sql AS $$
    INSERT INTO cron.asked VALUES (name, schedule, command); SELECT 1::bigint $$;
