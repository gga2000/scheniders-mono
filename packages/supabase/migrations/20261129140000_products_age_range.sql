-- Kids template (T9): the ages a product suits.
--
-- products.age_min_years / age_max_years: the merchant's own range in whole
-- years («2–8 سنين»). The age picker hides a product whose range does not
-- include the chosen age, the card shows the range as a badge, and the size
-- suggestion reads the chosen age. Both NULL = no range given, and the
-- product makes no age claim.
--
-- Gift wrap needs no column: it is a flag and a price on the order's own
-- items (orders.items jsonb), like a box's pieces, and the size charts and
-- wrap price live in the store's commerce settings.
--
-- Defaults are NULL, so no product changes. Row access stays with the
-- products table's tenant RLS policies.
--
-- Apply BEFORE deploy: the storefront and dashboard queries select the new
-- columns.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS age_min_years smallint,
  ADD COLUMN IF NOT EXISTS age_max_years smallint;

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_age_range_chk;
ALTER TABLE public.products ADD CONSTRAINT products_age_range_chk CHECK (
  (age_min_years IS NULL OR (age_min_years >= 0 AND age_min_years <= 18))
  AND (age_max_years IS NULL OR (age_max_years >= 0 AND age_max_years <= 18))
  AND (age_min_years IS NULL OR age_max_years IS NULL OR age_min_years <= age_max_years)
);

COMMENT ON COLUMN public.products.age_min_years IS 'Kids: youngest age in whole years the product suits.';
COMMENT ON COLUMN public.products.age_max_years IS 'Kids: oldest age in whole years the product suits.';

-- The storefront reads products as anon with a column allowlist.
GRANT SELECT (age_min_years, age_max_years) ON public.products TO anon, authenticated;
