-- =====================================================================
-- Offers system, phase 1 (the «العروض» page)
-- =====================================================================
-- One place for every offer a shop makes: the add-on box in the order form
-- (product_order_bumps), the one-tap offer after the order with an optional
-- last chance (post_purchase_offers), and the confirm helper staff use while
-- confirming an order. Both offer tables already run live (the Envoy deal,
-- the existing add-on boxes); they are extended, not replaced.
--
--   1. post_purchase_offers: a name, the look (short card or story page),
--      per-offer copy, category triggers, a last chance (its own product and
--      price), and the below-cost confirmation.
--   2. product_order_bumps: a fixed price (null keeps today's percent) and
--      the below-cost confirmation. One row per (product, add-on), and the
--      product editor's save now keeps each row's id, so an offer's counts
--      survive the next product save.
--   3. tg_offer_value_guard: an active offer whose product has no cost on
--      file is refused (offer_cost_missing); one priced below cost needs a
--      fresh confirmation (offer_below_cost). Only a changed price or a
--      newly switched-on offer is checked, so a later cost edit never blocks
--      an unrelated write.
--   4. offer_settings: per shop, pause every offer, and the confirm helper
--      switch (off by default). products.edit writes, members read.
--   5. offer_events: shown / taken / declined per order and offer. Written
--      only by the storefront (service role) and the confirm-helper RPCs;
--      members read their own shop's rows.
--   6. tenant_offers_allowed: offers belong to the 25,000 plans and up
--      (growth, professional) plus enterprise and internal. Same list as
--      offersAllowed() in packages/shared/src/offers.ts.
--   7. confirm_helper_add_line / confirm_helper_note: staff add the offer to
--      a new order (orders.edit), or note it was shown / refused.
--   8. offer_stats: the Offers page's counts; profit inputs only for roles
--      that may see product cost.
--   9. The live Envoy deal keeps its words and story page, and its last
--      chance (Envoy again at the same 19,000) becomes an explicit row value.
--
-- Every offer line on an order carries `offer: {source, id, placement,
-- name}`; a line added after the order also keeps `added_after_order`. At
-- most one offer line per order, whatever the source.
-- =====================================================================

BEGIN;

-- 1. After-order offers ---------------------------------------------------
ALTER TABLE public.post_purchase_offers
    ADD COLUMN IF NOT EXISTS name text,
    ADD COLUMN IF NOT EXISTS look text NOT NULL DEFAULT 'card',
    ADD COLUMN IF NOT EXISTS copy jsonb,
    ADD COLUMN IF NOT EXISTS trigger_category_ids uuid[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS last_chance_product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS last_chance_price integer,
    ADD COLUMN IF NOT EXISTS loss_confirmed_at timestamptz,
    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.post_purchase_offers
    DROP CONSTRAINT IF EXISTS post_purchase_offers_name_len,
    DROP CONSTRAINT IF EXISTS post_purchase_offers_look,
    DROP CONSTRAINT IF EXISTS post_purchase_offers_copy_object,
    DROP CONSTRAINT IF EXISTS post_purchase_offers_last_chance_price,
    DROP CONSTRAINT IF EXISTS post_purchase_offers_last_chance_pair;
ALTER TABLE public.post_purchase_offers
    ADD CONSTRAINT post_purchase_offers_name_len CHECK (name IS NULL OR char_length(name) <= 80),
    ADD CONSTRAINT post_purchase_offers_look CHECK (look IN ('card', 'story')),
    ADD CONSTRAINT post_purchase_offers_copy_object CHECK (copy IS NULL OR jsonb_typeof(copy) = 'object'),
    ADD CONSTRAINT post_purchase_offers_last_chance_price CHECK (last_chance_price IS NULL OR last_chance_price > 0),
    -- A last chance names its product and its price, or neither. Deleting
    -- the last-chance product clears both (tg_offer_value_guard).
    ADD CONSTRAINT post_purchase_offers_last_chance_pair
        CHECK ((last_chance_product_id IS NULL) = (last_chance_price IS NULL));

-- Both product columns belong to the row's tenant.
DROP TRIGGER IF EXISTS trg_post_purchase_offers_tenant_guard ON public.post_purchase_offers;
CREATE TRIGGER trg_post_purchase_offers_tenant_guard
    BEFORE INSERT OR UPDATE ON public.post_purchase_offers
    FOR EACH ROW EXECUTE FUNCTION public.tg_product_child_tenant_guard('offer_product_id', 'last_chance_product_id');

-- 2. Order-form add-ons ----------------------------------------------------
ALTER TABLE public.product_order_bumps
    ADD COLUMN IF NOT EXISTS fixed_price integer,
    ADD COLUMN IF NOT EXISTS loss_confirmed_at timestamptz;
ALTER TABLE public.product_order_bumps DROP CONSTRAINT IF EXISTS product_order_bumps_fixed_price;
ALTER TABLE public.product_order_bumps
    ADD CONSTRAINT product_order_bumps_fixed_price CHECK (fixed_price IS NULL OR fixed_price > 0);
-- Measured 6 Dec: no duplicate (product, add-on) pairs.
CREATE UNIQUE INDEX IF NOT EXISTS product_order_bumps_product_bump_key
    ON public.product_order_bumps (product_id, bump_product_id);

-- The product editor saves its add-ons through save_product_children, which
-- replaced every row (new ids each save). Add-ons are now kept by their
-- (product, add-on) pair: rows no longer in the list go, the rest are
-- updated in place (only the columns sent), new pairs are inserted.
CREATE OR REPLACE FUNCTION public.save_product_children(p_product_id uuid, p_children jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_tenant uuid;
    v_table text;
    v_rows jsonb;
    v_cols text;
    v_set text;
BEGIN
    SELECT tenant_id INTO v_tenant FROM public.products WHERE id = p_product_id;
    IF v_tenant IS NULL THEN
        RAISE EXCEPTION 'product not found' USING ERRCODE = 'P0002';
    END IF;

    FOR v_table, v_rows IN SELECT key, value FROM jsonb_each(p_children) LOOP
        IF v_table NOT IN ('product_options', 'product_tiered_pricing', 'product_order_bumps',
                           'product_related', 'product_suppliers', 'product_bundle_items') THEN
            RAISE EXCEPTION 'unknown product child table %', v_table USING ERRCODE = '22023';
        END IF;
        IF jsonb_typeof(v_rows) <> 'array' THEN
            RAISE EXCEPTION '% must be an array', v_table USING ERRCODE = '22023';
        END IF;

        IF v_table = 'product_order_bumps' THEN
            DELETE FROM public.product_order_bumps b
             WHERE b.product_id = p_product_id
               AND NOT EXISTS (
                   SELECT 1 FROM jsonb_array_elements(v_rows) r
                    WHERE r->>'bump_product_id' = b.bump_product_id::text);
        ELSE
            EXECUTE format('DELETE FROM public.%I WHERE product_id = $1', v_table) USING p_product_id;
        END IF;

        IF jsonb_array_length(v_rows) > 0 THEN
            SELECT string_agg(quote_ident(c.column_name), ', '),
                   string_agg(format('%1$I = EXCLUDED.%1$I', c.column_name), ', ')
                       FILTER (WHERE c.column_name <> 'bump_product_id')
              INTO v_cols, v_set
              FROM information_schema.columns c
             WHERE c.table_schema = 'public'
               AND c.table_name = v_table
               AND c.column_name NOT IN ('id', 'product_id', 'tenant_id', 'created_at')
               AND EXISTS (SELECT 1 FROM jsonb_array_elements(v_rows) r WHERE r ? c.column_name);

            IF v_cols IS NULL THEN
                RAISE EXCEPTION '% rows have no known columns', v_table USING ERRCODE = '22023';
            END IF;

            IF v_table = 'product_order_bumps' THEN
                EXECUTE format(
                    'INSERT INTO public.product_order_bumps (product_id, tenant_id, %1$s)
                     SELECT $1, $2, %1$s FROM jsonb_populate_recordset(NULL::public.product_order_bumps, $3)
                     ON CONFLICT (product_id, bump_product_id) DO %2$s',
                    v_cols, CASE WHEN v_set IS NULL THEN 'NOTHING' ELSE 'UPDATE SET ' || v_set END)
                USING p_product_id, v_tenant, v_rows;
            ELSE
                EXECUTE format(
                    'INSERT INTO public.%1$I (product_id, tenant_id, %2$s)
                     SELECT $1, $2, %2$s FROM jsonb_populate_recordset(NULL::public.%1$I, $3)',
                    v_table, v_cols)
                USING p_product_id, v_tenant, v_rows;
            END IF;
        END IF;
    END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_product_children(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_product_children(uuid, jsonb) TO authenticated;

-- 3. Below-cost guard -------------------------------------------------------
-- SECURITY DEFINER to read product cost (not granted to members). The cost
-- read is scoped to the row's tenant, and the trigger name sorts after the
-- tenant guard, so a foreign product is refused before its cost is read.
CREATE OR REPLACE FUNCTION public.tg_offer_value_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_pids uuid[];
    v_prices numeric[];
    v_changed boolean[];
    v_switched_on boolean;
    v_fresh_confirm boolean;
    v_cost numeric;
    v_below boolean := false;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_switched_on := NEW.is_active;
        v_fresh_confirm := NEW.loss_confirmed_at IS NOT NULL;
    ELSE
        v_switched_on := NEW.is_active AND NOT OLD.is_active;
        v_fresh_confirm := NEW.loss_confirmed_at IS NOT NULL
            AND NEW.loss_confirmed_at IS DISTINCT FROM OLD.loss_confirmed_at;
    END IF;

    IF TG_TABLE_NAME = 'post_purchase_offers' THEN
        IF TG_OP = 'UPDATE' THEN
            NEW.updated_at := now();
            -- The last-chance product went (deleted, or cleared): its price
            -- goes with it, never onto another product.
            IF OLD.last_chance_product_id IS NOT NULL AND NEW.last_chance_product_id IS NULL THEN
                NEW.last_chance_price := NULL;
            END IF;
        END IF;
        v_pids := ARRAY[NEW.offer_product_id, NEW.last_chance_product_id];
        v_prices := ARRAY[NEW.offer_price, NEW.last_chance_price]::numeric[];
        IF TG_OP = 'INSERT' THEN
            v_changed := ARRAY[true, true];
        ELSE
            v_changed := ARRAY[
                (NEW.offer_product_id, NEW.offer_price) IS DISTINCT FROM (OLD.offer_product_id, OLD.offer_price),
                (NEW.last_chance_product_id, NEW.last_chance_price) IS DISTINCT FROM (OLD.last_chance_product_id, OLD.last_chance_price)];
        END IF;
    ELSE
        v_pids := ARRAY[NEW.bump_product_id];
        v_prices := ARRAY[NEW.fixed_price]::numeric[];
        IF TG_OP = 'INSERT' THEN
            v_changed := ARRAY[true];
        ELSE
            v_changed := ARRAY[(NEW.bump_product_id, NEW.fixed_price) IS DISTINCT FROM (OLD.bump_product_id, OLD.fixed_price)];
        END IF;
    END IF;

    FOR i IN 1 .. array_length(v_pids, 1) LOOP
        CONTINUE WHEN v_pids[i] IS NULL OR v_prices[i] IS NULL;
        -- A cost of 0 is "not on file", the same rule as order costs.
        SELECT NULLIF(p.cost, 0) INTO v_cost
          FROM public.products p
         WHERE p.id = v_pids[i] AND p.tenant_id = NEW.tenant_id;
        IF v_cost IS NOT NULL AND v_prices[i] < v_cost THEN
            v_below := true;
        END IF;
        IF NEW.is_active AND (v_changed[i] OR v_switched_on) THEN
            IF v_cost IS NULL THEN
                RAISE EXCEPTION 'offer_cost_missing' USING ERRCODE = 'P0001', HINT = v_pids[i]::text;
            END IF;
            IF v_prices[i] < v_cost AND NOT v_fresh_confirm THEN
                RAISE EXCEPTION 'offer_below_cost' USING ERRCODE = 'P0001', HINT = v_pids[i]::text;
            END IF;
        END IF;
    END LOOP;

    -- A confirmation only stands while some price is below cost.
    IF NOT v_below THEN
        NEW.loss_confirmed_at := NULL;
    END IF;
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.tg_offer_value_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_post_purchase_offers_value_guard ON public.post_purchase_offers;
CREATE TRIGGER trg_post_purchase_offers_value_guard
    BEFORE INSERT OR UPDATE ON public.post_purchase_offers
    FOR EACH ROW EXECUTE FUNCTION public.tg_offer_value_guard();

DROP TRIGGER IF EXISTS trg_product_order_bumps_value_guard ON public.product_order_bumps;
CREATE TRIGGER trg_product_order_bumps_value_guard
    BEFORE INSERT OR UPDATE ON public.product_order_bumps
    FOR EACH ROW EXECUTE FUNCTION public.tg_offer_value_guard();

-- 4. Per-shop switches -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.offer_settings (
    tenant_id              uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    offers_paused          boolean NOT NULL DEFAULT false,
    confirm_helper_enabled boolean NOT NULL DEFAULT false,
    updated_at             timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.offer_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "offer_settings_select" ON public.offer_settings;
DROP POLICY IF EXISTS "offer_settings_insert" ON public.offer_settings;
DROP POLICY IF EXISTS "offer_settings_update" ON public.offer_settings;
CREATE POLICY "offer_settings_select" ON public.offer_settings
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
CREATE POLICY "offer_settings_insert" ON public.offer_settings
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
CREATE POLICY "offer_settings_update" ON public.offer_settings
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));

REVOKE ALL ON public.offer_settings FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.offer_settings TO authenticated;
GRANT ALL ON public.offer_settings TO service_role;

-- 5. What happened to each offer --------------------------------------------
CREATE TABLE IF NOT EXISTS public.offer_events (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    order_id    uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    -- 'deal' = post_purchase_offers.id, 'bump' = product_order_bumps.id
    source      text NOT NULL CHECK (source IN ('deal', 'bump')),
    offer_id    uuid NOT NULL,
    product_id  uuid NOT NULL,
    placement   text NOT NULL CHECK (placement IN ('form', 'after_order', 'last_chance', 'confirm_helper')),
    event       text NOT NULL CHECK (event IN ('shown', 'taken', 'declined')),
    price       integer,
    -- NULL = the shopper; otherwise the staff member (confirm helper).
    actor_id    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    -- A reload or a double tap never counts twice.
    UNIQUE (order_id, offer_id, placement, event)
);

CREATE INDEX IF NOT EXISTS idx_offer_events_tenant_created
    ON public.offer_events (tenant_id, created_at DESC);

ALTER TABLE public.offer_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "offer_events_member_read" ON public.offer_events;
CREATE POLICY "offer_events_member_read" ON public.offer_events
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));

REVOKE ALL ON public.offer_events FROM anon, authenticated;
GRANT SELECT ON public.offer_events TO authenticated;
GRANT ALL ON public.offer_events TO service_role;

-- 6. Which plans have offers -------------------------------------------------
CREATE OR REPLACE FUNCTION public.tenant_offers_allowed(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.tenants t
         WHERE t.id = p_tenant_id
           AND t.plan::text IN ('growth', 'professional', 'enterprise', 'internal'));
$function$;

-- Internal: the helper RPCs call it as owner; the apps read tenants.plan.
REVOKE ALL ON FUNCTION public.tenant_offers_allowed(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_offers_allowed(uuid) TO service_role;

-- True when a line of `items` came from an offer (any source).
CREATE OR REPLACE FUNCTION public.order_items_have_offer(p_items jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $function$
    SELECT jsonb_typeof(p_items) = 'array' AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_items) e
         WHERE jsonb_typeof(e) = 'object' AND (e ? 'offer' OR e ? 'added_after_order'));
$function$;

-- 7. Confirm helper -------------------------------------------------------------
-- The offer the helper may add to this order, priced, or an exception.
-- Shared by the add and the note so both refuse the same orders.
CREATE OR REPLACE FUNCTION public.confirm_helper_offer(
    _order public.orders,
    _source text,
    _offer_id uuid
)
RETURNS TABLE (product_id uuid, price integer, offer_name text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_ordered uuid[];
    v_paid uuid[];
    v_pid uuid;
    v_price numeric;
    v_pct numeric;
    v_name text;
    v_base numeric;
    v_tier numeric;
    v_is_deal boolean := _source = 'deal';
BEGIN
    IF _source IS NULL OR _source NOT IN ('deal', 'bump') THEN
        RAISE EXCEPTION 'offer_not_available' USING ERRCODE = 'P0001';
    END IF;

    SELECT coalesce(array_agg(DISTINCT (e->>'product_id')::uuid) FILTER (WHERE e->>'product_id' ~ '^[0-9a-f-]{36}$'), '{}'),
           coalesce(array_agg(DISTINCT (e->>'product_id')::uuid)
                        FILTER (WHERE e->>'product_id' ~ '^[0-9a-f-]{36}$' AND jsonb_typeof(e->'price') = 'number' AND (e->>'price')::numeric > 0), '{}')
      INTO v_ordered, v_paid
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_order.items) = 'array' THEN _order.items ELSE '[]'::jsonb END) e;

    IF v_is_deal THEN
        SELECT d.offer_product_id, d.offer_price, d.name
          INTO v_pid, v_price, v_name
          FROM public.post_purchase_offers d
         WHERE d.id = _offer_id
           AND d.tenant_id = _order.tenant_id
           AND d.is_active
           AND cardinality(v_paid) > 0
           AND (
                (cardinality(d.trigger_product_ids) = 0 AND cardinality(d.trigger_category_ids) = 0)
             OR d.trigger_product_ids && v_paid
             OR EXISTS (SELECT 1 FROM public.products p
                         WHERE p.tenant_id = _order.tenant_id AND p.id = ANY (v_paid)
                           AND p.category_id = ANY (d.trigger_category_ids))
             OR EXISTS (SELECT 1 FROM public.product_categories pc
                         WHERE pc.tenant_id = _order.tenant_id AND pc.product_id = ANY (v_paid)
                           AND pc.category_id = ANY (d.trigger_category_ids)));
    ELSE
        SELECT b.bump_product_id, b.fixed_price, b.discount_percentage, NULL::text
          INTO v_pid, v_price, v_pct, v_name
          FROM public.product_order_bumps b
         WHERE b.id = _offer_id
           AND b.tenant_id = _order.tenant_id
           AND b.is_active
           AND b.product_id = ANY (v_paid);
    END IF;
    IF v_pid IS NULL OR v_pid = ANY (v_ordered) THEN
        RAISE EXCEPTION 'offer_not_available' USING ERRCODE = 'P0001';
    END IF;

    -- Sellable as one plain unit, the storefront's own bar: live, visible,
    -- not sold by size or colour, not switched out of stock.
    -- One unit at its own quantity tier, as the storefront prices it
    -- (resolveTierPrice: the matching tier with the highest minimum, never
    -- above the listed price).
    SELECT coalesce(p.website_price, p.price),
           (SELECT round(t.price) FROM public.product_tiered_pricing t
             WHERE t.product_id = p.id AND t.tenant_id = p.tenant_id
               AND t.min_quantity <= 1 AND (t.max_quantity IS NULL OR t.max_quantity >= 1)
               AND t.price >= 0
             ORDER BY t.min_quantity DESC
             LIMIT 1),
           coalesce(nullif(btrim(p.short_name), ''), p.name)
      INTO v_base, v_tier, offer_name
      FROM public.products p
     WHERE p.id = v_pid
       AND p.tenant_id = _order.tenant_id
       AND p.is_visible
       AND p.status = 'active'
       AND NOT p.is_archived
       AND p.is_supply IS NOT TRUE
       AND NOT coalesce(p.storefront_sold_out, false)
       AND (p.storefront_stock IS NULL OR p.storefront_stock > 0)
       AND NOT EXISTS (SELECT 1 FROM public.product_variants v
                        WHERE v.product_id = p.id AND v.is_enabled IS DISTINCT FROM false);
    IF NOT FOUND OR coalesce(v_base, 0) <= 0 THEN
        RAISE EXCEPTION 'offer_not_available' USING ERRCODE = 'P0001';
    END IF;
    IF v_tier IS NOT NULL THEN
        v_base := least(v_base, v_tier);
    END IF;

    IF NOT v_is_deal AND v_price IS NULL THEN
        v_price := round(v_base * (1 - least(100, greatest(0, coalesce(v_pct, 0))) / 100));
    END IF;
    v_price := round(v_price);
    -- A deal is only a deal below today's price; an add-on never costs more.
    IF v_price <= 0 OR (v_is_deal AND v_price >= v_base) OR v_price > v_base THEN
        RAISE EXCEPTION 'offer_not_available' USING ERRCODE = 'P0001';
    END IF;

    product_id := v_pid;
    price := v_price::integer;
    offer_name := coalesce(nullif(btrim(v_name), ''), offer_name);
    RETURN NEXT;
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_helper_offer(public.orders, text, uuid) FROM PUBLIC, anon, authenticated;

-- The order, locked, when the signed-in member may use the helper on it.
CREATE OR REPLACE FUNCTION public.confirm_helper_order(_order_id uuid)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    o public.orders;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'order_not_found' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO o FROM public.orders WHERE id = _order_id FOR UPDATE;
    -- Another shop's order and a missing one read the same.
    IF NOT FOUND OR o.deleted_at IS NOT NULL
       OR NOT public.has_tenant_permission(o.tenant_id, 'orders.edit') THEN
        RAISE EXCEPTION 'order_not_found' USING ERRCODE = 'P0002';
    END IF;
    IF NOT public.tenant_offers_allowed(o.tenant_id) THEN
        RAISE EXCEPTION 'offers_not_in_plan' USING ERRCODE = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.offer_settings s
                    WHERE s.tenant_id = o.tenant_id AND s.confirm_helper_enabled AND NOT s.offers_paused) THEN
        RAISE EXCEPTION 'confirm_helper_off' USING ERRCODE = 'P0001';
    END IF;
    -- Before confirmation only: nothing is reserved yet (inv_phase CLOSED).
    IF o.status NOT IN ('new', 'contacted', 'no_response') THEN
        RAISE EXCEPTION 'order_moved_on' USING ERRCODE = 'P0001';
    END IF;
    IF coalesce(o.needs_attention, false) THEN
        RAISE EXCEPTION 'order_risky' USING ERRCODE = 'P0001';
    END IF;
    IF public.order_items_have_offer(o.items) THEN
        RAISE EXCEPTION 'order_has_offer' USING ERRCODE = 'P0001';
    END IF;
    RETURN o;
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_helper_order(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.confirm_helper_add_line(
    _order_id uuid,
    _source text,
    _offer_id uuid,
    _version integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    o public.orders;
    v_offer record;
    v_line jsonb;
    v_look record;
    v_price numeric;
    v_version integer;
BEGIN
    o := public.confirm_helper_order(_order_id);
    IF o.version IS DISTINCT FROM _version THEN
        RAISE EXCEPTION 'order_changed' USING ERRCODE = 'P0001';
    END IF;
    SELECT * INTO v_offer FROM public.confirm_helper_offer(o, _source, _offer_id);

    SELECT p.image_url, p.tag_color INTO v_look FROM public.products p WHERE p.id = v_offer.product_id;
    v_line := jsonb_strip_nulls(jsonb_build_object(
        'product_id', v_offer.product_id,
        'name', (SELECT coalesce(nullif(btrim(p.short_name), ''), p.name) FROM public.products p WHERE p.id = v_offer.product_id),
        'price', v_offer.price,
        'quantity', 1,
        'image_url', v_look.image_url,
        'tag_color', v_look.tag_color,
        'added_after_order', 'confirm_helper',
        'offer', jsonb_build_object(
            'source', _source, 'id', _offer_id, 'placement', 'confirm_helper', 'name', v_offer.offer_name)))
        || jsonb_build_object('variant_id', NULL, 'variant_name', NULL);

    -- The delivery fee stays as staff see it; they change it by hand if the
    -- shop charges more for a bigger parcel.
    UPDATE public.orders
       SET items = coalesce(items, '[]'::jsonb) || jsonb_build_array(v_line),
           price = coalesce(price, 0) + v_offer.price
     WHERE id = o.id AND version = _version
    RETURNING orders.price, orders.version INTO v_price, v_version;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'order_changed' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.offer_events (tenant_id, order_id, source, offer_id, product_id, placement, event, price, actor_id)
    VALUES (o.tenant_id, o.id, _source, _offer_id, v_offer.product_id, 'confirm_helper', 'taken', v_offer.price, auth.uid())
    ON CONFLICT (order_id, offer_id, placement, event) DO NOTHING;

    RETURN jsonb_build_object('price', v_price, 'version', v_version, 'line', v_line);
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_helper_add_line(uuid, text, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_helper_add_line(uuid, text, uuid, integer) TO authenticated;

-- The helper showed this offer on the order, or the customer said no.
CREATE OR REPLACE FUNCTION public.confirm_helper_note(
    _order_id uuid,
    _source text,
    _offer_id uuid,
    _event text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    o public.orders;
    v_offer record;
BEGIN
    IF _event IS NULL OR _event NOT IN ('shown', 'declined') THEN
        RAISE EXCEPTION 'bad event' USING ERRCODE = '22023';
    END IF;
    o := public.confirm_helper_order(_order_id);
    SELECT * INTO v_offer FROM public.confirm_helper_offer(o, _source, _offer_id);
    INSERT INTO public.offer_events (tenant_id, order_id, source, offer_id, product_id, placement, event, price, actor_id)
    VALUES (o.tenant_id, o.id, _source, _offer_id, v_offer.product_id, 'confirm_helper', _event, v_offer.price, auth.uid())
    ON CONFLICT (order_id, offer_id, placement, event) DO NOTHING;
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_helper_note(uuid, text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_helper_note(uuid, text, uuid, text) TO authenticated;

-- 8. The Offers page's counts --------------------------------------------------
-- events: shown / taken / declined per offer and placement.
-- lines:  the offer lines on orders since _since, by what became of them.
--         Cost (the delivery-time snapshot, else today's cost) only for a
--         caller who may see product cost; null otherwise.
-- baseline: orders with no offer line that were delivered or came back, for
--         the refusal watch.
CREATE OR REPLACE FUNCTION public.offer_stats(_tenant_id uuid, _since timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_cost boolean;
    v_events jsonb;
    v_lines jsonb;
    v_baseline jsonb;
BEGIN
    IF _tenant_id IS NULL OR NOT (_tenant_id IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'not a member' USING ERRCODE = '42501';
    END IF;
    v_cost := public.can_see_product_cost(_tenant_id);

    SELECT coalesce(jsonb_agg(x), '[]'::jsonb) INTO v_events
      FROM (
        SELECT e.source, e.offer_id, e.placement,
               count(*) FILTER (WHERE e.event = 'shown')    AS shown,
               count(*) FILTER (WHERE e.event = 'taken')    AS taken,
               count(*) FILTER (WHERE e.event = 'declined') AS declined
          FROM public.offer_events e
         WHERE e.tenant_id = _tenant_id AND e.created_at >= _since
         GROUP BY e.source, e.offer_id, e.placement
      ) x;

    WITH ol AS (
        SELECT o.id AS order_id, o.status, it.item,
               CASE WHEN jsonb_typeof(it.item->'quantity') = 'number'
                    THEN greatest((it.item->>'quantity')::numeric, 0) ELSE 1 END AS qty,
               CASE WHEN jsonb_typeof(it.item->'price') = 'number'
                    THEN (it.item->>'price')::numeric ELSE 0 END AS unit_price,
               coalesce(o.item_unit_costs[it.ord::int],
                        (SELECT nullif(p.cost, 0) FROM public.products p
                          WHERE p.tenant_id = _tenant_id AND p.id::text = it.item->>'product_id')) AS unit_cost
          FROM public.orders o
          CROSS JOIN LATERAL jsonb_array_elements(o.items) WITH ORDINALITY AS it(item, ord)
         WHERE o.tenant_id = _tenant_id
           AND o.deleted_at IS NULL
           AND o.created_at >= _since
           AND jsonb_typeof(o.items) = 'array'
           AND o.items @> '[{"offer": {}}]'
           AND jsonb_typeof(it.item->'offer') = 'object'
    )
    SELECT coalesce(jsonb_agg(x), '[]'::jsonb) INTO v_lines
      FROM (
        SELECT ol.item->'offer'->>'source' AS source,
               ol.item->'offer'->>'id' AS offer_id,
               ol.item->'offer'->>'placement' AS placement,
               count(DISTINCT ol.order_id) AS orders,
               count(DISTINCT ol.order_id) FILTER (WHERE ol.status IN ('delivered', 'completed')) AS delivered_orders,
               count(DISTINCT ol.order_id) FILTER (WHERE ol.status IN ('rejected', 'return_pending')) AS returned_orders,
               coalesce(sum(ol.qty) FILTER (WHERE ol.status IN ('delivered', 'completed')), 0) AS delivered_qty,
               coalesce(sum(ol.qty) FILTER (WHERE ol.status IN ('rejected', 'return_pending')), 0) AS returned_qty,
               coalesce(sum(ol.qty * ol.unit_price) FILTER (WHERE ol.status IN ('delivered', 'completed')), 0) AS delivered_revenue,
               CASE WHEN v_cost THEN
                   coalesce(sum(ol.qty * ol.unit_cost) FILTER (WHERE ol.status IN ('delivered', 'completed')), 0)
               END AS delivered_cost,
               CASE WHEN v_cost THEN
                   bool_or(ol.unit_cost IS NULL) FILTER (WHERE ol.status IN ('delivered', 'completed'))
               END AS cost_missing
          FROM ol
         GROUP BY 1, 2, 3
      ) x;

    SELECT jsonb_build_object(
               'closed', count(*) FILTER (WHERE o.status IN ('delivered', 'completed', 'rejected', 'return_pending')),
               'returned', count(*) FILTER (WHERE o.status IN ('rejected', 'return_pending')))
      INTO v_baseline
      FROM public.orders o
     WHERE o.tenant_id = _tenant_id
       AND o.deleted_at IS NULL
       AND o.created_at >= _since
       AND NOT coalesce(o.items @> '[{"offer": {}}]', false);

    RETURN jsonb_build_object('events', v_events, 'lines', v_lines, 'baseline', v_baseline, 'can_see_cost', v_cost);
END;
$function$;

REVOKE ALL ON FUNCTION public.offer_stats(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_stats(uuid, timestamptz) TO authenticated;

-- 9. The live Envoy deal keeps its words, its story page and its last chance.
UPDATE public.post_purchase_offers
   SET name = 'انفوي بـ 19,000 بعد طلب فيوجن أو برسيفيرون',
       look = 'story',
       copy = jsonb_build_object(
           'badge_i18n', jsonb_build_object('ar', 'عرض نهاية السنة', 'en', 'Year-end offer'),
           'eyebrow_i18n', jsonb_build_object('ar', 'عرض خاص لأنك طلبت هسه، وبس بهالصفحة', 'en', 'Only because you just ordered, and only on this page'),
           'headline_i18n', jsonb_build_object('ar', 'حصّل هذا العطر بأقل من سعر الجملة!', 'en', 'Get this perfume for less than wholesale!'),
           'store_price_label_i18n', jsonb_build_object('ar', 'سعر المتجر بعرض نهاية السنة', 'en', 'Store price in the year-end offer'),
           'hook_title_i18n', jsonb_build_object('ar', '«شنو عطرك؟»', 'en', '“What are you wearing?”'),
           'accept_label_i18n', jsonb_build_object('ar', 'ضيف {name} لطلبي بـ {price}', 'en', 'Add {name} to my order for {price}'),
           'last_sub_i18n', jsonb_build_object('ar', 'بأقل من سعر الجملة، بعرض نهاية السنة', 'en', 'Less than wholesale, in the year-end offer')),
       last_chance_product_id = offer_product_id,
       last_chance_price = offer_price
 WHERE id = 'e8d88daf-0770-4d49-b29b-e550b1ddbfc6';

COMMIT;
