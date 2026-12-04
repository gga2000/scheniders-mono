-- P0 fix (3 Dec 2026): saving a product in the editor got 403 for every shop.
--
-- public.products hands authenticated a column-level UPDATE grant (stock,
-- id, tenant_id and created_at stay out, see 20261030140000). The template
-- migrations added nine product columns with a SELECT grant but no UPDATE
-- grant:
--   20261129080000 box_slots, box_category_id
--   20261129100000 made_to_order, lead_days_min, lead_days_max
--   20261129120000 occasions, gift_addon
--   20261129140000 age_min_years, age_max_years
-- The product editor sends all nine on every save (boxColumns,
-- madeToOrderColumns, giftColumns, ageColumns in use-product-editor.ts). An
-- UPDATE that names a column outside the grant is refused whole (42501), so
-- since the template work reached main (2 Dec) no shop could save a product
-- from the editor.
--
-- Same rows as before: row access stays with the products RLS policies
-- (products.edit). Stock columns stay out; scent_notes stays out (the Till
-- writes it through till_set_scent_notes); status_before_archive stays out
-- (the archive trigger owns it).
GRANT UPDATE (box_slots, box_category_id, made_to_order, lead_days_min, lead_days_max,
              occasions, gift_addon, age_min_years, age_max_years)
  ON public.products TO authenticated;
