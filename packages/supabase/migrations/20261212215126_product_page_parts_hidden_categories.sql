-- A part on every product can be taken off one category from a product's
-- page («شيله من …»). Kept as the categories it was taken off, so a category
-- made later still gets the part (a list of the other categories would not).
ALTER TABLE public.product_page_parts
  ADD COLUMN IF NOT EXISTS hidden_category_ids uuid[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.product_page_parts.hidden_category_ids IS
  'With category_ids null (every product): categories the part was taken off.';
