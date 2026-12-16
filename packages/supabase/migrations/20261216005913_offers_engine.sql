-- =====================================================================
-- The offer engine: product groups and offers
-- =====================================================================
-- One table of offers for the new builder. An offer is five parts: what it
-- is on (scope), a condition, what the shopper gets (reward), and when.
-- The pricing rule lives in @scheniders/shared offer-engine; the store's
-- pages and the checkout server both call it. This migration is additive:
-- the older engines (order-form add-ons, after-order deals, quantity
-- prices, store codes, shipping settings) are not touched.
--
--   1. product_groups: a named set of products an offer can point at.
--   2. offers: the rules.
--   3. tg_offer_scope_guard: an offer's products and group belong to its shop.
--   4. tg_offer_cost_guard: a price offer that sells below cost needs a
--      fresh confirmation, the same rule as every other offer kind.
-- =====================================================================
BEGIN;

-- 1. Product groups ------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_groups (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    name        text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
    product_ids uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(product_ids) <= 500),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_groups_tenant ON public.product_groups (tenant_id);

-- 2. Offers ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.offers (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id         uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    name              text CHECK (name IS NULL OR length(name) <= 120),
    scope_kind        text NOT NULL CHECK (scope_kind IN ('store', 'group', 'products')),
    group_id          uuid REFERENCES public.product_groups(id) ON DELETE CASCADE,
    product_ids       uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(product_ids) <= 500),
    min_subtotal_iqd  integer CHECK (min_subtotal_iqd IS NULL OR min_subtotal_iqd > 0),
    min_pieces        integer CHECK (min_pieces IS NULL OR min_pieces BETWEEN 1 AND 999),
    governorates      text[] CHECK (governorates IS NULL OR cardinality(governorates) <= 18),
    reward_kind       text NOT NULL CHECK (reward_kind IN ('percent', 'amount', 'fixed_price', 'free_delivery', 'delivery_fee')),
    reward_value      integer,
    is_active         boolean NOT NULL DEFAULT false,
    combines          boolean NOT NULL DEFAULT true,
    starts_at         timestamptz,
    ends_at           timestamptz,
    loss_confirmed_at timestamptz,
    created_by        uuid DEFAULT auth.uid(),
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT offers_scope_chk CHECK (
        (scope_kind = 'store' AND group_id IS NULL AND cardinality(product_ids) = 0)
        OR (scope_kind = 'group' AND group_id IS NOT NULL AND cardinality(product_ids) = 0)
        OR (scope_kind = 'products' AND group_id IS NULL AND cardinality(product_ids) >= 1)
    ),
    CONSTRAINT offers_reward_chk CHECK (
        (reward_kind = 'percent' AND reward_value BETWEEN 1 AND 99)
        OR (reward_kind IN ('amount', 'fixed_price') AND reward_value > 0)
        OR (reward_kind = 'delivery_fee' AND reward_value >= 0)
        OR (reward_kind = 'free_delivery' AND reward_value IS NULL)
    ),
    CONSTRAINT offers_dates_chk CHECK (starts_at IS NULL OR ends_at IS NULL OR starts_at < ends_at)
);
-- The store reads a shop's live offers on every page and at checkout.
CREATE INDEX IF NOT EXISTS idx_offers_tenant_active ON public.offers (tenant_id, created_at) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_offers_group ON public.offers (group_id) WHERE group_id IS NOT NULL;

COMMENT ON TABLE public.offers IS
  'Offer builder rules, priced by @scheniders/shared offer-engine on the store pages and at checkout.';
COMMENT ON COLUMN public.offers.loss_confirmed_at IS
  'Set when a member confirmed an offer that sells below cost. Non-null means below cost. Never sent to the store.';

-- 3. Scope guard -----------------------------------------------------------
-- An offer or a group names products by id in an array, which a foreign key
-- cannot check. Every named product, and the offer's group, must belong to
-- the row's shop. SECURITY DEFINER so the check also holds for a writer who
-- cannot read products; every read is scoped to the row's tenant.
CREATE OR REPLACE FUNCTION public.tg_offer_scope_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_named integer;
    v_found integer;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
            RAISE EXCEPTION 'offer_tenant_fixed' USING ERRCODE = '42501';
        END IF;
        NEW.updated_at := now();
    END IF;

    SELECT count(DISTINCT u) INTO v_named FROM unnest(NEW.product_ids) u;
    IF v_named <> cardinality(NEW.product_ids) THEN
        RAISE EXCEPTION 'offer_products_repeated' USING ERRCODE = '22023';
    END IF;
    IF v_named > 0 THEN
        SELECT count(*) INTO v_found
          FROM public.products p
         WHERE p.id = ANY (NEW.product_ids) AND p.tenant_id = NEW.tenant_id;
        IF v_found <> v_named THEN
            RAISE EXCEPTION 'offer_product_foreign' USING ERRCODE = '42501';
        END IF;
    END IF;

    -- Nested, not AND-ed: a product_groups row has no group_id field, and
    -- PL/pgSQL resolves every field of an expression it evaluates.
    IF TG_TABLE_NAME = 'offers' THEN
        IF NEW.group_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.product_groups g WHERE g.id = NEW.group_id AND g.tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'offer_group_foreign' USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.tg_offer_scope_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_a_product_groups_scope_guard ON public.product_groups;
CREATE TRIGGER trg_a_product_groups_scope_guard
    BEFORE INSERT OR UPDATE ON public.product_groups
    FOR EACH ROW EXECUTE FUNCTION public.tg_offer_scope_guard();
DROP TRIGGER IF EXISTS trg_a_offers_scope_guard ON public.offers;
CREATE TRIGGER trg_a_offers_scope_guard
    BEFORE INSERT OR UPDATE ON public.offers
    FOR EACH ROW EXECUTE FUNCTION public.tg_offer_scope_guard();

-- 4. Below-cost guard ----------------------------------------------------
-- The same rule as the other offer kinds (tg_offer_value_guard): switching
-- on a price offer that sells a product below its cost needs a fresh
-- confirmation, and loss_confirmed_at is non-null exactly while the offer is
-- below cost. The offer price is the engine's: rounded down to 250 IQD.
-- Chosen products must all have a cost saved; a store or group offer is
-- checked on the products that have one. Runs after the scope guard (the
-- trigger name sorts later), so a foreign product is refused before its
-- cost is read. Delivery rewards have no unit price and are not checked.
CREATE OR REPLACE FUNCTION public.tg_offer_cost_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_fresh_confirm boolean;
    v_missing boolean;
    v_below boolean;
BEGIN
    IF NEW.reward_kind NOT IN ('percent', 'amount', 'fixed_price') THEN
        NEW.loss_confirmed_at := NULL;
        RETURN NEW;
    END IF;
    IF TG_OP = 'INSERT' THEN
        v_fresh_confirm := NEW.loss_confirmed_at IS NOT NULL;
    ELSE
        v_fresh_confirm := NEW.loss_confirmed_at IS NOT NULL
            AND NEW.loss_confirmed_at IS DISTINCT FROM OLD.loss_confirmed_at;
    END IF;

    WITH in_scope AS (
        SELECT p.id,
               COALESCE(NULLIF(p.website_price, 0), p.price)::numeric AS base,
               GREATEST(
                   COALESCE(NULLIF(p.cost, 0), 0),
                   COALESCE((SELECT max(NULLIF(v.cost, 0)) FROM public.product_variants v
                              WHERE v.product_id = p.id AND v.is_enabled IS DISTINCT FROM false), 0)
               )::numeric AS cost
          FROM public.products p
         WHERE p.tenant_id = NEW.tenant_id
           AND p.is_archived IS DISTINCT FROM true
           AND p.is_supply IS DISTINCT FROM true
           AND (NEW.scope_kind = 'store'
                OR (NEW.scope_kind = 'products' AND p.id = ANY (NEW.product_ids))
                OR (NEW.scope_kind = 'group' AND p.id = ANY (
                        SELECT unnest(g.product_ids) FROM public.product_groups g
                         WHERE g.id = NEW.group_id AND g.tenant_id = NEW.tenant_id)))
    ), priced AS (
        SELECT s.cost,
               floor((CASE NEW.reward_kind
                        WHEN 'percent' THEN s.base * (1 - NEW.reward_value / 100.0)
                        WHEN 'amount' THEN s.base - NEW.reward_value
                        ELSE NEW.reward_value END) / 250) * 250 AS offer_price,
               s.base
          FROM in_scope s
    )
    SELECT COALESCE(bool_or(cost = 0), false),
           COALESCE(bool_or(cost > 0 AND offer_price > 0 AND offer_price < base AND offer_price < cost), false)
      INTO v_missing, v_below
      FROM priced;

    IF NEW.is_active AND NEW.scope_kind = 'products' AND v_missing THEN
        RAISE EXCEPTION 'offer_cost_missing' USING ERRCODE = 'P0001';
    END IF;
    IF NOT v_below THEN
        NEW.loss_confirmed_at := NULL;
    ELSIF NEW.is_active AND NOT v_fresh_confirm
          AND (TG_OP = 'INSERT' OR NOT OLD.is_active OR OLD.loss_confirmed_at IS NULL
               OR ROW(NEW.scope_kind, NEW.group_id, NEW.product_ids, NEW.reward_kind, NEW.reward_value)
                  IS DISTINCT FROM ROW(OLD.scope_kind, OLD.group_id, OLD.product_ids, OLD.reward_kind, OLD.reward_value)) THEN
        RAISE EXCEPTION 'offer_below_cost' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.tg_offer_cost_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_b_offers_cost_guard ON public.offers;
CREATE TRIGGER trg_b_offers_cost_guard
    BEFORE INSERT OR UPDATE ON public.offers
    FOR EACH ROW EXECUTE FUNCTION public.tg_offer_cost_guard();

-- 5. Who may read and write ----------------------------------------------
ALTER TABLE public.product_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_select ON public.product_groups;
CREATE POLICY tenant_isolation_select ON public.product_groups
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
DROP POLICY IF EXISTS product_groups_insert ON public.product_groups;
CREATE POLICY product_groups_insert ON public.product_groups
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
DROP POLICY IF EXISTS product_groups_update ON public.product_groups;
CREATE POLICY product_groups_update ON public.product_groups
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
DROP POLICY IF EXISTS product_groups_delete ON public.product_groups;
CREATE POLICY product_groups_delete ON public.product_groups
    FOR DELETE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'));

DROP POLICY IF EXISTS tenant_isolation_select ON public.offers;
CREATE POLICY tenant_isolation_select ON public.offers
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
DROP POLICY IF EXISTS offers_insert ON public.offers;
CREATE POLICY offers_insert ON public.offers
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
DROP POLICY IF EXISTS offers_update ON public.offers;
CREATE POLICY offers_update ON public.offers
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
DROP POLICY IF EXISTS offers_delete ON public.offers;
CREATE POLICY offers_delete ON public.offers
    FOR DELETE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'));

-- The store's pages read live offers as an anonymous visitor. Only offers
-- that are switched on, of shops that are open, and never the loss mark or
-- who made the offer. A group's name stays private; its products do not.
DROP POLICY IF EXISTS public_storefront_read ON public.offers;
CREATE POLICY public_storefront_read ON public.offers
    FOR SELECT TO anon
    USING (is_active AND tenant_id IN (SELECT id FROM public.tenants WHERE status IN ('trial', 'active')));
DROP POLICY IF EXISTS public_storefront_read ON public.product_groups;
CREATE POLICY public_storefront_read ON public.product_groups
    FOR SELECT TO anon
    USING (tenant_id IN (SELECT id FROM public.tenants WHERE status IN ('trial', 'active')));

REVOKE ALL ON public.offers FROM anon, authenticated;
REVOKE ALL ON public.product_groups FROM anon, authenticated;
GRANT SELECT (id, tenant_id, scope_kind, group_id, product_ids, min_subtotal_iqd, min_pieces, governorates,
              reward_kind, reward_value, is_active, combines, starts_at, ends_at, created_at)
    ON public.offers TO anon;
GRANT SELECT (id, tenant_id, product_ids) ON public.product_groups TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.offers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_groups TO authenticated;
GRANT ALL ON public.offers TO service_role;
GRANT ALL ON public.product_groups TO service_role;

COMMIT;
