-- The setup wizard marks one look «موصى به» from industries.recommended_template_id.
-- Food shops now get the Menu look (menu, apps/platform
-- lib/store-templates/menu.ts): one scrolling menu with sticky category
-- tabs, delivery times the shopper picks, a box filled piece by piece.
-- Grocery keeps its current look (a shelf, not a menu). Only the wizard
-- reads this column; no store's look changes.
--
-- Apply after the release that ships the menu template: before it, the
-- wizard would recommend an id its picker does not list.
UPDATE public.industries
SET recommended_template_id = 'menu'
WHERE name = 'Food & Beverages'
  AND recommended_template_id IS DISTINCT FROM 'menu';
