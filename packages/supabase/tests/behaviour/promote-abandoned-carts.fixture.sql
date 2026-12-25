-- Fixture for promote-abandoned-carts.test.sql (round 3, R3-WH-02): what
-- promote_abandoned_carts and the create_order_atomic it calls read and
-- write, shaped like live (information_schema, 2026-11-30): abandoned_carts,
-- products and product_variants (the columns the promote reads), orders
-- (every column create_order_atomic writes), the order number sequences and
-- day table next_order_number uses, and the membership tables behind
-- get_user_tenant_ids and is_tenant_admin, whose bodies below are LIVE
-- (pg_get_functiondef, 2026-11-30). auth.role() and auth.uid() are the live
-- bodies too: they read the request's JWT, so a session with none (pg_cron's)
-- has a NULL role.
--
-- promote_abandoned_carts, create_order_atomic, mask_order_margin,
-- normalize_phone and next_order_number are the migrations' newest
-- definitions (promote-abandoned-carts.functions), so a migration that
-- re-creates create_order_atomic or mask_order_margin is run here. The
-- newest CREATE of create_order_atomic predates two in-place patches
-- (20261104011441 take_kind, 20261129162226 internal_notes); neither is on
-- the promote's path.
-- NEVER run this against Supabase: it creates roles and the auth schema.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  select
  coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  select
  coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

CREATE TABLE public.user_profiles (
    id uuid PRIMARY KEY,
    is_active boolean DEFAULT true
);
CREATE TABLE public.tenant_members (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL REFERENCES public.user_profiles(id),
    role text NOT NULL,
    status text NOT NULL DEFAULT 'active',
    PRIMARY KEY (tenant_id, user_id)
);

-- Support's view-as-shop: none in this suite.
CREATE FUNCTION public.support_view_tenant() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;

CREATE OR REPLACE FUNCTION public.get_user_tenant_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT tm.tenant_id
  FROM tenant_members tm
  JOIN user_profiles up ON up.id = tm.user_id
  WHERE tm.user_id = auth.uid()
    AND tm.status = 'active'
    AND coalesce(up.is_active, true)
  UNION ALL
  SELECT v.tenant_id
  FROM (SELECT public.support_view_tenant() AS tenant_id) v
  WHERE v.tenant_id IS NOT NULL;
$function$;

CREATE OR REPLACE FUNCTION public.is_tenant_admin(p_tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (
        SELECT 1
          FROM public.tenant_members tm
          JOIN public.user_profiles up ON up.id = tm.user_id
         WHERE tm.tenant_id = p_tenant_id
           AND tm.user_id = auth.uid()
           AND tm.role = 'admin'
           AND tm.status = 'active'
           AND coalesce(up.is_active, true)
    );
$function$;

CREATE TABLE public.abandoned_carts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    phone text NOT NULL,
    items jsonb NOT NULL DEFAULT '[]'::jsonb,
    subtotal_iqd integer NOT NULL DEFAULT 0,
    governorate text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    recovered_at timestamptz,
    customer_name text,
    city text,
    address text,
    order_id uuid,
    locale text,
    reminded_at timestamptz,
    consent_at timestamptz,
    consent_text_version text,
    delivery_fee_iqd integer,
    discount_iqd integer NOT NULL DEFAULT 0,
    visitor_key text,
    UNIQUE (tenant_id, phone)
);

CREATE TABLE public.products (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    short_name text,
    image_url text,
    tag_color text
);
CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL,
    name text
);

CREATE SEQUENCE public.order_number_seq_1 AS bigint;
CREATE SEQUENCE public.order_number_seq_2 AS bigint;
CREATE SEQUENCE public.order_number_seq_3 AS bigint;
CREATE SEQUENCE public.order_number_seq_4 AS bigint;
CREATE TABLE public.order_number_days (
    prefix     text PRIMARY KEY CHECK (prefix ~ '^[1-4][0-9]{6}$'),
    base       bigint NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    order_id text NOT NULL CONSTRAINT orders_order_id_key UNIQUE,
    customer_name text NOT NULL,
    phone text NOT NULL,
    city text,
    governorate_code text,
    address_details text,
    items jsonb NOT NULL DEFAULT '[]'::jsonb,
    price numeric NOT NULL,
    status text NOT NULL DEFAULT 'new',
    notes text,
    priority text DEFAULT 'normal',
    payment_status text DEFAULT 'cod',
    delivery_fee numeric DEFAULT 0,
    discount_amount numeric DEFAULT 0,
    is_return boolean DEFAULT false,
    original_order_id uuid,
    secondary_phone text,
    delivery_slot text,
    source text,
    sequence_number integer,
    is_gift boolean DEFAULT false,
    validated_governorate_code text,
    internal_notes text,
    is_shop_order boolean DEFAULT false,
    risk_metadata jsonb DEFAULT '{}'::jsonb,
    needs_attention boolean DEFAULT false,
    attention_reasons text[] DEFAULT '{}'::text[],
    last_status_changed_by_name text DEFAULT 'System',
    last_status_changed_by_avatar text,
    is_replacement boolean DEFAULT false,
    tenant_id uuid NOT NULL,
    deleted_at timestamptz,
    idempotency_key text,
    attribution jsonb,
    ad_channel text,
    entered_by uuid,
    created_via text,
    prime_district jsonb,
    take_kind text,
    taken_by text,
    is_archived boolean DEFAULT false,
    contact_count integer DEFAULT 0,
    last_contacted_at timestamptz,
    abandoned_cart_at timestamptz,
    abandoned_cart_outcome text,
    abandoned_cart_resolved_at timestamptz,
    abandoned_cart_resolved_by_name text,
    abandoned_cart_order_id uuid,
    -- Margin columns mask_order_margin hides from a non-admin member.
    product_cost numeric,
    net_profit numeric
);

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY,
    plan text NOT NULL DEFAULT 'start',
    status text NOT NULL DEFAULT 'active'
);
-- Store B's new_orders block, off unless a check turns it on.
CREATE FUNCTION public.tenant_block_active(p_tenant_id uuid, p_block text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_block = 'new_orders' AND p_tenant_id::text = coalesce(current_setting('test.blocked', true), '')
$$;
INSERT INTO public.tenants (id) VALUES
    ('10000000-0000-4000-8000-00000000000a'), ('10000000-0000-4000-8000-00000000000b');
CREATE TABLE public.order_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid,
    kind text,
    actor_id uuid
);
-- As live (set_orders_updated_at).
CREATE FUNCTION public.touch_order() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.touch_order();
