-- Fixture for undo-return.test.sql (returns desk round 1, 18 Dec): a
-- throwaway Postgres 16 database with the columns process_return and
-- undo_return read and write. Types copied from the live project
-- (information_schema, 2026-12-18); tables carry only what the functions use.
-- NEVER run this against Supabase: it creates roles, schemas and tables.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

-- The API role the request came with: service_role unless a check says otherwise.
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(nullif(current_setting('test.role', true), ''), 'service_role')
$$;
GRANT EXECUTE ON FUNCTION auth.role() TO anon, authenticated, service_role;

-- The shops the signed-in person belongs to (none unless a check sets test.tenants).
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT unnest(string_to_array(nullif(current_setting('test.tenants', true), ''), ',')::uuid[])
$$;

CREATE TABLE public.orders (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL,
    order_id text NOT NULL,
    status text NOT NULL,
    items jsonb,
    rejection_reason text,
    reason_id uuid,
    is_return boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    last_status_changed_by_name text,
    last_status_changed_by_avatar text,
    delivered_at timestamptz,
    updated_at timestamptz DEFAULT now()
);

CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid,
    from_status text,
    to_status text,
    changed_by text,
    changed_at timestamptz DEFAULT now(),
    notes text,
    tenant_id uuid
);

-- As live (log_order_status_change): every status change writes a history row too.
CREATE FUNCTION public.log_status_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, changed_at, notes, tenant_id)
    VALUES (NEW.id, OLD.status, NEW.status, 'System', now(),
            CASE WHEN NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN nullif(btrim(NEW.rejection_reason), '') END,
            NEW.tenant_id);
    RETURN NEW;
END $$;
CREATE TRIGGER trg_log_order_status_change AFTER UPDATE OF status ON public.orders
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.log_status_change();

CREATE TABLE public.products (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL,
    stock_quantity integer NOT NULL DEFAULT 0,
    open_box_quantity integer NOT NULL DEFAULT 0
);

CREATE TABLE public.product_variants (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL,
    stock_quantity integer NOT NULL DEFAULT 0,
    open_box_quantity integer NOT NULL DEFAULT 0
);

CREATE TABLE public.inventory_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    product_id uuid,
    variant_id uuid,
    order_id uuid,
    delta_reserved integer NOT NULL DEFAULT 0,
    delta_stock integer NOT NULL DEFAULT 0,
    delta_open_box integer NOT NULL DEFAULT 0,
    reason text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.prime_shipments (order_id uuid, tenant_id uuid, cancel_needed_at timestamptz);
CREATE TABLE public.after_sale_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL
);
CREATE TABLE public.order_merge_log (tenant_id uuid, archive_order_id uuid, undone_at timestamptz);
CREATE TABLE public.order_reasons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid,
    kind text NOT NULL,
    label_ar text NOT NULL,
    label_en text NOT NULL,
    sort_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true
);
