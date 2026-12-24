-- Throwaway Postgres 16 database shaped like the live objects a till sale
-- touches: till_create_sale, create_order_atomic, and the order triggers for
-- the delivered-order fee, the trial cap, the completion day and the cost.
-- Tables carry only what the functions read. The functions are the newest
-- repo definitions; the test then applies the in-place patches live carries
-- and the migration under test, in order.
-- NEVER run this against Supabase: it creates roles and an auth stub.

DO $r$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $r$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub','')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(auth.jwt()->>'role','authenticated') $$;
CREATE TABLE auth.sessions (id uuid PRIMARY KEY, user_id uuid NOT NULL);
CREATE TYPE public.plan_tier AS ENUM ('starter','growth','professional','enterprise','internal');
CREATE TYPE public.tenant_status AS ENUM ('trial','active','suspended','cancelled','limited');
CREATE TABLE public.tenants (id uuid PRIMARY KEY, plan public.plan_tier NOT NULL, status public.tenant_status NOT NULL, restrictions jsonb NOT NULL DEFAULT '{}', is_demo boolean NOT NULL DEFAULT false, trial_ends_at timestamptz);
CREATE TABLE public.plan_limits (plan public.plan_tier PRIMARY KEY, order_price_iqd integer, trial_order_cap integer);
CREATE TABLE public.wallet (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL UNIQUE, balance_iqd numeric NOT NULL DEFAULT 0, total_charged_iqd numeric NOT NULL DEFAULT 0, updated_at timestamptz DEFAULT now());
CREATE TABLE public.wallet_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, type text NOT NULL, amount_iqd numeric NOT NULL, balance_after_iqd numeric, description text, reference_id text, created_at timestamptz DEFAULT now());
CREATE TABLE public.subscriptions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, status text NOT NULL, current_period_start timestamptz NOT NULL, current_period_end timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, current_tenant_id uuid, display_name text, is_active boolean DEFAULT true);
CREATE TABLE public.tenant_members (tenant_id uuid NOT NULL, user_id uuid NOT NULL, role text NOT NULL, status text NOT NULL DEFAULT 'active', PRIMARY KEY (tenant_id,user_id));
CREATE TABLE public.support_view_sessions (viewer_user_id uuid NOT NULL, tenant_id uuid NOT NULL, started_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, ended_at timestamptz);
CREATE TABLE public.user_permissions (tenant_id uuid, user_id uuid, permission text, is_granted boolean);
CREATE TABLE public.role_permissions (role text, permission text);
CREATE TABLE public.shops (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, name text NOT NULL, is_active boolean NOT NULL DEFAULT true, daily_goal bigint);
CREATE TABLE public.till_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, shop_id uuid NOT NULL, cashier_id uuid NOT NULL, opened_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
CREATE TABLE public.till_clock (tenant_id uuid, shop_id uuid, user_id uuid, clock_in timestamptz, clock_out timestamptz);
CREATE TABLE public.till_settings (tenant_id uuid PRIMARY KEY, cashier_discount_pct numeric(5,2), commission_pct numeric(5,2) NOT NULL DEFAULT 0, lock_after_minutes integer NOT NULL DEFAULT 2, payout_pin_above bigint, chip_category_ids uuid[]);
CREATE TABLE public.till_approvals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, session_id uuid NOT NULL, manager_id uuid NOT NULL, expires_at timestamptz NOT NULL, used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), max_off bigint, purpose text NOT NULL);
CREATE TABLE public.till_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, shop_id uuid NOT NULL, session_id uuid, cashier_id uuid NOT NULL, kind text NOT NULL, order_id uuid, data jsonb NOT NULL DEFAULT '{}', approved_by uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.products (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text NOT NULL, price numeric, cost numeric, image_url text, tag_color text, sku text, is_archived boolean NOT NULL DEFAULT false, stock_quantity integer DEFAULT 0, reserved_quantity integer DEFAULT 0);
CREATE TABLE public.product_variants (id uuid PRIMARY KEY, product_id uuid NOT NULL, tenant_id uuid NOT NULL, name text, price numeric, cost numeric, image_url text, sku text, is_enabled boolean DEFAULT true, stock_quantity integer DEFAULT 0, reserved_quantity integer DEFAULT 0);
-- Read by charge_delivered_order: a parcel Prime says it delivered keeps its fee.
CREATE TABLE public.prime_shipments (order_id uuid NOT NULL UNIQUE, shipment_status text);
CREATE TABLE public.expenses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, expense_date date, category text, description text, amount numeric, notes text, source text, external_key text);
CREATE TABLE public.categories (id uuid, tenant_id uuid, name text, display_order int, archived_at timestamptz, is_visible boolean);
CREATE TABLE public.product_categories (product_id uuid, category_id uuid, tenant_id uuid);
CREATE SEQUENCE public.order_number_seq_4;
CREATE TABLE public.order_number_days (prefix text PRIMARY KEY, base bigint);
CREATE TABLE public.orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, order_id text, sequence_number int4, customer_name text, phone text, secondary_phone text, city text, address_details text,
 items jsonb, price numeric, delivery_fee numeric, discount_amount numeric, priority text, status text NOT NULL, payment_status text, is_return boolean DEFAULT false, is_shop_order boolean DEFAULT false, source text,
 governorate_code text, validated_governorate_code text, notes text, risk_metadata jsonb, needs_attention boolean, attention_reasons text[], last_status_changed_by_name text, last_status_changed_by_avatar text,
 attribution jsonb, ad_channel text, is_replacement boolean DEFAULT false, original_order_id uuid, idempotency_key text, entered_by uuid, delivery_slot text, is_gift boolean, take_kind text, taken_by text, created_via text, prime_district jsonb, internal_notes text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz DEFAULT now(), delivered_at timestamptz, completed_at timestamptz, deleted_at timestamptz, is_test boolean DEFAULT false, guide_practice boolean DEFAULT false,
 till_session_id uuid, shop_id uuid, billing_phase text, product_cost numeric, item_unit_costs numeric[]);
CREATE UNIQUE INDEX ON public.orders (tenant_id, idempotency_key);
-- Marks a till sale from birth (20261224150346); the newest body goes on top.
CREATE FUNCTION public.orders_till_server_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER trg_orders_till_server_only BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_till_server_only();
CREATE TABLE public.order_payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, order_id uuid NOT NULL REFERENCES public.orders(id), method text NOT NULL, amount bigint NOT NULL CHECK (amount>0), tendered bigint, created_by uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION public.is_tenant_admin(t uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id=t AND user_id=auth.uid() AND role='admin') $$;
CREATE FUNCTION public.renew_subscription_core(uuid, timestamptz) RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.tenant_billing_lock(uuid) RETURNS TABLE(reason text) LANGUAGE sql STABLE AS $$ SELECT NULL::text WHERE false $$;
\ir plan-fee-part.sql
