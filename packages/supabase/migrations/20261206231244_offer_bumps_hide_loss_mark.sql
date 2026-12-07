-- =====================================================================
-- Order-form add-ons: the store reads them, never the below-cost mark
-- =====================================================================
-- product_order_bumps.loss_confirmed_at is set only while an add-on sells
-- below the product's cost (tg_offer_value_guard clears it otherwise), so
-- it tells anyone who can read it that the shop is losing money on that
-- add-on. The store page reads add-ons with the public key, and the
-- public_storefront_read policy also let any signed-in member of another
-- shop read them.
--
--   1. anon reads every column except loss_confirmed_at (column grants; the
--      storefront selects named columns).
--   2. public_storefront_read is for anon only. Signed-in members read
--      their own shop's add-ons through tenant_isolation_select.
-- =====================================================================

BEGIN;

REVOKE SELECT ON public.product_order_bumps FROM anon;
GRANT SELECT (id, product_id, tenant_id, bump_product_id, discount_percentage, headline,
              description, display_order, is_active, created_at, fixed_price)
    ON public.product_order_bumps TO anon;

ALTER POLICY public_storefront_read ON public.product_order_bumps TO anon;

COMMIT;
