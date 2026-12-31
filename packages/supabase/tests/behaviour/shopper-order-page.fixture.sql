-- =============================================================================
-- Fixture for shopper-order-page.test.sql: the shops, orders and tables the
-- private order page migration (order_shopper_requests, shopper_*) leans on.
-- =============================================================================
--
-- NEVER run this against Supabase: it creates an auth schema and tables.
-- run.sh loads it into a fresh database, then the migration and the test.
-- =============================================================================

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN nullif(current_setting('test.uid', true), '') IS NULL THEN 'service_role' ELSE 'authenticated' END
$$;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO anon, authenticated, service_role;

CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, display_name text, avatar_url text);
CREATE TABLE public.orders (
    id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id),
    order_id bigint NOT NULL,
    status text NOT NULL DEFAULT 'new',
    version integer NOT NULL DEFAULT 1,
    customer_name text,
    phone text,
    secondary_phone text,
    governorate_code text,
    validated_governorate_code text,
    prime_district text,
    city text,
    address_details text,
    items jsonb NOT NULL DEFAULT '[]'::jsonb,
    price numeric NOT NULL DEFAULT 0,
    delivery_fee numeric,
    discount_amount numeric,
    risk_metadata jsonb,
    needs_attention boolean NOT NULL DEFAULT false,
    attention_reasons text[],
    printed_at timestamptz,
    delivery_order_id text,
    waseet_submitted_at timestamptz,
    waseet_submit_started_at timestamptz,
    is_return boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    -- The bell's order lines skip the guide's practice orders (20261225073518).
    guide_practice boolean DEFAULT false,
    original_order_id uuid,
    take_kind text,
    cancelled_at timestamptz,
    rejection_reason text,
    reason_id uuid,
    last_status_changed_by_name text,
    last_status_changed_by_avatar text,
    deleted_at timestamptz,
    is_archived boolean DEFAULT false,
    is_test boolean DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.order_packs (order_id uuid PRIMARY KEY, tenant_id uuid NOT NULL);
CREATE TABLE public.prime_shipments (order_id uuid NOT NULL, tenant_id uuid NOT NULL, cancelled_at timestamptz, problem_checked_at timestamptz);
CREATE TABLE public.order_reasons (
    id uuid PRIMARY KEY, tenant_id uuid NOT NULL, kind text NOT NULL, label_ar text NOT NULL, is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE public.order_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    order_id uuid NOT NULL,
    kind text NOT NULL,
    actor_id uuid,
    actor_name text NOT NULL,
    data jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_events_kind_check CHECK (kind = 'edit')
);
CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    type text NOT NULL,
    category text NOT NULL,
    audience text NOT NULL,
    actor_name text,
    actor_avatar text,
    entity_type text,
    entity_id uuid,
    entity_label text,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    group_key text,
    priority text NOT NULL DEFAULT 'normal',
    recipient_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);
-- What notification_attention() reads beside the requests.
CREATE TABLE public.notification_feed_state (user_id uuid PRIMARY KEY, read_before timestamptz);
CREATE TABLE public.notification_user_state (notification_id uuid, user_id uuid, read_at timestamptz, dismissed_at timestamptz);
CREATE TABLE public.notification_mutes (user_id uuid, entity_type text, entity_id uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.products (id uuid PRIMARY KEY, tenant_id uuid, stock_quantity integer, low_stock_threshold integer, is_archived boolean);
CREATE TABLE public.wallet (tenant_id uuid PRIMARY KEY, balance_iqd integer, threshold_iqd integer);
-- «يحتاجك» also reads what a wholesale shop asked for.
CREATE TABLE public.wholesale_asks (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, status text NOT NULL);
CREATE TABLE public.wholesale_shops (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, differs_at timestamptz);
CREATE FUNCTION public.notification_hidden_categories(p_user_id uuid, p_tenants uuid[]) RETURNS text[] LANGUAGE sql STABLE AS $$ SELECT '{}'::text[] $$;
-- No ads here: the ad-products suite tries their line in the list.
CREATE FUNCTION public.ads_live_products(p_tenant_id uuid) RETURNS TABLE (product_id uuid, ad_ids text[], free integer, closed boolean)
    LANGUAGE sql STABLE AS $$ SELECT NULL::uuid, NULL::text[], NULL::integer, NULL::boolean WHERE false $$;

-- Live: increment_orders_version.
CREATE FUNCTION public.increment_order_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.version := OLD.version + 1; RETURN NEW; END $$;
CREATE TRIGGER increment_orders_version BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.increment_order_version();
-- Live: the feed's trigger; its function is created here, replaced by the migration.
CREATE FUNCTION public.log_order_update_notifications() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;
CREATE TRIGGER trg_log_order_update_notifications AFTER UPDATE ON public.orders
    REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
    FOR EACH STATEMENT EXECUTE FUNCTION public.log_order_update_notifications();

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT UPDATE ON public.orders TO authenticated;
GRANT SELECT (id, tenant_id, status, phone, city) ON public.orders TO authenticated;

-- Live: the member's role in the shop holds the permission. Here a member is
-- in test.tenant and holds exactly the permissions named in test.perms.
CREATE FUNCTION public.has_tenant_permission(p_tenant uuid, p_perm text) RETURNS boolean
LANGUAGE sql STABLE AS $$
    SELECT coalesce(p_tenant::text = current_setting('test.tenant', true), false)
       AND p_perm = ANY (string_to_array(coalesce(current_setting('test.perms', true), ''), ','))
$$;
CREATE FUNCTION public.get_user_tenant_ids() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.tenant', true), '')::uuid
$$;
CREATE FUNCTION public.get_current_tenant_id() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.tenant', true), '')::uuid
$$;
GRANT EXECUTE ON FUNCTION public.has_tenant_permission(uuid, text), public.get_user_tenant_ids() TO authenticated, service_role;

INSERT INTO public.tenants (id) VALUES
    ('00000000-0000-0000-0000-00000000000a'),
    ('00000000-0000-0000-0000-00000000000b');
INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-0000000000f1');
INSERT INTO public.user_profiles (id, display_name) VALUES ('00000000-0000-0000-0000-0000000000f1', 'Noor');
INSERT INTO public.order_reasons (id, tenant_id, kind, label_ar) VALUES
    ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000000a', 'cancel', 'غيرت رأيي'),
    ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-00000000000b', 'cancel', 'السعر غالي');
INSERT INTO public.orders (id, tenant_id, order_id, status, phone, city, governorate_code, validated_governorate_code, items, price) VALUES
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 1, 'new', '07701234567', 'Karrada', 'BGD', 'BGD', '[{"q":1}]', 25000),
    ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 2, 'confirmed', '07701234567', 'Karrada', 'BGD', 'BGD', '[{"q":1}]', 25000),
    ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', 3, 'in_transit', '07701234567', 'Karrada', 'BGD', 'BGD', '[{"q":1}]', 25000),
    ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000000a', 4, 'delivered', '07701234567', 'Karrada', 'BGD', 'BGD', '[{"q":1}]', 25000),
    ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 1, 'new', '07709999999', 'Ankawa', 'EBL', 'EBL', '[{"q":1}]', 10000);
INSERT INTO public.orders (id, tenant_id, order_id, status, original_order_id, is_replacement) VALUES
    ('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-00000000000a', 5, 'new', '00000000-0000-0000-0000-0000000000a4', true);
