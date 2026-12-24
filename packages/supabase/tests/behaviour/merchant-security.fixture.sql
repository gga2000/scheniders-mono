-- Fixture for merchant-security.test.sql (merchant app audit, 24 Dec 2026):
-- the columns its five functions read and write, as live. auth.uid(), the
-- shops a person is in and what they may do are stubs set per check.
-- NEVER run this against Supabase.
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;

CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role') $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT unnest(string_to_array(nullif(current_setting('test.tenants', true), ''), ',')::uuid[])
$$;
CREATE FUNCTION public.is_tenant_admin(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce(current_setting('test.admin', true), '') = 'yes' AND p_tenant_id IN (SELECT public.get_user_tenant_ids())
$$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_tenant_id IN (SELECT public.get_user_tenant_ids())
       AND p_permission = ANY (string_to_array(coalesce(current_setting('test.can', true), ''), ','))
$$;
CREATE FUNCTION public.tenant_is_demo(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, status text, restrictions jsonb);
CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, is_active boolean);
CREATE TABLE public.tenant_members (tenant_id uuid, user_id uuid, role text, status text);
CREATE TABLE public.user_permissions (tenant_id uuid, user_id uuid, permission text, is_granted boolean);
CREATE TABLE public.role_permissions (role text, permission text);
CREATE TABLE public.products (id uuid PRIMARY KEY, tenant_id uuid, name text, price numeric, image_url text, tag_color text, is_archived boolean);
CREATE TABLE public.product_variants (id uuid PRIMARY KEY, product_id uuid, tenant_id uuid, name text, price numeric, image_url text, is_enabled boolean);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    order_id text,
    price numeric,
    status text,
    idempotency_key text,
    entered_by uuid,
    shop_id uuid,
    till_session_id uuid,
    created_at timestamptz DEFAULT now(),
    -- What the fee trigger sees while the row is being written.
    session_at_birth uuid
);
CREATE TABLE public.order_payments (tenant_id uuid, order_id uuid, method text, amount bigint, tendered bigint, created_by uuid);
CREATE TABLE public.till_settings (tenant_id uuid, lock_after_minutes integer, cashier_discount_pct numeric);
CREATE TABLE public.till_sessions (
    id uuid PRIMARY KEY, tenant_id uuid, shop_id uuid, cashier_id uuid, opened_by uuid,
    ended_at timestamptz, last_seen_at timestamptz DEFAULT now()
);
CREATE TABLE public.till_approvals (
    id uuid PRIMARY KEY, session_id uuid, manager_id uuid, max_off bigint, purpose text, used_at timestamptz, expires_at timestamptz
);
CREATE TABLE public.till_events (tenant_id uuid, shop_id uuid, session_id uuid, cashier_id uuid, kind text, order_id uuid, data jsonb, approved_by uuid);
CREATE TABLE public.shipping_export_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, exported_by uuid, company text, order_count integer,
    succeeded boolean, failure_stage text, error_message text, order_ids uuid[], courier_name text
);

-- As live for what a till sale needs: one order row, written as the owner.
CREATE FUNCTION public.create_order_atomic(p_order_data jsonb, p_tenant_id uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$
    INSERT INTO public.orders AS o (tenant_id, order_id, price, status, idempotency_key)
    VALUES (p_tenant_id, '1', (p_order_data->>'price')::numeric, p_order_data->>'status', p_order_data->>'idempotency_key')
    RETURNING to_jsonb(o)
$$;
