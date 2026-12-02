-- The setup wizard marks one look «موصى به» from industries.recommended_template_id.
-- Home and furniture shops now get the Showroom look (showroom, apps/platform
-- lib/store-templates/showroom.ts): a room photo with tappable pieces, calm
-- one-per-row piece cards with their real size, a "will it fit?" preview
-- drawn next to a person, and the made-to-order time on the product page.
-- Only the wizard reads this column; no store's look changes.
--
-- Apply after the release that ships the showroom template: before it, the
-- wizard would recommend an id its picker does not list.
UPDATE public.industries
SET recommended_template_id = 'showroom'
WHERE name = 'Home & Furniture'
  AND recommended_template_id IS DISTINCT FROM 'showroom';
