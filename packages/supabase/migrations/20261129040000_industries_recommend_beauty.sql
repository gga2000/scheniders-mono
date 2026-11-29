-- The setup wizard marks one look «موصى به» from industries.recommended_template_id.
-- Skincare, makeup, hair care and perfume shops now get the Beauty look
-- (beauty, apps/platform lib/store-templates/beauty.ts): each product on
-- its own soft colour, shop by need, routines as one bundle. Only the
-- wizard reads this column; no store's look changes.
--
-- Apply after the release that ships the beauty template: before it, the
-- wizard would recommend an id its picker does not list.
UPDATE public.industries
SET recommended_template_id = 'beauty'
WHERE name = 'Beauty & Cosmetics'
  AND recommended_template_id IS DISTINCT FROM 'beauty';
