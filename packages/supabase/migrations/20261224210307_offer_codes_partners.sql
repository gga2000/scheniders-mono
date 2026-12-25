-- =====================================================================
-- Offer codes, partners (creators) and their commission, offer limits
-- =====================================================================
-- Additive. The older codes (store editor) and every live offer keep working.
--
--   offers            + access: 'auto' (everybody sees it) or 'key' (only a
--                       shopper who came with its code or link); + limits
--                       (first N orders, once per phone, show how many left);
--                       + reward 'order_amount' (an amount off the whole order).
--   offer_partners    a creator or partner, with one commission rule.
--   offer_codes       a code, which is also a link (/o/<code>). It may open an
--                       offer, belong to a partner, or both.
--   offer_code_visits one row per visitor who opened a link or used a code.
--   partner_payments  what the shop paid a partner; each is also an expense.
--   coupon_redemptions + which code and partner brought the order, with the
--                       partner's terms copied as they were on that day.
--
-- COMMISSION RULE (offer_code_orders):
--   base       = what the customer pays for the goods, after every discount
--                and any money given back, WITHOUT the delivery fee.
--   commission = a fixed amount per order, or a percent of the base; never
--                more than the base.
--   earned     = only when the order is delivered (delivered or completed and
--                not refunded). On its way = waiting. Refused, returned or
--                cancelled = nothing; an order returned later stops counting.
--   an order placed with the partner's own phone earns nothing.
--   merged orders count once, on the order that was kept. Test, practice,
--   deleted, return and replacement orders do not count.
--   owed       = earned - paid.
-- =====================================================================
BEGIN;

-- 1. Offers: who gets it, and how many times --------------------------------
ALTER TABLE public.offers
    ADD COLUMN IF NOT EXISTS access text NOT NULL DEFAULT 'auto' CHECK (access IN ('auto', 'key')),
    ADD COLUMN IF NOT EXISTS max_orders integer CHECK (max_orders IS NULL OR max_orders BETWEEN 1 AND 100000),
    ADD COLUMN IF NOT EXISTS once_per_phone boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS show_left boolean NOT NULL DEFAULT false;

ALTER TABLE public.offers DROP CONSTRAINT IF EXISTS offers_reward_kind_check;
ALTER TABLE public.offers ADD CONSTRAINT offers_reward_kind_check
    CHECK (reward_kind IN ('percent', 'amount', 'fixed_price', 'free_delivery', 'delivery_fee', 'order_amount'));
ALTER TABLE public.offers DROP CONSTRAINT IF EXISTS offers_reward_chk;
ALTER TABLE public.offers ADD CONSTRAINT offers_reward_chk CHECK (
    (reward_kind = 'percent' AND reward_value BETWEEN 1 AND 99)
    OR (reward_kind IN ('amount', 'fixed_price') AND reward_value > 0)
    -- Once per order, so only for an offer somebody opens with a code or link.
    OR (reward_kind = 'order_amount' AND reward_value > 0 AND access = 'key')
    OR (reward_kind = 'delivery_fee' AND reward_value >= 0)
    OR (reward_kind = 'free_delivery' AND reward_value IS NULL)
);

-- A key offer is a secret until its code is used: visitors cannot read it.
DROP POLICY IF EXISTS public_storefront_read ON public.offers;
CREATE POLICY public_storefront_read ON public.offers
    FOR SELECT TO anon
    USING (is_active AND access = 'auto'
           AND tenant_id IN (SELECT id FROM public.tenants WHERE status IN ('trial', 'active')));
GRANT SELECT (access, max_orders, once_per_phone, show_left) ON public.offers TO anon;

ALTER TABLE public.order_offers ADD COLUMN IF NOT EXISTS phone_normalized text;
CREATE INDEX IF NOT EXISTS idx_order_offers_offer_phone
    ON public.order_offers (tenant_id, offer_id, phone_normalized);

-- 2. Partners ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.offer_partners (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    -- Shown to the shopper on the store ("Sara's discount is on").
    name             text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
    platform         text CHECK (platform IS NULL OR platform IN ('instagram', 'tiktok', 'snapchat', 'youtube', 'facebook', 'telegram', 'other')),
    handle           text CHECK (handle IS NULL OR length(handle) <= 80),
    phone            text CHECK (phone IS NULL OR length(phone) <= 20),
    phone_key        text GENERATED ALWAYS AS (public.loyalty_phone_key(phone)) STORED,
    commission_kind  text NOT NULL CHECK (commission_kind IN ('fixed', 'percent')),
    commission_value integer NOT NULL,
    is_active        boolean NOT NULL DEFAULT true,
    created_by       uuid DEFAULT auth.uid(),
    created_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT offer_partners_commission_chk CHECK (
        (commission_kind = 'fixed' AND commission_value BETWEEN 0 AND 10000000)
        OR (commission_kind = 'percent' AND commission_value BETWEEN 0 AND 90)
    )
);
CREATE INDEX IF NOT EXISTS idx_offer_partners_tenant ON public.offer_partners (tenant_id, created_at);
ALTER TABLE public.offer_partners ENABLE ROW LEVEL SECURITY;
-- A commission is money: only those who see the shop's money read it, and
-- only those who may change money write it.
CREATE POLICY offer_partners_select ON public.offer_partners
    FOR SELECT TO authenticated USING (public.has_tenant_permission(tenant_id, 'system.financials.view'));
CREATE POLICY offer_partners_insert ON public.offer_partners
    FOR INSERT TO authenticated WITH CHECK (public.has_tenant_permission(tenant_id, 'system.financials.edit'));
CREATE POLICY offer_partners_update ON public.offer_partners
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'system.financials.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'system.financials.edit'));
CREATE POLICY offer_partners_delete ON public.offer_partners
    FOR DELETE TO authenticated USING (public.has_tenant_permission(tenant_id, 'system.financials.edit'));
REVOKE ALL ON public.offer_partners FROM anon, authenticated;
GRANT SELECT, DELETE ON public.offer_partners TO authenticated;
GRANT INSERT (id, tenant_id, name, platform, handle, phone, commission_kind, commission_value, is_active)
    ON public.offer_partners TO authenticated;
GRANT UPDATE (name, platform, handle, phone, commission_kind, commission_value, is_active)
    ON public.offer_partners TO authenticated;
GRANT ALL ON public.offer_partners TO service_role;
-- New codes and partners need the plan that opens the offers tool; what a shop
-- saved stays readable, keeps running in its store and can be switched off.
CREATE OR REPLACE TRIGGER plan_tool_row_guard
    BEFORE INSERT ON public.offer_partners
    FOR EACH ROW EXECUTE FUNCTION public.plan_tool_row_guard('offers');

-- 3. Codes and links --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.offer_codes (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id          uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    -- Written on a story or typed by hand: Latin letters, digits, - and _.
    code               text NOT NULL CHECK (code ~ '^[A-Za-z0-9_-]{2,40}$'),
    code_lower         text GENERATED ALWAYS AS (lower(code)) STORED,
    -- 'code': the shopper types it. 'link': made for an ad, opened not typed.
    kind               text NOT NULL DEFAULT 'code' CHECK (kind IN ('code', 'link')),
    label              text CHECK (label IS NULL OR length(label) <= 80),
    offer_id           uuid REFERENCES public.offers(id) ON DELETE SET NULL,
    partner_id         uuid REFERENCES public.offer_partners(id),
    -- Codes made together ("500 for the exhibition") share a batch.
    batch_id           uuid,
    landing_product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
    is_active          boolean NOT NULL DEFAULT true,
    ends_at            timestamptz,
    max_uses           integer CHECK (max_uses IS NULL OR max_uses BETWEEN 1 AND 100000),
    once_per_phone     boolean NOT NULL DEFAULT true,
    created_by         uuid DEFAULT auth.uid(),
    created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS offer_codes_tenant_code_key ON public.offer_codes (tenant_id, code_lower);
CREATE INDEX IF NOT EXISTS idx_offer_codes_tenant_created ON public.offer_codes (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offer_codes_offer ON public.offer_codes (offer_id) WHERE offer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_offer_codes_partner ON public.offer_codes (partner_id) WHERE partner_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_offer_codes_landing ON public.offer_codes (landing_product_id) WHERE landing_product_id IS NOT NULL;

CREATE OR REPLACE TRIGGER same_tenant_offer_codes_offer
    BEFORE INSERT OR UPDATE OF offer_id, tenant_id ON public.offer_codes
    FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('offer_id', 'offers', 'id', 'uuid');
CREATE OR REPLACE TRIGGER same_tenant_offer_codes_partner
    BEFORE INSERT OR UPDATE OF partner_id, tenant_id ON public.offer_codes
    FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('partner_id', 'offer_partners', 'id', 'uuid');
CREATE OR REPLACE TRIGGER same_tenant_offer_codes_product
    BEFORE INSERT OR UPDATE OF landing_product_id, tenant_id ON public.offer_codes
    FOR EACH ROW EXECUTE FUNCTION public.enforce_parent_same_tenant('landing_product_id', 'products', 'id', 'uuid');

ALTER TABLE public.offer_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY offer_codes_select ON public.offer_codes
    FOR SELECT TO authenticated USING (tenant_id IN (SELECT public.get_user_tenant_ids()));
-- A code that pays a partner costs money, so making or moving one needs the
-- money permission too.
CREATE POLICY offer_codes_insert ON public.offer_codes
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit')
                AND (partner_id IS NULL OR public.has_tenant_permission(tenant_id, 'system.financials.edit')));
CREATE POLICY offer_codes_update ON public.offer_codes
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'products.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'products.edit'));
CREATE POLICY offer_codes_delete ON public.offer_codes
    FOR DELETE TO authenticated USING (public.has_tenant_permission(tenant_id, 'products.edit'));
REVOKE ALL ON public.offer_codes FROM anon, authenticated;
GRANT SELECT, DELETE ON public.offer_codes TO authenticated;
GRANT INSERT (id, tenant_id, code, kind, label, offer_id, partner_id, batch_id, landing_product_id, is_active, ends_at, max_uses, once_per_phone)
    ON public.offer_codes TO authenticated;
-- The code itself and its partner never change once printed or posted.
GRANT UPDATE (label, offer_id, landing_product_id, is_active, ends_at, max_uses, once_per_phone)
    ON public.offer_codes TO authenticated;
GRANT ALL ON public.offer_codes TO service_role;
CREATE OR REPLACE TRIGGER plan_tool_row_guard
    BEFORE INSERT ON public.offer_codes
    FOR EACH ROW EXECUTE FUNCTION public.plan_tool_row_guard('offers');

CREATE TABLE IF NOT EXISTS public.offer_code_visits (
    code_id    uuid NOT NULL REFERENCES public.offer_codes(id) ON DELETE CASCADE,
    visitor    uuid NOT NULL,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (code_id, visitor)
);
CREATE INDEX IF NOT EXISTS idx_offer_code_visits_tenant ON public.offer_code_visits (tenant_id);
ALTER TABLE public.offer_code_visits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.offer_code_visits FROM anon, authenticated;
GRANT ALL ON public.offer_code_visits TO service_role;

-- 4. Which code and partner brought an order ----------------------------------
ALTER TABLE public.coupon_redemptions
    ADD COLUMN IF NOT EXISTS code_id uuid REFERENCES public.offer_codes(id),
    ADD COLUMN IF NOT EXISTS partner_id uuid REFERENCES public.offer_partners(id),
    ADD COLUMN IF NOT EXISTS commission_kind text CHECK (commission_kind IS NULL OR commission_kind IN ('fixed', 'percent')),
    ADD COLUMN IF NOT EXISTS commission_value integer,
    ADD COLUMN IF NOT EXISTS own_order boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_code_phone
    ON public.coupon_redemptions (code_id, phone_normalized) WHERE code_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_partner
    ON public.coupon_redemptions (partner_id) WHERE partner_id IS NOT NULL;

-- 5. Payments to a partner ----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partner_payments (
    id         uuid PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    partner_id uuid NOT NULL REFERENCES public.offer_partners(id),
    amount_iqd integer NOT NULL CHECK (amount_iqd > 0),
    paid_on    date NOT NULL,
    note       text CHECK (note IS NULL OR length(note) <= 200),
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    voided_at  timestamptz,
    voided_by  uuid
);
CREATE INDEX IF NOT EXISTS idx_partner_payments_partner ON public.partner_payments (partner_id, paid_on DESC);
CREATE INDEX IF NOT EXISTS idx_partner_payments_tenant ON public.partner_payments (tenant_id);
ALTER TABLE public.partner_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY partner_payments_select ON public.partner_payments
    FOR SELECT TO authenticated USING (public.has_tenant_permission(tenant_id, 'system.financials.view'));
REVOKE ALL ON public.partner_payments FROM anon, authenticated;
GRANT SELECT ON public.partner_payments TO authenticated;
GRANT ALL ON public.partner_payments TO service_role;

-- 6. Counting uses ------------------------------------------------------------
-- An order that ends cancelled or refused before delivery gives its place
-- back (coupon_order_counts, the same rule as the older codes). _cap stops
-- the count early: past the limit, more rows change nothing.
CREATE OR REPLACE FUNCTION public.offer_code_used(_tenant_id uuid, _code_id uuid, _phone text, _cap integer)
RETURNS integer LANGUAGE sql STABLE SET search_path = public, pg_temp AS $function$
    SELECT count(*)::integer FROM (
        SELECT 1 FROM public.coupon_redemptions r
         WHERE r.tenant_id = _tenant_id AND r.code_id = _code_id AND r.saved_iqd > 0
           AND (_phone IS NULL OR r.phone_normalized = _phone)
           AND public.coupon_order_counts(r.order_id, _tenant_id)
         LIMIT _cap) x
$function$;
CREATE OR REPLACE FUNCTION public.offer_used(_tenant_id uuid, _offer_id uuid, _phone text, _cap integer)
RETURNS integer LANGUAGE sql STABLE SET search_path = public, pg_temp AS $function$
    SELECT count(*)::integer FROM (
        SELECT 1 FROM public.order_offers oo
         WHERE oo.tenant_id = _tenant_id AND oo.offer_id = _offer_id
           AND (_phone IS NULL OR oo.phone_normalized = _phone)
           AND public.coupon_order_counts(oo.order_id, _tenant_id)
         LIMIT _cap) x
$function$;
REVOKE ALL ON FUNCTION public.offer_code_used(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.offer_used(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.offer_code_used(uuid, uuid, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.offer_used(uuid, uuid, text, integer) TO service_role;

-- 7. What the store asks (service role only) ------------------------------------
-- The code a shopper came with: its offer, its partner's name, what is left.
CREATE OR REPLACE FUNCTION public.store_offer_key(_tenant_id uuid, _code text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public, pg_temp AS $function$
    SELECT jsonb_build_object(
               'code_id', c.id,
               'code', c.code,
               'kind', c.kind,
               'partner_name', p.name,
               'landing_slug', lp.slug,
               'state', CASE
                   WHEN NOT c.is_active OR NOT coalesce(p.is_active, true) THEN 'off'
                   WHEN c.ends_at <= now() THEN 'ended'
                   WHEN c.offer_id IS NULL AND c.partner_id IS NULL AND c.kind = 'code' THEN 'off'
                   WHEN u.code_left = 0 OR u.offer_left = 0 THEN 'used_up'
                   ELSE 'live'
               END,
               'left', CASE WHEN f.show_left THEN least(u.code_left, u.offer_left) END,
               'offer', CASE WHEN f.id IS NOT NULL THEN to_jsonb(f) - 'name' - 'created_by' - 'loss_confirmed_at' END,
               'group_product_ids', g.product_ids)
      FROM public.offer_codes c
      LEFT JOIN public.offer_partners p ON p.id = c.partner_id
      LEFT JOIN public.offers f ON f.id = c.offer_id AND f.tenant_id = _tenant_id
      LEFT JOIN public.product_groups g ON g.id = f.group_id AND g.tenant_id = _tenant_id
      LEFT JOIN public.products lp ON lp.id = c.landing_product_id AND lp.tenant_id = _tenant_id
      CROSS JOIN LATERAL (
          SELECT CASE WHEN c.max_uses IS NOT NULL
                      THEN c.max_uses - public.offer_code_used(_tenant_id, c.id, NULL, c.max_uses) END AS code_left,
                 CASE WHEN f.max_orders IS NOT NULL
                      THEN f.max_orders - public.offer_used(_tenant_id, f.id, NULL, f.max_orders) END AS offer_left
      ) u
     WHERE c.tenant_id = _tenant_id AND c.code_lower = lower(btrim(_code))
$function$;
REVOKE ALL ON FUNCTION public.store_offer_key(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_offer_key(uuid, text) TO service_role;

-- Orders each limited offer of the shop still has room for.
CREATE OR REPLACE FUNCTION public.offers_left(_tenant_id uuid)
RETURNS TABLE (offer_id uuid, orders_left integer) LANGUAGE sql STABLE SET search_path = public, pg_temp AS $function$
    SELECT f.id, f.max_orders - public.offer_used(_tenant_id, f.id, NULL, f.max_orders)
      FROM public.offers f
     WHERE f.tenant_id = _tenant_id AND f.is_active AND f.max_orders IS NOT NULL
$function$;
REVOKE ALL ON FUNCTION public.offers_left(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.offers_left(uuid) TO service_role;

-- 8. The commission rule ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.partner_commission(_kind text, _value integer, _base numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $function$
    SELECT CASE
        WHEN _base <= 0 OR _value IS NULL THEN 0
        WHEN _kind = 'fixed' THEN least(_value, _base)
        WHEN _kind = 'percent' THEN round(_base * _value / 100.0)
        ELSE 0
    END
$function$;
REVOKE ALL ON FUNCTION public.partner_commission(text, integer, numeric) FROM PUBLIC, anon, authenticated;

-- Every order a code brought, once, with how it ended and what its partner
-- gets for it. `commission` is the figure for the order as it stands: it is
-- earned while outcome = 'delivered' and waiting while outcome = 'open'.
CREATE OR REPLACE FUNCTION public.offer_code_orders(_tenant_id uuid)
RETURNS TABLE (order_id uuid, order_no text, placed_at timestamptz, delivered_at timestamptz, code_id uuid, partner_id uuid,
               phone text, own_order boolean, outcome text, base numeric, saved numeric, commission numeric)
LANGUAGE plpgsql STABLE
SET search_path = public, pg_temp
SET plan_cache_mode = force_custom_plan
AS $function$
BEGIN
    RETURN QUERY
    WITH RECURSIVE red AS (
        SELECT r.order_id AS first_id, r.order_id AS at_id, 0 AS hops, r.id AS red_id
          FROM public.coupon_redemptions r
         WHERE r.tenant_id = _tenant_id AND r.code_id IS NOT NULL
        UNION ALL
        -- A merged order lives on in the one it was merged into.
        SELECT red.first_id, l.keep_order_id, red.hops + 1, red.red_id
          FROM red
          JOIN public.orders o ON o.id = red.at_id AND o.rejection_reason = 'duplicate_merged'
          JOIN LATERAL (
              SELECT ml.keep_order_id FROM public.order_merge_log ml
               WHERE ml.archive_order_id = o.id AND ml.tenant_id = _tenant_id AND ml.undone_at IS NULL
               ORDER BY ml.merged_at DESC LIMIT 1
          ) l ON true
         WHERE red.hops < 20
    ),
    kept AS (
        SELECT DISTINCT ON (red_id) red_id, at_id FROM red ORDER BY red_id, hops DESC
    ),
    one AS (
        -- One order, one partner: the kept order's own mark first, then the
        -- latest of the orders merged into it.
        SELECT DISTINCT ON (k.at_id) k.at_id, r.*
          FROM kept k JOIN public.coupon_redemptions r ON r.id = k.red_id
         ORDER BY k.at_id, (r.order_id = k.at_id) DESC, r.created_at DESC
    ),
    o AS (
        SELECT x.id, x.order_id AS no, x.created_at, x.delivered_at AS done_at,
               greatest(coalesce(x.price, 0) - coalesce(x.refunded_amount, 0), 0)::numeric AS goods,
               CASE
                   WHEN x.status IN ('delivered', 'completed') AND x.refund_status = 'refunded' THEN 'returned'
                   WHEN x.status IN ('delivered', 'completed') THEN 'delivered'
                   WHEN x.status IN ('rejected', 'return_pending', 'refund_delivered') THEN 'returned'
                   WHEN x.status IN ('cancelled', 'no_response') THEN 'cancelled'
                   ELSE 'open'
               END AS how,
               one.code_id AS c_id, one.partner_id AS p_id, one.phone_normalized AS ph, one.own_order AS own,
               coalesce(one.saved_iqd, 0)::numeric AS off, one.commission_kind AS ck, one.commission_value AS cv
          FROM one JOIN public.orders x ON x.id = one.at_id AND x.tenant_id = _tenant_id
         WHERE x.deleted_at IS NULL
           AND x.status <> 'pending_checkout'
           AND x.take_kind IS NULL
           AND x.rejection_reason IS DISTINCT FROM 'duplicate_merged'
           AND NOT coalesce(x.is_test, false)
           AND NOT coalesce(x.is_return, false)
           AND NOT coalesce(x.is_replacement, false)
           AND NOT coalesce(x.guide_practice, false)
           AND (x.abandoned_cart_order_id IS NULL OR x.abandoned_cart_order_id = x.id)
    )
    SELECT o.id, o.no::text, o.created_at, o.done_at, o.c_id, o.p_id, o.ph, o.own, o.how, o.goods, o.off,
           CASE WHEN o.p_id IS NULL OR o.own OR o.how NOT IN ('delivered', 'open') THEN 0
                ELSE public.partner_commission(o.ck, o.cv, o.goods) END
      FROM o;
END;
$function$;
REVOKE ALL ON FUNCTION public.offer_code_orders(uuid) FROM PUBLIC, anon, authenticated;

-- 9. What the merchant's pages read --------------------------------------------------
CREATE OR REPLACE FUNCTION public.offer_code_stats(_tenant_id uuid)
RETURNS TABLE (code_id uuid, visits integer, used integer, orders integer, delivered integer, open integer,
               returned integer, cancelled integer, sales numeric, saved numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $function$
BEGIN
    IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    PERFORM public.require_plan_feature(_tenant_id, 'offers');
    RETURN QUERY
    WITH v AS (
        SELECT x.code_id AS id, count(*)::integer AS n FROM public.offer_code_visits x WHERE x.tenant_id = _tenant_id GROUP BY 1
    ), u AS (
        SELECT r.code_id AS id, count(*)::integer AS n
          FROM public.coupon_redemptions r
         WHERE r.tenant_id = _tenant_id AND r.code_id IS NOT NULL AND r.saved_iqd > 0
           AND public.coupon_order_counts(r.order_id, _tenant_id)
         GROUP BY 1
    ), s AS (
        SELECT co.code_id AS id, count(*)::integer AS n,
               (count(*) FILTER (WHERE co.outcome = 'delivered'))::integer AS d,
               (count(*) FILTER (WHERE co.outcome = 'open'))::integer AS w,
               (count(*) FILTER (WHERE co.outcome = 'returned'))::integer AS b,
               (count(*) FILTER (WHERE co.outcome = 'cancelled'))::integer AS c,
               coalesce(sum(co.base) FILTER (WHERE co.outcome = 'delivered'), 0) AS sold,
               coalesce(sum(co.saved) FILTER (WHERE co.outcome = 'delivered'), 0) AS off
          FROM public.offer_code_orders(_tenant_id) co GROUP BY 1
    )
    SELECT c.id, coalesce(v.n, 0), coalesce(u.n, 0), coalesce(s.n, 0), coalesce(s.d, 0), coalesce(s.w, 0),
           coalesce(s.b, 0), coalesce(s.c, 0), coalesce(s.sold, 0), coalesce(s.off, 0)
      FROM public.offer_codes c
      LEFT JOIN v ON v.id = c.id LEFT JOIN u ON u.id = c.id LEFT JOIN s ON s.id = c.id
     WHERE c.tenant_id = _tenant_id AND (v.n > 0 OR u.n > 0 OR s.n > 0);
END;
$function$;
REVOKE ALL ON FUNCTION public.offer_code_stats(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_code_stats(uuid) TO authenticated;

-- Every limited offer's orders so far, for the builder.
CREATE OR REPLACE FUNCTION public.offer_limit_counts(_tenant_id uuid)
RETURNS TABLE (offer_id uuid, used integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $function$
BEGIN
    IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY SELECT f.id, public.offer_used(_tenant_id, f.id, NULL, f.max_orders)
                   FROM public.offers f WHERE f.tenant_id = _tenant_id AND f.max_orders IS NOT NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.offer_limit_counts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_limit_counts(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.partner_balances(_tenant_id uuid)
RETURNS TABLE (partner_id uuid, visits integer, delivered integer, open integer, returned integer, cancelled integer,
               sales numeric, earned numeric, waiting numeric, paid numeric, owed numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $function$
BEGIN
    IF _tenant_id IS NULL OR NOT public.has_tenant_permission(_tenant_id, 'system.financials.view') THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    WITH v AS (
        SELECT c.partner_id AS id, count(DISTINCT x.visitor)::integer AS n
          FROM public.offer_code_visits x JOIN public.offer_codes c ON c.id = x.code_id
         WHERE x.tenant_id = _tenant_id AND c.partner_id IS NOT NULL GROUP BY 1
    ), s AS (
        SELECT co.partner_id AS id,
               (count(*) FILTER (WHERE co.outcome = 'delivered'))::integer AS d,
               (count(*) FILTER (WHERE co.outcome = 'open'))::integer AS w,
               (count(*) FILTER (WHERE co.outcome = 'returned'))::integer AS b,
               (count(*) FILTER (WHERE co.outcome = 'cancelled'))::integer AS c,
               coalesce(sum(co.base) FILTER (WHERE co.outcome = 'delivered'), 0) AS sold,
               coalesce(sum(co.commission) FILTER (WHERE co.outcome = 'delivered'), 0) AS earned,
               coalesce(sum(co.commission) FILTER (WHERE co.outcome = 'open'), 0) AS waiting
          FROM public.offer_code_orders(_tenant_id) co WHERE co.partner_id IS NOT NULL GROUP BY 1
    ), m AS (
        SELECT pp.partner_id AS id, sum(pp.amount_iqd)::numeric AS paid
          FROM public.partner_payments pp WHERE pp.tenant_id = _tenant_id AND pp.voided_at IS NULL GROUP BY 1
    )
    SELECT p.id, coalesce(v.n, 0), coalesce(s.d, 0), coalesce(s.w, 0), coalesce(s.b, 0), coalesce(s.c, 0),
           coalesce(s.sold, 0), coalesce(s.earned, 0), coalesce(s.waiting, 0), coalesce(m.paid, 0),
           coalesce(s.earned, 0) - coalesce(m.paid, 0)
      FROM public.offer_partners p
      LEFT JOIN v ON v.id = p.id LEFT JOIN s ON s.id = p.id LEFT JOIN m ON m.id = p.id
     WHERE p.tenant_id = _tenant_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.partner_balances(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_balances(uuid) TO authenticated;

-- The orders behind one partner's figures, newest first.
CREATE OR REPLACE FUNCTION public.partner_statement_orders(_tenant_id uuid, _partner_id uuid)
RETURNS TABLE (order_id uuid, order_no text, placed_at timestamptz, delivered_at timestamptz, code_id uuid,
               outcome text, own_order boolean, base numeric, commission numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $function$
BEGIN
    IF _tenant_id IS NULL OR NOT public.has_tenant_permission(_tenant_id, 'system.financials.view') THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    SELECT co.order_id, co.order_no, co.placed_at, co.delivered_at, co.code_id, co.outcome, co.own_order, co.base, co.commission
      FROM public.offer_code_orders(_tenant_id) co
     WHERE co.partner_id = _partner_id
     ORDER BY co.placed_at DESC
     LIMIT 1000;
END;
$function$;
REVOKE ALL ON FUNCTION public.partner_statement_orders(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_statement_orders(uuid, uuid) TO authenticated;

-- 10. Paying a partner -------------------------------------------------------------------
-- The payment and its expense are written together, so profit always shows it.
-- _id comes from the page: pressing twice records one payment.
CREATE OR REPLACE FUNCTION public.record_partner_payment(_tenant_id uuid, _id uuid, _partner_id uuid, _amount_iqd integer, _paid_on date, _note text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $function$
DECLARE
    v_name text;
    v_today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
BEGIN
    IF _tenant_id IS NULL OR NOT public.has_tenant_permission(_tenant_id, 'system.financials.edit') THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    IF _id IS NULL OR _amount_iqd IS NULL OR _amount_iqd <= 0 OR _paid_on IS NULL OR _paid_on > v_today THEN
        RAISE EXCEPTION 'partner_payment_invalid' USING ERRCODE = '22023';
    END IF;
    SELECT p.name INTO v_name FROM public.offer_partners p WHERE p.id = _partner_id AND p.tenant_id = _tenant_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'partner_not_found' USING ERRCODE = 'P0002';
    END IF;
    INSERT INTO public.partner_payments (id, tenant_id, partner_id, amount_iqd, paid_on, note, created_by)
    VALUES (_id, _tenant_id, _partner_id, _amount_iqd, _paid_on, nullif(btrim(_note), ''), auth.uid())
    ON CONFLICT (id) DO NOTHING;
    IF NOT FOUND THEN
        IF EXISTS (SELECT 1 FROM public.partner_payments p
                    WHERE p.id = _id AND p.tenant_id = _tenant_id AND p.partner_id = _partner_id AND p.amount_iqd = _amount_iqd) THEN
            RETURN _id;
        END IF;
        RAISE EXCEPTION 'partner_payment_invalid' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.expenses (tenant_id, expense_date, category, description, amount, notes, source, external_key)
    VALUES (_tenant_id, _paid_on, 'marketing', v_name, _amount_iqd, nullif(btrim(_note), ''), 'offer_partner', 'offer_partner:' || _id);
    RETURN _id;
END;
$function$;
REVOKE ALL ON FUNCTION public.record_partner_payment(uuid, uuid, uuid, integer, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_partner_payment(uuid, uuid, uuid, integer, date, text) TO authenticated;

-- A payment typed by mistake: it stays in the list, crossed out, and stops
-- counting here and in the expenses.
CREATE OR REPLACE FUNCTION public.void_partner_payment(_tenant_id uuid, _id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $function$
BEGIN
    IF _tenant_id IS NULL OR NOT public.has_tenant_permission(_tenant_id, 'system.financials.edit') THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    UPDATE public.partner_payments SET voided_at = now(), voided_by = auth.uid()
     WHERE id = _id AND tenant_id = _tenant_id AND voided_at IS NULL;
    IF FOUND THEN
        DELETE FROM public.expenses WHERE tenant_id = _tenant_id AND external_key = 'offer_partner:' || _id;
    END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.void_partner_payment(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.void_partner_payment(uuid, uuid) TO authenticated;

-- 11. Misuse watch -----------------------------------------------------------------------
-- Running codes worth a look. 'refused': of 10 or more finished orders in 90
-- days, 3 in 10 or more did not arrive and that is at least twice the shop's
-- own share. 'phone': one phone, 3 or more orders in 30 days. 'own': the
-- partner ordered with their own code in 30 days.
CREATE OR REPLACE FUNCTION public.offer_code_flags(_tenant_id uuid)
RETURNS TABLE (code_id uuid, flag text, n integer, of_total integer, shop_percent integer, phone text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $function$
DECLARE
    v_shop numeric;
BEGIN
    IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    PERFORM public.require_plan_feature(_tenant_id, 'offers');
    IF NOT EXISTS (SELECT 1 FROM public.coupon_redemptions r WHERE r.tenant_id = _tenant_id AND r.code_id IS NOT NULL) THEN
        RETURN;
    END IF;
    SELECT count(*) FILTER (WHERE m.outcome IN ('returned', 'cancelled'))::numeric / nullif(count(*), 0) INTO v_shop
      FROM (SELECT CASE
                       WHEN x.status IN ('delivered', 'completed') AND x.refund_status = 'refunded' THEN 'returned'
                       WHEN x.status IN ('delivered', 'completed') THEN 'delivered'
                       WHEN x.status IN ('rejected', 'return_pending', 'refund_delivered') THEN 'returned'
                       WHEN x.status IN ('cancelled', 'no_response') THEN 'cancelled'
                       ELSE 'open' END AS outcome
              FROM public.orders x
             WHERE x.tenant_id = _tenant_id AND x.created_at > now() - interval '90 days'
               AND x.source = 'storefront' AND x.deleted_at IS NULL AND x.take_kind IS NULL
               AND x.rejection_reason IS DISTINCT FROM 'duplicate_merged'
               AND NOT coalesce(x.is_test, false) AND NOT coalesce(x.is_return, false)
               AND NOT coalesce(x.is_replacement, false) AND NOT coalesce(x.guide_practice, false)
               AND NOT EXISTS (SELECT 1 FROM public.coupon_redemptions r WHERE r.order_id = x.id AND r.code_id IS NOT NULL)) m
     WHERE m.outcome <> 'open';
    RETURN QUERY
    WITH co AS (
        SELECT c.* FROM public.offer_code_orders(_tenant_id) c
          JOIN public.offer_codes k ON k.id = c.code_id AND k.is_active
         WHERE c.placed_at > now() - interval '90 days'
    ), refused AS (
        SELECT co.code_id AS id, (count(*) FILTER (WHERE co.outcome IN ('returned', 'cancelled')))::integer AS bad, count(*)::integer AS finished
          FROM co WHERE co.outcome <> 'open' GROUP BY 1
    )
    SELECT r.id, 'refused'::text, r.bad, r.finished, round(coalesce(v_shop, 0) * 100)::integer, NULL::text
      FROM refused r
     WHERE r.finished >= 10 AND r.bad >= r.finished * 0.3 AND r.bad >= r.finished * 2 * coalesce(v_shop, 0)
    UNION ALL
    SELECT x.id, 'phone', x.cnt, NULL::integer, NULL::integer, x.ph
      FROM (SELECT co.code_id AS id, co.phone AS ph, count(*)::integer AS cnt FROM co
             WHERE co.placed_at > now() - interval '30 days' AND NOT co.own_order GROUP BY 1, 2) x
     WHERE x.cnt >= 3
    UNION ALL
    SELECT co.code_id, 'own', count(*)::integer, NULL::integer, NULL::integer, NULL::text
      FROM co WHERE co.own_order AND co.placed_at > now() - interval '30 days' GROUP BY 1;
END;
$function$;
REVOKE ALL ON FUNCTION public.offer_code_flags(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_code_flags(uuid) TO authenticated;

-- 12. The checkout: check the code and the offers' limits, write who brought it ---------------
-- From the newest body (20261224180417). New: _key and _offer_rows. A call
-- without them (the checkout deployed today) behaves exactly as before.
CREATE OR REPLACE FUNCTION public.create_storefront_order(_order_data jsonb, _tenant_id uuid, _paid_product_ids uuid[], _duplicate_window_minutes integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _idem text := NULLIF(_order_data->>'idempotency_key', '');
  _phone_key text := public.loyalty_phone_key(_order_data->>'phone');
  _existing jsonb;
  -- The applied coupon and its limits, from the server's published config
  -- (discountRedemption in packages/shared/src/discount.ts). Absent = no coupon.
  _coupon jsonb := NULLIF(_order_data->'coupon', 'null'::jsonb);
  _coupon_code text;
  _coupon_once boolean;
  _coupon_max integer;
  _coupon_used integer;
  -- The friend's code the checkout priced in ({code}), when it gave one.
  -- Absent = no referral.
  _referral jsonb := NULLIF(_order_data->'referral', 'null'::jsonb);
  _referral_ok boolean;
  -- The code or link that brought this order ({code_id, saved_iqd}): saved is
  -- what its own offer took off, 0 when it only marks who sent the shopper.
  _key jsonb := NULLIF(_order_data->'offer_key', 'null'::jsonb);
  _key_saved integer;
  _key_live boolean;
  _key_record boolean := false;
  _key_code record;
  -- The offers that lowered this order ([{offer_id, kind, saved_iqd}]).
  _offer_rows jsonb := NULLIF(_order_data->'offer_rows', 'null'::jsonb);
  _offer record;
  _referrer_phone text;
  -- The points the checkout's discount cost, taken with the order.
  _points jsonb := NULLIF(_order_data->'redeem_points', 'null'::jsonb);
  -- What create_order_atomic does not save itself: {scheduled_date, gift,
  -- is_test}, each optional.
  _on_create jsonb := NULLIF(_order_data->'on_create', 'null'::jsonb);
  _paid_lines jsonb;
  _result jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: storefront checkout only' USING ERRCODE = '42501';
  END IF;
  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'create_storefront_order: _tenant_id is required' USING ERRCODE = '22004';
  END IF;
  IF _duplicate_window_minutes IS NULL OR _duplicate_window_minutes <= 0 THEN
    RAISE EXCEPTION 'create_storefront_order: _duplicate_window_minutes must be positive' USING ERRCODE = '22023';
  END IF;

  -- These are this function's to check and record; create_order_atomic has
  -- no place for them.
  _order_data := _order_data - 'coupon' - 'referral' - 'offer_key' - 'offer_rows' - 'redeem_points' - 'on_create';
  IF _coupon IS NOT NULL THEN
    IF jsonb_typeof(_coupon) <> 'object'
       OR jsonb_typeof(_coupon->'code_lower') IS DISTINCT FROM 'string'
       OR jsonb_typeof(_coupon->'once_per_phone') IS DISTINCT FROM 'boolean'
       OR coalesce(jsonb_typeof(_coupon->'max_uses'), 'null') NOT IN ('null', 'number') THEN
      RAISE EXCEPTION 'create_storefront_order: coupon must be {code_lower, once_per_phone, max_uses}'
        USING ERRCODE = '22023';
    END IF;
    _coupon_code := _coupon->>'code_lower';
    IF _coupon_code = '' OR length(_coupon_code) > 64 OR _coupon_code <> btrim(_coupon_code) THEN
      RAISE EXCEPTION 'create_storefront_order: coupon code_lower must be a trimmed code' USING ERRCODE = '22023';
    END IF;
    _coupon_once := (_coupon->>'once_per_phone')::boolean;
    IF jsonb_typeof(_coupon->'max_uses') = 'number' THEN
      IF (_coupon->>'max_uses') !~ '^[0-9]{1,9}$' THEN
        RAISE EXCEPTION 'create_storefront_order: coupon max_uses must be a whole number up to 999999999' USING ERRCODE = '22023';
      END IF;
      _coupon_max := (_coupon->>'max_uses')::integer;
    END IF;
    -- Every use is recorded against the buyer's phone, so a coupon order needs
    -- one (the storefront only sends Iraqi mobiles).
    IF _phone_key IS NULL THEN
      RAISE EXCEPTION 'create_storefront_order: a coupon order needs an Iraqi mobile number' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF _referral IS NOT NULL THEN
    IF jsonb_typeof(_referral) <> 'object'
       OR jsonb_typeof(_referral->'code') IS DISTINCT FROM 'string'
       OR btrim(_referral->>'code') = '' THEN
      RAISE EXCEPTION 'create_storefront_order: referral must be {code}' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF _key IS NOT NULL THEN
    IF jsonb_typeof(_key) <> 'object'
       OR jsonb_typeof(_key->'code_id') IS DISTINCT FROM 'string'
       OR coalesce(_key->>'saved_iqd', '') !~ '^[0-9]{1,9}$' THEN
      RAISE EXCEPTION 'create_storefront_order: offer_key must be {code_id, saved_iqd}' USING ERRCODE = '22023';
    END IF;
    _key_saved := (_key->>'saved_iqd')::integer;
  END IF;
  IF _offer_rows IS NOT NULL AND jsonb_typeof(_offer_rows) <> 'array' THEN
    RAISE EXCEPTION 'create_storefront_order: offer_rows must be a list' USING ERRCODE = '22023';
  END IF;
  IF _points IS NOT NULL AND (jsonb_typeof(_points) <> 'number' OR (_points #>> '{}') !~ '^[1-9][0-9]{0,8}$') THEN
    RAISE EXCEPTION 'create_storefront_order: redeem_points must be a positive whole number' USING ERRCODE = '22023';
  END IF;
  IF _on_create IS NOT NULL AND jsonb_typeof(_on_create) <> 'object' THEN
    RAISE EXCEPTION 'create_storefront_order: on_create must be an object' USING ERRCODE = '22023';
  END IF;

  -- The same per-tenant lock create_order_atomic takes (re-entrant in this
  -- transaction), so the duplicate check, the coupon count, the referral's
  -- first-order check and the inserts stay one critical section without
  -- serialising other stores' checkouts.
  PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || _tenant_id::text, 0));

  -- A key this tenant has seen is create_order_atomic's to answer: a same-key
  -- resend must get ITS order back as a replay, never a "duplicate". Its
  -- coupon use was recorded when it was placed.
  IF _idem IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.orders WHERE tenant_id = _tenant_id AND idempotency_key = _idem
  ) THEN
    RETURN public.create_order_atomic(_order_data, _tenant_id);
  END IF;

  -- A repeat is the SAME order again: the same paid lines (product, variant,
  -- quantity and, for a box, its pieces) to the same governorate. A shopper
  -- who corrects the colour, the count or the governorate is placing the
  -- order they meant, and it goes through (the duplicate_order risk flag
  -- still tells staff). On the earlier order, a free gift (price 0) and an
  -- add-on taken after the order do not count: the shopper's form never sent
  -- them. With no paid lines there is nothing to compare.
  IF _phone_key IS NOT NULL AND coalesce(array_length(_paid_product_ids, 1), 0) > 0 THEN
    _paid_lines := public.storefront_order_lines_key(_order_data->'items');
    SELECT to_jsonb(o.*) INTO _existing
      FROM public.orders o
     WHERE o.tenant_id = _tenant_id
       AND public.loyalty_phone_key(o.phone) = _phone_key
       AND o.deleted_at IS NULL
       AND coalesce(o.is_test, false) = false
       AND o.status NOT IN ('pending_checkout', 'cancelled', 'rejected')
       AND o.created_at > now() - make_interval(mins => _duplicate_window_minutes)
       AND o.governorate_code IS NOT DISTINCT FROM (_order_data->>'governorate_code')
       AND _paid_lines <> '[]'::jsonb
       AND public.storefront_order_lines_key(o.items) = _paid_lines
     ORDER BY o.created_at DESC
     LIMIT 1;

    IF _existing IS NOT NULL THEN
      RETURN _existing || jsonb_build_object('idempotent_replay', true, 'duplicate_guard', true);
    END IF;
  END IF;

  -- An unpaid shop's storefront takes its lock allowance, then pauses. The
  -- shopper's phone is already kept by the abandoned-cart capture.
  IF NOT public.take_lock_order_slot(_tenant_id) THEN
    RAISE EXCEPTION 'This store is not taking new orders right now'
      USING ERRCODE = 'P0001', HINT = 'BILLING_PAUSED';
  END IF;

  -- Coupon limits. A refusal rolls back the whole call (the lock slot above
  -- included); the checkout shows the shopper why (COUPON_* hints). Nested
  -- under the coupon test so a checkout without a code never plans a query
  -- on the uses.
  IF _coupon IS NOT NULL THEN
    IF _coupon_once AND EXISTS (
      SELECT 1
        FROM public.coupon_redemptions_counted c
       WHERE c.tenant_id = _tenant_id
         AND c.code_lower = _coupon_code
         AND c.phone_normalized = _phone_key
    ) THEN
      RAISE EXCEPTION 'This phone has already used this coupon'
        USING ERRCODE = 'P0001', HINT = 'COUPON_USED_BY_PHONE';
    END IF;
    -- The total is counted only for a capped code, and only up to the cap:
    -- past it, more rows change nothing.
    IF _coupon_max IS NOT NULL THEN
      SELECT count(*) INTO _coupon_used
        FROM (SELECT 1
                FROM public.coupon_redemptions_counted c
               WHERE c.tenant_id = _tenant_id
                 AND c.code_lower = _coupon_code
               LIMIT _coupon_max) capped;
      IF _coupon_used >= _coupon_max THEN
        RAISE EXCEPTION 'This coupon has no uses left'
          USING ERRCODE = 'P0001', HINT = 'COUPON_USED_UP';
      END IF;
    END IF;
  END IF;

  -- The friend's discount, asked again under the lock: the same rule the
  -- checkout asked before it (the code is this store's, not the buyer's own,
  -- and this phone has no live order here yet), now seeing every order placed
  -- before this one took the lock. A refusal rolls back the whole call, as a
  -- coupon's does.
  IF _referral IS NOT NULL THEN
    SELECT rc.ok, rc.referrer_phone INTO _referral_ok, _referrer_phone
      FROM public.referral_check(_tenant_id, _referral->>'code', _order_data->>'phone') rc;
    IF _referral_ok IS NOT TRUE THEN
      RAISE EXCEPTION 'This referral code is for this phone''s first order only'
        USING ERRCODE = 'P0001', HINT = 'REFERRAL_NOT_ELIGIBLE';
    END IF;
  END IF;

  -- The code's own rules, read here from its row under the lock, never taken
  -- from the caller. They guard the saving: a code that took nothing off this
  -- order (its condition was not met, or it carries no offer) only marks who
  -- sent the shopper, uses nothing up and is never a reason to refuse.
  IF _key IS NOT NULL THEN
    SELECT c.id, c.code_lower, c.once_per_phone, c.max_uses, c.partner_id,
           p.commission_kind, p.commission_value, p.phone_key AS partner_phone,
           (c.is_active AND (c.ends_at IS NULL OR c.ends_at > now()) AND coalesce(p.is_active, true)) AS live
      INTO _key_code
      FROM public.offer_codes c
      LEFT JOIN public.offer_partners p ON p.id = c.partner_id
     WHERE c.id = (_key->>'code_id')::uuid AND c.tenant_id = _tenant_id;
    _key_live := FOUND AND _key_code.live;
    IF _key_saved > 0 THEN
      IF NOT _key_live OR _phone_key IS NULL THEN
        RAISE EXCEPTION 'This code is no longer running' USING ERRCODE = 'P0001', HINT = 'OFFER_KEY_ENDED';
      END IF;
      IF _key_code.once_per_phone
         AND public.offer_code_used(_tenant_id, _key_code.id, _phone_key, 1) > 0 THEN
        RAISE EXCEPTION 'This phone has already used this code'
          USING ERRCODE = 'P0001', HINT = 'COUPON_USED_BY_PHONE';
      END IF;
      IF _key_code.max_uses IS NOT NULL
         AND public.offer_code_used(_tenant_id, _key_code.id, NULL, _key_code.max_uses) >= _key_code.max_uses THEN
        RAISE EXCEPTION 'This code has no uses left' USING ERRCODE = 'P0001', HINT = 'COUPON_USED_UP';
      END IF;
    END IF;
    _key_record := _key_live AND _phone_key IS NOT NULL;
  END IF;

  -- The limits of the offers themselves (first N orders, once per phone).
  IF _offer_rows IS NOT NULL THEN
    FOR _offer IN
      SELECT f.id, f.max_orders, f.once_per_phone
        FROM public.offers f
       WHERE f.tenant_id = _tenant_id
         AND (f.max_orders IS NOT NULL OR f.once_per_phone)
         AND f.id IN (SELECT (r.item->>'offer_id')::uuid FROM jsonb_array_elements(_offer_rows) AS r(item))
       ORDER BY f.id
    LOOP
      IF _offer.once_per_phone AND _phone_key IS NOT NULL
         AND public.offer_used(_tenant_id, _offer.id, _phone_key, 1) > 0 THEN
        RAISE EXCEPTION 'This phone has already used this offer'
          USING ERRCODE = 'P0001', HINT = 'OFFER_USED_BY_PHONE', DETAIL = _offer.id::text;
      END IF;
      IF _offer.max_orders IS NOT NULL
         AND public.offer_used(_tenant_id, _offer.id, NULL, _offer.max_orders) >= _offer.max_orders THEN
        RAISE EXCEPTION 'This offer has no orders left'
          USING ERRCODE = 'P0001', HINT = 'OFFER_USED_UP', DETAIL = _offer.id::text;
      END IF;
    END LOOP;
  END IF;

  _result := public.create_order_atomic(_order_data, _tenant_id);

  IF _key_record AND NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    -- The partner's terms are copied onto the order: a rate changed later
    -- never changes what an order already placed earns.
    INSERT INTO public.coupon_redemptions
      (tenant_id, code_lower, phone_normalized, order_id, saved_iqd,
       code_id, partner_id, commission_kind, commission_value, own_order)
    VALUES
      (_tenant_id, _key_code.code_lower, _phone_key, (_result->>'id')::uuid, _key_saved,
       _key_code.id, _key_code.partner_id, _key_code.commission_kind, _key_code.commission_value,
       _key_code.partner_phone IS NOT NULL AND _key_code.partner_phone = _phone_key);
  END IF;

  IF _offer_rows IS NOT NULL AND NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    INSERT INTO public.order_offers (tenant_id, order_id, offer_id, kind, saved_iqd, phone_normalized)
    SELECT _tenant_id, (_result->>'id')::uuid, (r.item->>'offer_id')::uuid, r.item->>'kind',
           (r.item->>'saved_iqd')::integer, _phone_key
      FROM jsonb_array_elements(_offer_rows) AS r(item)
    ON CONFLICT (order_id, offer_id, kind) DO NOTHING;
  END IF;

  IF _coupon IS NOT NULL AND NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    INSERT INTO public.coupon_redemptions (tenant_id, code_lower, phone_normalized, order_id)
    VALUES (_tenant_id, _coupon_code, _phone_key, (_result->>'id')::uuid);
  END IF;

  IF NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    -- Raises insufficient_points when the balance no longer covers it, which
    -- rolls the order back too.
    IF _points IS NOT NULL THEN
      PERFORM public.adjust_customer_points(
        _tenant_id, _order_data->>'phone', -((_points #>> '{}')::integer), 'redeem', (_result->>'id')::uuid);
    END IF;

    -- Who referred this buyer (trg_referral_order_changed pays from it on
    -- delivery). Only a checkout that states the discount it gave has it
    -- recorded here; an older one writes the row itself.
    IF _referral ? 'discount_iqd' THEN
      INSERT INTO public.referrals (tenant_id, order_id, code, referrer_phone, referee_phone, discount_iqd)
      VALUES (_tenant_id, (_result->>'id')::uuid, _referral->>'code', _referrer_phone,
              _order_data->>'phone', round((_referral->>'discount_iqd')::numeric)::integer);
    END IF;

    IF _on_create IS NOT NULL THEN
      UPDATE public.orders o
         SET scheduled_date  = CASE WHEN _on_create ? 'scheduled_date' THEN (_on_create->>'scheduled_date')::date ELSE o.scheduled_date END,
             is_test         = CASE WHEN _on_create->>'is_test' = 'true' THEN true ELSE o.is_test END,
             is_gift         = CASE WHEN _on_create ? 'gift' THEN true ELSE o.is_gift END,
             gift_message    = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'gift_message' ELSE o.gift_message END,
             gift_anonymous  = CASE WHEN _on_create ? 'gift' THEN (_on_create->'gift'->>'gift_anonymous')::boolean ELSE o.gift_anonymous END,
             gift_surprise   = CASE WHEN _on_create ? 'gift' THEN (_on_create->'gift'->>'gift_surprise')::boolean ELSE o.gift_surprise END,
             recipient_name  = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'recipient_name' ELSE o.recipient_name END,
             recipient_phone = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'recipient_phone' ELSE o.recipient_phone END,
             payer           = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'payer' ELSE o.payer END
       WHERE o.id = (_result->>'id')::uuid
         AND o.tenant_id = _tenant_id;
    END IF;
  END IF;

  RETURN _result;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_storefront_order(jsonb, uuid, uuid[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_storefront_order(jsonb, uuid, uuid[], integer) TO service_role;

-- 13. Offer results: what is kept is after the partner's commission -----------------------
-- From the newest body (20261224174403); new: the partner part.
CREATE OR REPLACE FUNCTION public.offer_result_money(_tenant_id uuid, _from timestamptz, _to timestamptz, _order_ids uuid[] DEFAULT NULL)
RETURNS TABLE (order_id uuid, created_at timestamptz, from_store boolean, outcome text, total numeric, kept numeric, cost_missing boolean)
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
SET plan_cache_mode = force_custom_plan
AS $function$
BEGIN
    RETURN QUERY
    WITH o AS (
        SELECT x.id, x.created_at, x.items, x.item_unit_costs, x.source,
               coalesce(x.price, 0) + coalesce(x.delivery_fee, 0) AS total,
               coalesce(x.delivery_fee, 0) AS delivery_fee,
               x.refunded_amount,
               x.status IN ('delivered', 'completed') AS paid,
               CASE
                   WHEN x.status IN ('delivered', 'completed') AND x.refund_status = 'refunded' THEN 'returned'
                   WHEN x.status IN ('delivered', 'completed') THEN 'delivered'
                   WHEN x.status IN ('rejected', 'return_pending', 'refund_delivered') THEN 'returned'
                   WHEN x.status IN ('cancelled', 'no_response') THEN 'cancelled'
                   ELSE 'open'
               END AS outcome
          FROM public.orders x
         WHERE x.tenant_id = _tenant_id
           AND x.created_at >= _from AND x.created_at < _to
           AND (_order_ids IS NULL OR x.id = ANY (_order_ids))
           AND x.deleted_at IS NULL
           AND x.status <> 'pending_checkout'
           AND x.take_kind IS NULL
           AND x.rejection_reason IS DISTINCT FROM 'duplicate_merged'
           AND NOT coalesce(x.is_test, false)
           AND NOT coalesce(x.is_return, false)
           AND NOT coalesce(x.is_replacement, false)
           AND NOT coalesce(x.guide_practice, false)
           AND (x.abandoned_cart_order_id IS NULL OR x.abandoned_cart_order_id = x.id)
    ),
    goods AS (
        SELECT o.id,
               sum(l.qty * coalesce(nullif(o.item_unit_costs[l.ord::int], 0), nullif(v.cost, 0), nullif(p.cost, 0))) AS cost,
               bool_or(l.qty > 0 AND coalesce(nullif(o.item_unit_costs[l.ord::int], 0), nullif(v.cost, 0), nullif(p.cost, 0)) IS NULL) AS missing
          FROM o
          CROSS JOIN LATERAL (
              SELECT it.item, it.ord,
                     CASE WHEN jsonb_typeof(it.item->'quantity') = 'number'
                          THEN greatest((it.item->>'quantity')::numeric, 0) ELSE 1 END AS qty
                FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END)
                     WITH ORDINALITY AS it(item, ord)
          ) l
          LEFT JOIN public.products p ON p.tenant_id = _tenant_id AND p.id::text = l.item->>'product_id'
          LEFT JOIN public.product_variants v ON v.product_id = p.id AND v.id::text = l.item->>'variant_id'
         WHERE o.paid
         GROUP BY o.id
    ),
    parcel AS (
        SELECT ps.order_id AS id, sum(ps.shipment_charge) AS fee
          FROM public.prime_shipments ps
         WHERE ps.tenant_id = _tenant_id AND ps.cancelled_at IS NULL
           AND ps.order_id IN (SELECT o.id FROM o)
         GROUP BY ps.order_id
    ),
    filed AS (
        SELECT DISTINCT ON (i.order_id) i.order_id AS id, i.pdf_delivery_fee AS fee
          FROM public.delivery_import_items i
          JOIN public.delivery_imports di ON di.id = i.import_id
         WHERE di.tenant_id = _tenant_id AND di.status IN ('confirmed', 'completed')
           AND i.order_id IN (SELECT o.id FROM o)
           AND i.pdf_delivery_fee IS NOT NULL
         ORDER BY i.order_id, di.created_at DESC, i.id
    ),
    waived AS (
        SELECT oo.order_id AS id, sum(oo.saved_iqd) AS fee
          FROM public.order_offers oo
         WHERE oo.tenant_id = _tenant_id AND oo.kind = 'delivery'
           AND oo.order_id IN (SELECT o.id FROM o)
         GROUP BY oo.order_id
    ),
    charged AS (
        -- Charges are negative rows and give-backs positive ones; a delivery
        -- undone and redone adds "#n" to the reference.
        SELECT split_part(substr(wt.reference_id, 11), '#', 1) AS id, -sum(wt.amount_iqd) AS fee
          FROM public.wallet_transactions wt
         WHERE wt.tenant_id = _tenant_id
           AND wt.reference_id LIKE 'delivered:%'
           AND wt.created_at >= _from
         GROUP BY 1
    ),
    partner AS (
        -- What a creator or partner earned on a delivered order.
        SELECT co.order_id AS id, co.commission AS fee
          FROM public.offer_code_orders(_tenant_id) co
         WHERE co.partner_id IS NOT NULL AND co.outcome = 'delivered'
    )
    SELECT o.id, o.created_at, coalesce(o.source = 'storefront', false), o.outcome, o.total,
           CASE
               WHEN o.paid AND NOT coalesce(g.missing, false) THEN
                   round(o.total - o.refunded_amount - coalesce(g.cost, 0)
                         - coalesce(pa.fee, f.fee, o.delivery_fee + coalesce(w.fee, 0))
                         - coalesce(c.fee, 0) - coalesce(pc.fee, 0))
               WHEN NOT o.paid AND o.outcome = 'returned' THEN
                   -- Prime's fee on a parcel that came back is the customer's.
                   -round(CASE WHEN pa.id IS NULL THEN coalesce(f.fee, 0) ELSE 0 END + coalesce(c.fee, 0))
           END,
           o.paid AND coalesce(g.missing, false)
      FROM o
      LEFT JOIN goods g ON g.id = o.id
      LEFT JOIN parcel pa ON pa.id = o.id
      LEFT JOIN filed f ON f.id = o.id
      LEFT JOIN waived w ON w.id = o.id
      LEFT JOIN charged c ON c.id = o.id::text
      LEFT JOIN partner pc ON pc.id = o.id;
END;
$function$;

COMMIT;
