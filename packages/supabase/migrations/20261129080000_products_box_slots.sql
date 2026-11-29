-- Build-your-own boxes (Menu template, T6). A product with box_slots set is a
-- box of that many pieces sold at the product's own price; its pieces are the
-- products of box_category_id. The storefront box builder reads both, and the
-- checkout server checks every box line against them (exact piece count,
-- each piece a live product of that category, not sold out, not a box).
--
-- Both columns are nullable and default to NULL, so no existing product
-- changes. Row access stays with the products table's tenant RLS policies;
-- pieces are always looked up tenant-scoped, so a category id from another
-- store matches no piece.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS box_slots integer,
  ADD COLUMN IF NOT EXISTS box_category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL;

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_box_slots_range_chk;
ALTER TABLE public.products
  ADD CONSTRAINT products_box_slots_range_chk CHECK (box_slots IS NULL OR (box_slots >= 1 AND box_slots <= 60));

COMMENT ON COLUMN public.products.box_slots IS 'Build-your-own box: number of pieces. NULL = not a box.';
COMMENT ON COLUMN public.products.box_category_id IS 'Build-your-own box: the category whose products can go in it.';

-- The storefront reads products as anon with a column allowlist; the box
-- builder needs both columns, like storefront_sold_out before them.
GRANT SELECT (box_slots, box_category_id) ON public.products TO anon, authenticated;
