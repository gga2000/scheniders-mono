-- Throwaway Postgres database shaped like the live tables behind «which
-- product each ad sells»: the links (ad_products, link_ads), the most an order
-- may cost (product_ad_limits), and ads running while stock ends
-- (ads_low_stock, alert_ads_low_stock, and its line in notification_attention).
-- The orders and their money are the offer results fixture; the rest is copied
-- from live (2026-12-25), only the columns these functions read. NEVER run this
-- against Supabase.

\ir offer-results.fixture.sql

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;

CREATE SCHEMA cron;
CREATE TABLE cron.job (jobname text PRIMARY KEY, schedule text NOT NULL, command text NOT NULL);
CREATE FUNCTION cron.schedule(job_name text, schedule text, command text) RETURNS bigint LANGUAGE sql AS $$
    INSERT INTO cron.job VALUES (job_name, schedule, command);
    SELECT 1::bigint;
$$;

CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, is_active boolean DEFAULT true);
CREATE TABLE public.tenant_members (
    tenant_id uuid NOT NULL REFERENCES public.tenants(id), user_id uuid NOT NULL REFERENCES public.user_profiles(id),
    role text NOT NULL, status text NOT NULL DEFAULT 'active', PRIMARY KEY (tenant_id, user_id)
);
CREATE FUNCTION public.is_tenant_admin(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT EXISTS (SELECT 1 FROM public.tenant_members tm JOIN public.user_profiles up ON up.id = tm.user_id
                    WHERE tm.tenant_id = p_tenant_id AND tm.user_id = auth.uid() AND tm.role = 'admin'
                      AND tm.status = 'active' AND coalesce(up.is_active, true))
$$;
-- The shops whose plan has ads.meta: test.has_ads.
CREATE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_key text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT p_key = 'ads.meta' AND p_tenant_id::text = ANY (string_to_array(coalesce(current_setting('test.has_ads', true), ''), ','))
$$;

ALTER TABLE public.products
    ADD COLUMN short_name text,
    ADD COLUMN name text NOT NULL DEFAULT 'product',
    ADD COLUMN image_url text,
    ADD COLUMN product_type text NOT NULL DEFAULT 'physical',
    ADD COLUMN made_to_order boolean NOT NULL DEFAULT false,
    ADD COLUMN stock_quantity integer DEFAULT 0,
    ADD COLUMN reserved_quantity integer DEFAULT 0,
    ADD COLUMN is_archived boolean NOT NULL DEFAULT false,
    ADD COLUMN is_supply boolean NOT NULL DEFAULT false,
    ADD COLUMN is_filler boolean NOT NULL DEFAULT false,
    ADD COLUMN storefront_sold_out boolean NOT NULL DEFAULT false,
    ADD COLUMN storefront_stock integer,
    ADD COLUMN low_stock_threshold integer DEFAULT 0,
    ADD COLUMN sell_unit text,
    ADD COLUMN unit_step numeric(4, 2),
    ADD COLUMN created_at timestamptz NOT NULL DEFAULT now() - interval '200 days';
ALTER TABLE public.product_variants
    ADD COLUMN stock_quantity integer DEFAULT 0,
    ADD COLUMN reserved_quantity integer DEFAULT 0,
    ADD COLUMN is_enabled boolean DEFAULT true,
    ADD COLUMN created_at timestamptz DEFAULT now() - interval '200 days';
CREATE TABLE public.inventory_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, product_id uuid, variant_id uuid, order_id uuid,
    delta_reserved integer NOT NULL DEFAULT 0, delta_stock integer NOT NULL DEFAULT 0, delta_open_box integer NOT NULL DEFAULT 0,
    reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.purchase_orders (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL, po_number text NOT NULL, status text NOT NULL,
    expected_date date, received_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.purchase_order_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), po_id uuid NOT NULL REFERENCES public.purchase_orders(id),
    product_id uuid, quantity_ordered integer NOT NULL, quantity_received integer DEFAULT 0
);
CREATE TABLE public.meta_ads_connections (tenant_id uuid PRIMARY KEY, is_active boolean NOT NULL DEFAULT true, last_synced_at timestamptz);
CREATE TABLE public.ad_spend_daily (
    tenant_id uuid NOT NULL, spend_date date NOT NULL, campaign_id text NOT NULL, campaign_name text NOT NULL,
    spend_iqd bigint NOT NULL, PRIMARY KEY (tenant_id, spend_date, campaign_id)
);
CREATE TABLE public.ad_insights_daily (
    tenant_id uuid NOT NULL, spend_date date NOT NULL, ad_id text NOT NULL, ad_name text NOT NULL, adset_id text NOT NULL,
    campaign_id text NOT NULL, spend_iqd bigint NOT NULL, PRIMARY KEY (tenant_id, spend_date, ad_id)
);
CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, type text NOT NULL, category text NOT NULL,
    audience text NOT NULL, recipient_id uuid, actor_name text, entity_type text, entity_id uuid, entity_label text,
    payload jsonb NOT NULL DEFAULT '{}', priority text NOT NULL DEFAULT 'normal', group_key text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- What else the «يحتاجك» list reads; its own rules are tried in notification-center and shopper-order-page.
ALTER TABLE public.orders ADD COLUMN is_archived boolean DEFAULT false;
CREATE TABLE public.notification_feed_state (user_id uuid PRIMARY KEY, read_before timestamptz);
CREATE TABLE public.notification_user_state (notification_id uuid NOT NULL, user_id uuid NOT NULL, read_at timestamptz, dismissed_at timestamptz);
CREATE TABLE public.notification_mutes (user_id uuid NOT NULL, entity_type text NOT NULL, entity_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.prime_shipments ADD COLUMN problem_checked_at timestamptz;
CREATE TABLE public.order_shopper_requests (order_id uuid, tenant_id uuid, status text);
CREATE TABLE public.wallet (tenant_id uuid NOT NULL, balance_iqd numeric NOT NULL DEFAULT 0, threshold_iqd numeric);
-- Wholesale: the stock rows count goods on trial that a count says were sold, and «يحتاجك» shows what a shop asked for.
CREATE TABLE public.wholesale_moves (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, kind text NOT NULL, at timestamptz NOT NULL, voided_at timestamptz);
CREATE TABLE public.wholesale_lines (move_id uuid NOT NULL, product_id uuid, variant_id uuid, qty integer NOT NULL);
CREATE TABLE public.wholesale_asks (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, status text NOT NULL);
CREATE TABLE public.wholesale_shops (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, differs_at timestamptz);
CREATE FUNCTION public.get_current_tenant_id() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.member_of', true), '')::uuid $$;
CREATE FUNCTION public.has_tenant_permission(p_tenant_id uuid, p_permission text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION public.notification_hidden_categories(p_uid uuid, p_tenants uuid[]) RETURNS text[] LANGUAGE sql STABLE AS $$ SELECT '{}'::text[] $$;

-- Shop A has two owners (one switched off) and a packer; shop B has one owner.
INSERT INTO public.tenants VALUES ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b2');
INSERT INTO public.user_profiles VALUES
    ('90000000-0000-0000-0000-000000000001', true), ('90000000-0000-0000-0000-000000000002', false),
    ('90000000-0000-0000-0000-000000000003', true), ('90000000-0000-0000-0000-000000000009', true);
INSERT INTO public.tenant_members VALUES
    ('00000000-0000-0000-0000-0000000000a1', '90000000-0000-0000-0000-000000000001', 'admin'),
    ('00000000-0000-0000-0000-0000000000a1', '90000000-0000-0000-0000-000000000002', 'admin'),
    ('00000000-0000-0000-0000-0000000000a1', '90000000-0000-0000-0000-000000000003', 'packer'),
    ('00000000-0000-0000-0000-0000000000b2', '90000000-0000-0000-0000-000000000009', 'admin');
INSERT INTO public.products (id, tenant_id, name, cost, stock_quantity, reserved_quantity, is_supply) VALUES
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Oud', 10000, 7, 1, false),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'Musk', 4000, 50, 0, false),
    ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'Amber', NULL, 5, 0, false),
    ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'Boxes', 500, 90, 0, true),
    ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000b2', 'Theirs', 5000, 0, 0, false);

-- Campaign 100 holds ad set 110 (ads 111, 112) and ad set 120 (ad 121); campaign 200 holds ad 211.
INSERT INTO public.ad_spend_daily
    SELECT t.id::uuid, (now() AT TIME ZONE 'Asia/Baghdad')::date - 1, t.campaign, 'Campaign ' || t.campaign, 40000
      FROM (VALUES ('00000000-0000-0000-0000-0000000000a1', '100'), ('00000000-0000-0000-0000-0000000000a1', '200'),
                   ('00000000-0000-0000-0000-0000000000b2', '900')) t(id, campaign);
INSERT INTO public.ad_insights_daily
    SELECT t.id::uuid, (now() AT TIME ZONE 'Asia/Baghdad')::date - t.ago, t.ad, 'Ad ' || t.ad, t.adset, t.campaign, t.spend
      FROM (VALUES ('00000000-0000-0000-0000-0000000000a1', 1, '111', '110', '100', 20000),
                   ('00000000-0000-0000-0000-0000000000a1', 0, '112', '110', '100', 10000),
                   ('00000000-0000-0000-0000-0000000000a1', 9, '121', '120', '100', 10000),
                   ('00000000-0000-0000-0000-0000000000a1', 1, '211', '210', '200', 40000),
                   ('00000000-0000-0000-0000-0000000000b2', 1, '911', '910', '900', 40000)) t(id, ago, ad, adset, campaign, spend);
INSERT INTO public.meta_ads_connections (tenant_id) VALUES
    ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b2');
