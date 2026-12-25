-- The coupons suite's tables (coupons.fixture.sql) plus the columns and tables
-- storefront-order.test.sql needs.
\ir coupons.fixture.sql

ALTER TABLE public.orders
  ADD COLUMN governorate_code text, ADD COLUMN address_details text, ADD COLUMN delivery_slot text, ADD COLUMN scheduled_date date,
  ADD COLUMN is_gift boolean NOT NULL DEFAULT false, ADD COLUMN gift_message text,
  ADD COLUMN gift_anonymous boolean NOT NULL DEFAULT false, ADD COLUMN gift_surprise boolean NOT NULL DEFAULT false,
  ADD COLUMN recipient_name text, ADD COLUMN recipient_phone text, ADD COLUMN payer text;
CREATE TABLE public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, order_id uuid NOT NULL UNIQUE,
  code text NOT NULL, referrer_phone text NOT NULL, referee_phone text NOT NULL,
  discount_iqd integer NOT NULL DEFAULT 0, rewarded_points integer NOT NULL DEFAULT 0);
CREATE TABLE public.customer_points (tenant_id uuid, phone text, balance integer NOT NULL DEFAULT 0, updated_at timestamptz, PRIMARY KEY (tenant_id, phone));
CREATE TABLE public.customer_points_ledger (tenant_id uuid, phone text, delta integer, reason text, order_id uuid);
