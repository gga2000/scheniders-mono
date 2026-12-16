-- =====================================================================
-- Which offers priced each store order (order_offers)
-- =====================================================================
-- The checkout writes one row per offer that lowered an order: a plain
-- price offer on a product ('price'), a conditional price offer on the
-- basket ('basket'), or a delivery offer ('delivery'), with the whole IQD
-- it saved the shopper. The offer builder's results read these rows with
-- the order's status, so delivered and returned orders count apart.
--
-- Written by the storefront with the service role only; shop members read
-- their own shop's rows. The offer id is kept, not referenced: an offer the
-- merchant deletes keeps its history. One row per order, offer and kind, so
-- a repeated write changes nothing.
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.order_offers (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    order_id    uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    offer_id    uuid NOT NULL,
    kind        text NOT NULL CHECK (kind IN ('price', 'basket', 'delivery')),
    saved_iqd   integer NOT NULL CHECK (saved_iqd >= 0),
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (order_id, offer_id, kind)
);

CREATE INDEX IF NOT EXISTS idx_order_offers_tenant_offer
    ON public.order_offers (tenant_id, offer_id);

ALTER TABLE public.order_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "order_offers_member_read" ON public.order_offers;
CREATE POLICY "order_offers_member_read" ON public.order_offers
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));

REVOKE ALL ON public.order_offers FROM anon, authenticated;
GRANT SELECT ON public.order_offers TO authenticated;
GRANT ALL ON public.order_offers TO service_role;

COMMIT;
