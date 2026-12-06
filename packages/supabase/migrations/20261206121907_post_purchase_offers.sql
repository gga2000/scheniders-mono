-- =====================================================================
-- post_purchase_offers: a fixed-price offer shown right after an order
-- =====================================================================
-- After a shopper orders one of `trigger_product_ids` (empty = any paid
-- product), the thank-you page offers `offer_product_id` at `offer_price`
-- IQD, appended to the same order with one tap, for `window_minutes` after
-- the order was placed. The storefront upsell route reads this table with the
-- service role and re-checks price, window, stock and the order's status on
-- every accept; shoppers never read it.
--
-- Unlike product_order_bumps (a percent discount shown on the product page
-- and in checkout too), this row exists only after checkout and carries a
-- whole-dinar price the merchant chose.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.post_purchase_offers (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id           uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    offer_product_id    uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    trigger_product_ids uuid[] NOT NULL DEFAULT '{}',
    offer_price         integer NOT NULL CHECK (offer_price > 0),
    window_minutes      integer NOT NULL DEFAULT 10 CHECK (window_minutes BETWEEN 1 AND 60),
    is_active           boolean NOT NULL DEFAULT true,
    display_order       integer NOT NULL DEFAULT 0,
    created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_post_purchase_offers_tenant_active
    ON public.post_purchase_offers (tenant_id, display_order)
    WHERE is_active;

-- The offered product must belong to the row's tenant (same guard as every
-- product child table; it also fills tenant_id when a writer leaves it out).
DROP TRIGGER IF EXISTS trg_post_purchase_offers_tenant_guard ON public.post_purchase_offers;
CREATE TRIGGER trg_post_purchase_offers_tenant_guard
    BEFORE INSERT OR UPDATE ON public.post_purchase_offers
    FOR EACH ROW EXECUTE FUNCTION public.tg_product_child_tenant_guard('offer_product_id');

ALTER TABLE public.post_purchase_offers ENABLE ROW LEVEL SECURITY;

-- Members of the shop manage its offers. No anon access: the storefront
-- reads offers only through the service-role upsell route.
DROP POLICY IF EXISTS "tenant_isolation_all" ON public.post_purchase_offers;
CREATE POLICY "tenant_isolation_all" ON public.post_purchase_offers
    FOR ALL TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()))
    WITH CHECK (tenant_id IN (SELECT public.get_user_tenant_ids()));

REVOKE ALL ON public.post_purchase_offers FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.post_purchase_offers TO authenticated;
GRANT ALL ON public.post_purchase_offers TO service_role;
