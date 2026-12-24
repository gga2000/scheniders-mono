-- Fixture for admin-all-stores.test.sql (admin app package 5, All stores):
-- a throwaway Postgres 16 database shaped like the live objects the
-- migration 20261216050000_admin_all_stores.sql reads. Columns and types are
-- copied from the live project (information_schema, 2026-12-16); tables carry
-- only the columns the migration and the test use.
-- NEVER run this against Supabase: it creates roles, schemas and tables.

DO $roles$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;

CREATE SCHEMA extensions;
CREATE EXTENSION pg_trgm WITH SCHEMA extensions;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated, service_role;
-- Supabase grants new objects in public to every API role; the migration must
-- take that back itself.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'suspended', 'cancelled', 'limited');

CREATE TABLE public.tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name text NOT NULL,
    slug text NOT NULL,
    status public.tenant_status NOT NULL DEFAULT 'trial',
    display_id bigint NOT NULL,
    branding jsonb DEFAULT '{}'::jsonb,
    is_demo boolean NOT NULL DEFAULT false,
    is_prospect boolean NOT NULL DEFAULT false
);

CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    order_id text NOT NULL UNIQUE,
    customer_name text NOT NULL,
    phone text NOT NULL,
    secondary_phone text,
    city text,
    governorate_code text,
    items jsonb NOT NULL DEFAULT '[]'::jsonb,
    price numeric NOT NULL,
    status text NOT NULL DEFAULT 'new',
    source text,
    is_return boolean DEFAULT false,
    is_replacement boolean DEFAULT false,
    is_test boolean DEFAULT false,
    guide_practice boolean NOT NULL DEFAULT false,
    take_kind text,
    deleted_at timestamptz,
    address_details text,
    is_archived boolean DEFAULT false,
    original_order_id uuid,
    delivered_at timestamptz,
    refunded_at timestamptz,
    refund_status text
);
CREATE TABLE public.order_status_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL REFERENCES public.orders (id) ON DELETE CASCADE,
    from_status text,
    to_status text NOT NULL
);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- As live (trg_orders_updated_at): every update stamps updated_at.
CREATE FUNCTION public.set_orders_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.set_orders_updated_at();

CREATE TABLE public.admin_users (
    user_id uuid PRIMARY KEY,
    admin_role text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    display_name text,
    email text
);

CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    admin_label text,
    actor_email text,
    tenant_id uuid REFERENCES public.tenants (id) ON DELETE SET NULL,
    action text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- The helpers the migration's indexes and functions call. run.sh loads the
-- newest definitions from the migrations again on top (.functions).
SET check_function_bodies = off;
-- public.loyalty_phone_key from 20260910211209_loyalty_phone_key_pin_search_path.sql
CREATE OR REPLACE FUNCTION public.loyalty_phone_key(_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE WHEN n ~ '^7[0-9]{9}$' THEN '0' || n END
  FROM (SELECT public.normalize_phone(_phone) AS n) x;
$$;

-- public.normalize_phone from 20260101000000_base_schema.sql
CREATE OR REPLACE FUNCTION public.normalize_phone(input_phone text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $function$
DECLARE
    clean_phone TEXT;
BEGIN
    clean_phone := translate(input_phone, '٠١٢٣٤٥٦٧٨٩', '0123456789');
    clean_phone := translate(clean_phone, '۰۱۲۳۴۵۶۷۸۹', '0123456789');
    clean_phone := regexp_replace(clean_phone, '\D', '', 'g');
    IF clean_phone LIKE '964%' THEN
        clean_phone := substring(clean_phone FROM 4);
    END IF;
    IF clean_phone LIKE '0%' THEN
        clean_phone := substring(clean_phone FROM 2);
    END IF;
    RETURN clean_phone;
END;
$function$;

-- public.search_fold_phone from 20261116152931_b9_search_folds_inline.sql
CREATE OR REPLACE FUNCTION public.search_fold_phone(_phone text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
AS $function$
    SELECT pg_catalog.regexp_replace(
             pg_catalog.regexp_replace(
               pg_catalog.regexp_replace(
                 pg_catalog.regexp_replace(pg_catalog.translate(_phone, '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'),
               '^00', ''),
             '^964', ''),
           '^0', '');
$function$;

-- public.normalize_phone_for_search from 20261116152931_b9_search_folds_inline.sql
CREATE OR REPLACE FUNCTION public.normalize_phone_for_search(_phone text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
 SET search_path TO 'public'
AS $function$
    SELECT public.search_fold_phone(_phone);
$function$;

-- public.search_fold_arabic from 20261116152931_b9_search_folds_inline.sql
CREATE OR REPLACE FUNCTION public.search_fold_arabic(_text text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
AS $function$
    SELECT pg_catalog.lower(pg_catalog.btrim(
        pg_catalog.translate(
            pg_catalog.regexp_replace(
                pg_catalog.regexp_replace(_text,
                    '[' OPERATOR(pg_catalog.||) pg_catalog.chr(1611) OPERATOR(pg_catalog.||) '-'
                        OPERATOR(pg_catalog.||) pg_catalog.chr(1631) OPERATOR(pg_catalog.||) pg_catalog.chr(1600)
                        OPERATOR(pg_catalog.||) ']',
                    '', 'g'),
                pg_catalog.chr(1648), '', 'g'),
            'آأإٱةىیکەۀ',
            'ااااهييكهه'
        )
    ));
$function$;

-- public.normalize_arabic_text_for_search from 20261116152931_b9_search_folds_inline.sql
CREATE OR REPLACE FUNCTION public.normalize_arabic_text_for_search(_text text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
 SET search_path TO 'public'
AS $function$
    SELECT public.search_fold_arabic(_text);
$function$;

-- public.admin_order_counts from 20261203150257_admin_shop_order_totals.sql
CREATE OR REPLACE FUNCTION public.admin_order_counts(
    _deleted_at timestamptz, _status text, _is_test boolean, _guide_practice boolean, _take_kind text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT _deleted_at IS NULL
       AND coalesce(_status <> 'pending_checkout', false)
       AND NOT coalesce(_is_test, false)
       AND NOT coalesce(_guide_practice, false)
       AND _take_kind IS NULL
$function$;

-- public.merchant_code from 20261116034450_admin_merchant_code_search.sql
CREATE OR REPLACE FUNCTION public.merchant_code(shop public.tenants)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT lpad(shop.display_id::text, greatest(6, length(shop.display_id::text)), '0');
$$;

-- What a customer spent, as the shop's own Customers page works it out:
-- customer_order_facts and its helpers, from
-- 20261030231031_customer_trust_on_facts_and_ever_delivered_guard.sql
-- public.order_base_id from 20260901221806_order_base_id_and_customer_order_counts.sql
CREATE OR REPLACE FUNCTION public.order_base_id(_order_id text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path TO 'public'
AS $function$
    SELECT CASE
        WHEN _order_id IS NULL OR _order_id = '' THEN ''
        WHEN _order_id ~ 'LF-(\d+)-\d+$' THEN (regexp_match(_order_id, 'LF-(\d+)-\d+$'))[1]
        WHEN _order_id LIKE 'DLV-%' THEN overlay(_order_id placing '' from 1 for 4)
        WHEN _order_id ~ '\d' THEN (regexp_match(_order_id, '\d+'))[1]
        ELSE _order_id
    END;
$function$;

-- public.order_was_delivered from 20261031003357_order_delivered_at_stamp_and_history_from.sql
CREATE OR REPLACE FUNCTION public.order_was_delivered(p_order_id uuid, p_delivered_at timestamptz)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
    SELECT p_delivered_at IS NOT NULL
        OR EXISTS (SELECT 1 FROM public.order_status_history h
                    WHERE h.order_id = p_order_id
                      AND (h.to_status IN ('delivered', 'completed')
                           OR h.from_status IN ('delivered', 'completed')));
$function$;

CREATE OR REPLACE VIEW public.customer_order_facts AS
WITH src AS (
    SELECT
        o.*,
        orig.id     AS orig_id,
        orig.order_id AS orig_order_id,
        orig.price  AS orig_price,
        -- An exchanged purchase stays a purchase: staff used to mark the
        -- delivered original "rejected" (or cancelled / no answer) once an
        -- exchange or return was made for it. The customer paid and kept an
        -- item, so it counts as delivered.
        CASE WHEN ex.exchanged THEN 'delivered' ELSE o.status::text END AS eff_status,
        -- Same rule for the purchase an after-sale row points at (that row is
        -- itself the exchange or return).
        CASE WHEN oex.exchanged THEN 'delivered' ELSE orig.status::text END AS orig_eff_status
    FROM public.orders o
    LEFT JOIN public.orders orig
           ON orig.id = o.original_order_id
          AND orig.tenant_id = o.tenant_id
          AND orig.deleted_at IS NULL
          AND NOT COALESCE(orig.is_test, false)
    -- Looked up once per row, and only for a closed-unsold purchase.
    LEFT JOIN LATERAL (
        SELECT true AS exchanged
         WHERE NOT COALESCE(o.is_return, false)
           AND o.status::text IN ('rejected', 'no_response', 'cancelled')
           AND public.order_was_delivered(o.id, o.delivered_at)
           AND EXISTS (SELECT 1 FROM public.orders c
                        WHERE c.original_order_id = o.id
                          AND c.tenant_id = o.tenant_id
                          AND c.deleted_at IS NULL)
    ) ex ON true
    LEFT JOIN LATERAL (
        SELECT true AS exchanged
         WHERE NOT COALESCE(orig.is_return, false)
           AND orig.status::text IN ('rejected', 'no_response', 'cancelled')
           AND public.order_was_delivered(orig.id, orig.delivered_at)
    ) oex ON true
    WHERE o.phone IS NOT NULL
      AND o.deleted_at IS NULL
      AND NOT COALESCE(o.is_archived, false)
      AND NOT COALESCE(o.is_test, false)
      AND o.status::text <> 'pending_checkout'
      AND public.normalize_phone_for_search(o.phone) <> ''
),
f AS (
    SELECT
        s.tenant_id,
        public.normalize_phone_for_search(s.phone)                 AS norm_phone,
        s.id,
        public.order_base_id(COALESCE(s.orig_order_id, s.order_id)) AS base_id,
        s.created_at,
        s.eff_status                                               AS status,
        COALESCE(s.is_return, false)                               AS is_return,
        s.customer_name,
        s.city,
        s.governorate_code,
        s.secondary_phone,
        s.address_details,
        s.price,
        s.items,
        s.orig_id,
        s.orig_price,
        s.orig_eff_status,
        (s.eff_status = 'refund_delivered'
            OR s.refunded_at IS NOT NULL
            OR s.refund_status::text IN ('pending', 'refunded'))  AS is_refund_signal,
        -- Severe risk is a refused or unanswered purchase. A refused return
        -- pickup is not the customer refusing to pay.
        (NOT COALESCE(s.is_return, false)
            AND s.eff_status IN ('rejected', 'no_response'))       AS is_severe
    FROM src s
)
SELECT
    f.tenant_id,
    f.norm_phone,
    f.id,
    f.base_id,
    f.created_at,
    f.status,
    f.is_return,
    f.customer_name,
    f.city,
    f.governorate_code,
    f.secondary_phone,
    f.address_details,
    -- One delivery per purchase: a split order (LF-123-1, LF-123-2) delivered
    -- in two parcels is one delivered order, not two.
    (NOT f.is_return AND f.orig_id IS NULL
        AND f.status IN ('completed', 'delivered')
        AND row_number() OVER (
            PARTITION BY f.tenant_id, f.norm_phone, f.base_id,
                         (NOT f.is_return AND f.orig_id IS NULL AND f.status IN ('completed', 'delivered'))
            ORDER BY f.created_at, f.id) = 1)                      AS is_delivered,
    CASE
        WHEN NOT f.is_return AND f.status IN ('completed', 'delivered') AND f.orig_id IS NULL
            THEN COALESCE(f.price, 0)
        WHEN NOT f.is_return AND f.status IN ('completed', 'delivered')
             AND f.orig_eff_status IN ('completed', 'delivered')
            THEN greatest(COALESCE(f.price, 0), -abs(COALESCE(f.orig_price, 0)))
        WHEN f.is_return AND f.status = 'refund_delivered'
             AND f.orig_eff_status IN ('completed', 'delivered')
            THEN -least(abs(COALESCE(f.price, 0)), abs(COALESCE(f.orig_price, 0)))
        ELSE 0
    END                                                            AS spend_delta,
    f.is_refund_signal,
    CASE
        WHEN NOT f.is_return AND f.orig_id IS NULL
             AND f.status IN ('completed', 'delivered')
             AND jsonb_typeof(f.items) = 'array'
            THEN (SELECT COALESCE(sum((e ->> 'quantity')::numeric), 0) FROM jsonb_array_elements(f.items) e)
        ELSE 0
    END                                                            AS delivered_items,
    f.is_severe,
    -- A refund is a minor signal, once per purchase, and not on top of a
    -- purchase that already counts as severe.
    (f.is_refund_signal
        AND NOT bool_or(f.is_severe) OVER (PARTITION BY f.tenant_id, f.norm_phone, f.base_id)) AS is_minor_refund
FROM f;

INSERT INTO public.tenants (id, business_name, slug, status, display_id, is_demo, is_prospect) VALUES
    ('a0000000-0000-0000-0000-00000000000a', 'Perfume shop', 'perfume', 'active', 100012, false, false),
    ('b0000000-0000-0000-0000-00000000000b', 'Phone cases', 'cases', 'trial', 100095, false, false),
    ('d0000000-0000-0000-0000-00000000000d', 'Demo store', 'mithal', 'active', 100159, true, false),
    ('e0000000-0000-0000-0000-00000000000e', 'Lead store', 'lead', 'trial', 100200, false, true);

INSERT INTO public.admin_users (user_id, admin_role, is_active, display_name, email) VALUES
    ('11111111-1111-1111-1111-111111111111', 'super_admin', true, 'Ali', 'ali@example.test'),
    ('22222222-2222-2222-2222-222222222222', 'support_staff', true, 'Noor', 'noor@example.test');

-- Ahmed: two numbers on one order (one in +964 form at the second shop).
INSERT INTO public.orders (tenant_id, order_id, customer_name, phone, secondary_phone, city, governorate_code, items, price, status, created_at) VALUES
    ('a0000000-0000-0000-0000-00000000000a', 'A1', 'أحمد كاظم', '07701112222', '07709998888', 'Karrada', 'BGD',
     '[{"name":"Envoy","quantity":1,"image_url":"x.png"}]', 30000, 'delivered', now() - interval '20 days'),
    ('b0000000-0000-0000-0000-00000000000b', 'B1', 'احمد', '+964 770 999 8888', NULL, 'Karrada', 'BGD',
     '[{"name":"Case","quantity":2}]', 20000, 'completed', now() - interval '10 days'),
    ('a0000000-0000-0000-0000-00000000000a', 'A2', 'أحمد كاظم', '0770 111 2222', NULL, 'Karrada', 'BGD',
     '[{"name":"Fusion","quantity":1}]', 25000, 'rejected', now() - interval '5 days'),
    -- A return order: listed, never a purchase.
    ('b0000000-0000-0000-0000-00000000000b', 'B2', 'احمد', '07709998888', NULL, 'Karrada', 'BGD',
     '[]', 20000, 'refund_delivered', now() - interval '4 days');
UPDATE public.orders
   SET is_return = true, original_order_id = (SELECT b.id FROM public.orders b WHERE b.order_id = 'B1')
 WHERE order_id = 'B2';

-- Zainab: one new order today, at the first shop. Never before midnight in Baghdad: a minute ago can be yesterday.
INSERT INTO public.orders (tenant_id, order_id, customer_name, phone, city, governorate_code, price, status, created_at) VALUES
    ('a0000000-0000-0000-0000-00000000000a', 'A3', 'زينب', '07801234567', 'Basra', 'BAS', 45000, 'new',
     greatest(now() - interval '1 minute', date_trunc('day', now(), 'Asia/Baghdad'))),
    -- Hassan: cancelled at the second shop.
    ('b0000000-0000-0000-0000-00000000000b', 'B3', 'حسن', '07505556666', 'Erbil', 'ERB', 12000, 'cancelled', now() - interval '2 days');

-- Orders that never count.
INSERT INTO public.orders (tenant_id, order_id, customer_name, phone, price, status, created_at, is_test, guide_practice, take_kind, deleted_at) VALUES
    ('d0000000-0000-0000-0000-00000000000d', 'D1', 'Demo', '07701112222', 99000, 'delivered', now() - interval '3 days', false, false, NULL, NULL),
    ('e0000000-0000-0000-0000-00000000000e', 'E1', 'Lead', '07701112222', 99000, 'delivered', now() - interval '3 days', false, false, NULL, NULL),
    ('a0000000-0000-0000-0000-00000000000a', 'T1', 'Test', '07801234567', 99000, 'delivered', now() - interval '3 days', true, false, NULL, NULL),
    ('a0000000-0000-0000-0000-00000000000a', 'P1', 'Cart', '07801234567', 99000, 'pending_checkout', now() - interval '3 days', false, false, NULL, NULL),
    ('a0000000-0000-0000-0000-00000000000a', 'G1', 'Guide', '07801234567', 99000, 'delivered', now() - interval '3 days', false, true, NULL, NULL),
    ('a0000000-0000-0000-0000-00000000000a', 'K1', 'Take', '07801234567', 99000, 'delivered', now() - interval '3 days', false, false, 'stock', NULL),
    ('a0000000-0000-0000-0000-00000000000a', 'X1', 'Gone', '07801234567', 99000, 'delivered', now() - interval '3 days', false, false, NULL, now());
