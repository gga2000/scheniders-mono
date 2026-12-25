-- Throwaway Postgres database shaped like the live objects the win-back desk
-- reads. The membership, permission and plan helpers are stubs a test sets
-- with `test.*` settings; everything the desk decides itself is the real
-- migration. NEVER run this against Supabase.

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    phone text,
    status text NOT NULL,
    price numeric NOT NULL DEFAULT 25000,
    items jsonb NOT NULL DEFAULT '[]',
    is_test boolean, is_return boolean,
    deleted_at timestamptz,
    created_at timestamptz NOT NULL
);
CREATE TABLE public.products (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text NOT NULL, short_name text, display_name text, image_url text,
    status text DEFAULT 'active', is_visible boolean DEFAULT true, is_archived boolean DEFAULT false, is_supply boolean DEFAULT false,
    made_to_order boolean DEFAULT false, stock_quantity integer DEFAULT 0, reserved_quantity integer DEFAULT 0
);
CREATE TABLE public.blacklist (tenant_id uuid NOT NULL, phone text NOT NULL);
CREATE TABLE public.customer_trust (tenant_id uuid NOT NULL, phone text NOT NULL, trust_tier text);
CREATE TABLE public.mv_customer_metrics (
    tenant_id uuid NOT NULL, customer_phone text NOT NULL, latest_name text, latest_governorate text,
    completed_count bigint NOT NULL DEFAULT 1, rejected_count bigint NOT NULL DEFAULT 0, refund_count bigint NOT NULL DEFAULT 0,
    last_order_date timestamptz,
    PRIMARY KEY (tenant_id, customer_phone)
);

CREATE FUNCTION public.search_fold_phone(_phone text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT _phone $$;
CREATE FUNCTION public.search_fold_arabic(_text text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT _text $$;
CREATE FUNCTION public.normalize_phone_for_search(_phone text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT _phone $$;

CREATE FUNCTION public.require_current_tenant() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT current_setting('test.tenant')::uuid $$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT current_setting('test.can', true) = p_permission $$;
CREATE FUNCTION public.require_plan_feature(p_tenant_id uuid, VARIADIC p_keys text[]) RETURNS void LANGUAGE plpgsql STABLE AS $$
BEGIN
    IF current_setting('test.plan', true) IS DISTINCT FROM p_keys[1] THEN RAISE EXCEPTION 'plan_locked_%', p_keys[1]; END IF;
END $$;
CREATE FUNCTION public.order_event_actor_name(p_uid uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'user ' || right(p_uid::text, 1) $$;
