-- Label marks per product (Ali, 16 Dec 2026, label board ideas w3 + r1):
-- each product can carry its own tape warnings and its own parcel rule, and a
-- parcel prints only the marks of what is inside it. A perfume parcel gets
-- fragile + keep cool + "do not open"; a t-shirt parcel gets none of them.
--
-- products.label_warnings: NULL = follow the shop's warnings (Settings >
--   Label); '{}' = no warnings for this product; else up to three keys.
-- products.label_rule: NULL = follow the shop's rule box; 'none' = no rule
--   for this product; else one rule kind.
--
-- Nothing changes for a shop until it sets a product: every product starts
-- NULL. Rows stay under the products table's tenant RLS; the storefront never
-- reads these, so anon gets no grant.

BEGIN;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS label_warnings text[],
  ADD COLUMN IF NOT EXISTS label_rule text;

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_label_warnings_chk;
ALTER TABLE public.products ADD CONSTRAINT products_label_warnings_chk CHECK (
  label_warnings IS NULL OR (
    cardinality(label_warnings) <= 3
    AND label_warnings <@ ARRAY['glass', 'cool', 'up', 'dry', 'liquid', 'stack', 'fast', 'battery', 'heavy', 'own']::text[]
  )
);

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_label_rule_chk;
ALTER TABLE public.products ADD CONSTRAINT products_label_rule_chk CHECK (
  label_rule IS NULL OR label_rule IN ('none', 'noopen', 'check', 'tryon', 'pay', 'own')
);

COMMENT ON COLUMN public.products.label_warnings IS
  'Shipping label tape warnings for this product. NULL = follow the shop (print_settings.label_warnings), empty = none.';
COMMENT ON COLUMN public.products.label_rule IS
  'Shipping label rule box for this product. NULL = follow the shop, none = no rule, else a rule kind.';

GRANT SELECT (label_warnings, label_rule) ON public.products TO authenticated;
GRANT INSERT (label_warnings, label_rule), UPDATE (label_warnings, label_rule) ON public.products TO authenticated;

COMMIT;
