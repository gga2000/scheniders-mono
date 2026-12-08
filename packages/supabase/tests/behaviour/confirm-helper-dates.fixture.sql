-- Throwaway Postgres database shaped like the live tables the confirm
-- helper's offer check (confirm_helper_offer) reads: only the columns it
-- uses. Copied from live (2026-12-08).
-- NEVER run this against Supabase.

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    items jsonb
);
CREATE TABLE public.products (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL,
    name text NOT NULL,
    short_name text,
    price numeric NOT NULL,
    website_price numeric,
    is_visible boolean NOT NULL DEFAULT true,
    status text NOT NULL DEFAULT 'active',
    is_archived boolean NOT NULL DEFAULT false,
    is_supply boolean DEFAULT false,
    storefront_sold_out boolean DEFAULT false,
    storefront_stock integer,
    category_id uuid
);
CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL,
    is_enabled boolean
);
CREATE TABLE public.product_categories (
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    category_id uuid NOT NULL
);
CREATE TABLE public.product_tiered_pricing (
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    min_quantity integer NOT NULL,
    max_quantity integer,
    price numeric NOT NULL
);
CREATE TABLE public.post_purchase_offers (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL,
    name text,
    offer_product_id uuid NOT NULL,
    offer_price numeric NOT NULL,
    trigger_product_ids uuid[] NOT NULL DEFAULT '{}',
    trigger_category_ids uuid[] NOT NULL DEFAULT '{}',
    is_active boolean NOT NULL DEFAULT true,
    starts_at timestamptz,
    ends_at timestamptz
);
CREATE TABLE public.product_order_bumps (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    bump_product_id uuid NOT NULL,
    fixed_price numeric,
    discount_percentage numeric NOT NULL DEFAULT 0,
    is_active boolean DEFAULT true,
    starts_at timestamptz,
    ends_at timestamptz
);
