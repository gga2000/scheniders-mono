-- order-path-server.fixture.sql plus what the round 3 rules read (25 Dec 2026).
-- The migration itself is loaded too: its triggers' conditions are part of the
-- rules. The two triggers it replaces must be there first.
\ir order-path-server.fixture.sql

ALTER TABLE public.orders
  ADD COLUMN prime_district text, ADD COLUMN parcel_count integer DEFAULT 1, ADD COLUMN recipient_name text, ADD COLUMN recipient_phone text,
  ADD COLUMN abandoned_cart_at timestamptz, ADD COLUMN abandoned_cart_outcome text, ADD COLUMN abandoned_cart_resolved_at timestamptz,
  ADD COLUMN abandoned_cart_resolved_by_name text, ADD COLUMN abandoned_cart_order_id uuid,
  ADD COLUMN IF NOT EXISTS needs_attention boolean DEFAULT false, ADD COLUMN IF NOT EXISTS attention_reasons text[];
ALTER TABLE public.after_sale_items ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ADD COLUMN received_at timestamptz;
CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, display_name text);

-- As live: the customer's address link (20261224152914) and the bell's columns.
CREATE TABLE public.order_address_requests (
    order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE, tenant_id uuid NOT NULL, token text NOT NULL UNIQUE,
    address text, answered_at timestamptz, CHECK (answered_at IS NULL OR address IS NOT NULL)
);
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS category text, ADD COLUMN IF NOT EXISTS audience text, ADD COLUMN IF NOT EXISTS actor_name text, ADD COLUMN IF NOT EXISTS entity_type text,
  ADD COLUMN IF NOT EXISTS entity_id uuid, ADD COLUMN IF NOT EXISTS entity_label text, ADD COLUMN IF NOT EXISTS payload jsonb, ADD COLUMN IF NOT EXISTS priority text,
  ADD COLUMN IF NOT EXISTS group_key text;

CREATE FUNCTION public.nothing() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER trg_orders_prime_queue AFTER UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.nothing();
CREATE TRIGGER trg_orders_order_id_server_only BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.nothing();
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, UPDATE ON public.orders TO authenticated;
