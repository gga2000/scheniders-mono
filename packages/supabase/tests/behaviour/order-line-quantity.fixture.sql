-- Throwaway Postgres 16 database for order-line-quantity.test.sql: orders with
-- their items, products and variants (columns copied from the live project,
-- information_schema 2026-11-29; only what tg_orders_items_tenant_guard
-- reads), and merchant_guide_progress as 20261108180741 and live leave it.
-- NEVER run this against Supabase: it creates roles.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE TABLE public.products (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants (id),
    is_archived boolean NOT NULL DEFAULT false,
    is_visible boolean NOT NULL DEFAULT true,
    bestseller_rank smallint
);
CREATE TABLE public.product_variants (id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES public.tenants (id));
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id),
    items jsonb,
    price numeric,
    status text NOT NULL DEFAULT 'new',
    take_kind text,
    is_test boolean,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.merchant_guide_progress (
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    user_id uuid NOT NULL,
    answers jsonb NOT NULL DEFAULT '{}'::jsonb,
    phases jsonb NOT NULL DEFAULT '{}'::jsonb,
    PRIMARY KEY (tenant_id, user_id),
    CONSTRAINT merchant_guide_progress_answers_object CHECK (jsonb_typeof(answers) = 'object'),
    CONSTRAINT merchant_guide_progress_phases_object CHECK (jsonb_typeof(phases) = 'object')
);
