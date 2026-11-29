-- The setup wizard marks one look «موصى به» from industries.recommended_template_id.
-- Clothing shops now get the Boutique look (boutique, apps/platform
-- lib/store-templates/boutique.ts): full-screen stories, cards that show the
-- sizes left, a photo that changes with the colour, a whole outfit to shop
-- from one photo. Only the wizard reads this column; no store's look changes.
--
-- Apply after the release that ships the boutique template: before it, the
-- wizard would recommend an id its picker does not list.
UPDATE public.industries
SET recommended_template_id = 'boutique'
WHERE name = 'Fashion & Clothing'
  AND recommended_template_id IS DISTINCT FROM 'boutique';
