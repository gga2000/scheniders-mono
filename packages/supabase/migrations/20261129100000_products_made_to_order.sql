-- Showroom template (T5): how long a made-to-order piece takes.
--
-- products.made_to_order / lead_days_min / lead_days_max: the merchant's own
-- making time («تنصنع خلال 10 إلى 14 يوم»), shown on the showroom card, by
-- the price and as a step of the order timeline, only when made_to_order is
-- on and both days are set. The piece's size already lives in
-- products.dimensions_json (and a size option's own size in its
-- product_options.values_metadata), so no size columns are added.
--
-- made_to_order defaults to false and the days to NULL, so no product
-- changes. Row access stays with the products table's tenant RLS policies.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS made_to_order boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS lead_days_min smallint,
  ADD COLUMN IF NOT EXISTS lead_days_max smallint;

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_lead_days_chk;
ALTER TABLE public.products ADD CONSTRAINT products_lead_days_chk CHECK (
  (lead_days_min IS NULL OR (lead_days_min >= 1 AND lead_days_min <= 365))
  AND (lead_days_max IS NULL OR (lead_days_max >= 1 AND lead_days_max <= 365))
  AND (lead_days_min IS NULL OR lead_days_max IS NULL OR lead_days_min <= lead_days_max)
);

COMMENT ON COLUMN public.products.made_to_order IS 'Made after the order; with lead_days_min/max shown as the making time.';
COMMENT ON COLUMN public.products.lead_days_min IS 'Made-to-order: fewest days to make it.';
COMMENT ON COLUMN public.products.lead_days_max IS 'Made-to-order: most days to make it.';

-- The storefront reads products as anon with a column allowlist.
GRANT SELECT (made_to_order, lead_days_min, lead_days_max) ON public.products TO anon, authenticated;
