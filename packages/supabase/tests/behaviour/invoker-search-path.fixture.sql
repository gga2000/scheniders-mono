-- =============================================================================
-- Fixture for invoker-search-path.test.sql: the tables and types the 14
-- SECURITY INVOKER functions of 20261130100440 read or fire on, shaped like
-- live (information_schema, 30 Nov; only the columns they use).
-- =============================================================================
--
-- NEVER run this against Supabase: it creates roles. run.sh loads it into a
-- fresh database, then the newest definition of each function
-- (invoker-search-path.functions), then the test, which applies the
-- migration itself between its "before" and "after" runs.
-- =============================================================================

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

CREATE TYPE public.lead_tier AS ENUM ('bronze', 'silver', 'gold', 'diamond', 'legendary');

CREATE TABLE public.industries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    avg_order_value_iqd integer DEFAULT 25000
);

CREATE TABLE public.leads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_name text NOT NULL,
    follower_count integer NOT NULL DEFAULT 0,
    avg_view_count integer NOT NULL DEFAULT 0,
    avg_order_count integer NOT NULL DEFAULT 0,
    industry_id uuid,
    phone_numbers jsonb NOT NULL DEFAULT '[]'::jsonb,
    tier public.lead_tier NOT NULL DEFAULT 'bronze',
    estimated_daily_orders integer NOT NULL DEFAULT 0,
    estimated_monthly_revenue bigint NOT NULL DEFAULT 0,
    normalized_phone text,
    normalized_name text,
    updated_at timestamptz NOT NULL DEFAULT now()
);
-- calculate_lead_score is a definer function with its own path (live:
-- search_path=public); here it only notes that it was called.
CREATE TABLE public.lead_score_calls (lead_id uuid NOT NULL);
CREATE FUNCTION public.calculate_lead_score(p_lead_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    INSERT INTO lead_score_calls (lead_id) VALUES (p_lead_id);
$$;

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    status text NOT NULL DEFAULT 'new',
    version integer NOT NULL DEFAULT 1,
    completed_at timestamptz
);

CREATE TABLE public.customer_filter_presets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.order_reasons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    label text,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id uuid
);
CREATE TABLE public.product_categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL,
    category_id uuid NOT NULL,
    is_primary boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- No timestamped migration defines it: the live body (pg_get_functiondef,
-- 30 Nov).
CREATE FUNCTION public.increment_order_version()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.version = OLD.version + 1;
  RETURN NEW;
END;
$function$;

-- A schema a caller could put first on its path, with look-alikes of the
-- built-ins the functions call unqualified.
CREATE SCHEMA lookalike;
CREATE FUNCTION lookalike.gen_random_uuid() RETURNS uuid LANGUAGE sql AS $$
    SELECT '00000000-0000-4000-8000-000000000bad'::uuid
$$;
CREATE FUNCTION lookalike.regexp_replace(text, text, text, text) RETURNS text LANGUAGE sql AS $$
    SELECT 'hijacked'::text
$$;
