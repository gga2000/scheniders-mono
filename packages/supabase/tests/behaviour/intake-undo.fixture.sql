-- Fixture for intake-undo.test.sql (order path audit round 3, 25 Dec 2026): the
-- tables a returned piece touches, columns and checks copied from the live
-- project the day before the migration.
-- NEVER run this against Supabase: it creates the auth schema and tables.

CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT unnest(string_to_array(nullif(current_setting('test.tenants', true), ''), ',')::uuid[])
$$;
CREATE FUNCTION public.has_tenant_permission(uuid, text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT $2 = ANY (string_to_array(coalesce(current_setting('test.can', true), ''), ','))
$$;
CREATE FUNCTION public.order_event_actor_name(uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'Noor' WHERE $1 IS NOT NULL $$;

CREATE TABLE public.products (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL,
    stock_quantity integer DEFAULT 0, reserved_quantity integer DEFAULT 0, open_box_quantity integer DEFAULT 0
);
CREATE TABLE public.product_variants (LIKE public.products INCLUDING ALL);
CREATE TABLE public.inventory_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, product_id uuid, variant_id uuid, order_id uuid,
    delta_reserved integer NOT NULL DEFAULT 0, delta_stock integer NOT NULL DEFAULT 0, delta_open_box integer NOT NULL DEFAULT 0,
    reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL, status text NOT NULL DEFAULT 'refund_delivered', deleted_at timestamptz
);
CREATE TABLE public.after_sale_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, order_id uuid NOT NULL, original_order_id uuid NOT NULL,
    direction text NOT NULL CHECK (direction IN ('back', 'out')), original_line_index integer,
    product_id uuid, variant_id uuid, name text NOT NULL, variant_name text, unit_price integer NOT NULL DEFAULT 0,
    qty integer NOT NULL CHECK (qty > 0), amount integer NOT NULL DEFAULT 0, expects_back boolean NOT NULL DEFAULT false,
    received_at timestamptz, received_by text,
    condition text CHECK (condition IN ('sealed', 'opened_usable', 'damaged', 'missing')),
    disposition text CHECK (disposition IN ('restock', 'open_box', 'write_off', 'not_returned')),
    inspected_note text, created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT after_sale_items_intake_shape CHECK (
        (disposition IS NULL AND received_at IS NULL AND condition IS NULL)
        OR (direction = 'back' AND expects_back AND disposition IS NOT NULL AND (disposition = 'not_returned') = (received_at IS NULL)))
);
CREATE TABLE public.order_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, order_id uuid NOT NULL,
    kind text NOT NULL CONSTRAINT order_events_kind_check CHECK (kind IN ('edit', 'refund_status')),
    actor_id uuid, actor_name text NOT NULL, data jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);

-- A line taken in before the migration has no settled_at of its own.
INSERT INTO public.after_sale_items (id, tenant_id, order_id, original_order_id, direction, original_line_index, name, qty, expects_back,
                                     received_at, condition, disposition)
VALUES ('e0000000-0000-4000-8000-000000000099', '10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000099',
        'a0000000-0000-4000-8000-000000000098', 'back', 0, 'old', 1, true, '2026-12-01 09:00Z', 'damaged', 'write_off');

GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT ALL ON public.orders TO service_role;
