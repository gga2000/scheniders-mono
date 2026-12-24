-- Throwaway Postgres 16 database for the admin app's Grow page (package 6,
-- 20261216060300_grow_tools): the plans-page database (open shops, staff,
-- members) plus what the page reads and writes: paid months (wallet charges),
-- leads staff converted, orders, and the merchant notification tables the
-- group message lands in. Columns copied from the live project
-- (information_schema, 2026-12-16).
-- NEVER run this against Supabase: it creates roles and an auth stub.

\ir plan-control.fixture.sql

ALTER TABLE public.tenants ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.subscriptions ADD COLUMN auto_renew boolean NOT NULL DEFAULT true;
ALTER TABLE public.tenant_members ADD COLUMN joined_at timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS guide_practice boolean;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS take_kind text;

CREATE TABLE public.prime_shipments (order_id uuid NOT NULL);

CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    category text NOT NULL,
    audience text NOT NULL CHECK (audience IN ('tenant', 'user')),
    recipient_id uuid,
    actor_name text,
    actor_avatar text,
    entity_type text,
    entity_id uuid,
    entity_label text,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    group_key text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (audience <> 'user' OR recipient_id IS NOT NULL)
);
CREATE TABLE public.notification_user_state (
    notification_id uuid NOT NULL,
    user_id uuid NOT NULL,
    read_at timestamptz,
    dismissed_at timestamptz
);
CREATE TABLE public.notification_feed_state (
    user_id uuid PRIMARY KEY,
    cleared_before timestamptz,
    read_before timestamptz
);

-- push_rings (a SQL function, checked when made) reads it.
-- public.notification_kind from 20261207013725_notification_center_kinds.sql
CREATE OR REPLACE FUNCTION public.notification_kind(p_type text, p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE
SET search_path TO ''
AS $$
    SELECT CASE
        WHEN p_type IN (
            'inventory.out_of_stock', 'inventory.low_stock', 'inventory.low', 'inventory.bulk_low',
            'order.sla_breached',
            'prime.returning', 'prime.cancelled', 'prime.price_changed', 'prime.partial', 'prime.ticket_reply',
            'delivery.export_failed',
            'finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed',
            'whatsapp.custom_rejected'
        ) THEN 'attention'
        WHEN p_type IN ('order.created', 'customer.cart_recovered') THEN 'new_orders'
        WHEN p_type IN ('order.status_changed', 'order.updated', 'order.bulk_status_changed') THEN 'changes'
        WHEN p_type LIKE 'prime.%' OR p_type LIKE 'delivery.%' OR p_category = 'delivery' THEN 'delivery'
        WHEN p_category IN ('chat', 'team', 'support') THEN 'team'
        WHEN p_category = 'finance' OR p_type LIKE 'wallet.%' OR p_type LIKE 'billing.%' THEN 'money'
        ELSE 'other'
    END
$$;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
ALTER TABLE public.tenants ADD COLUMN store_config_rev bigint NOT NULL DEFAULT 0;
