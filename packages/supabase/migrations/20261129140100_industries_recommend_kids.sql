-- The setup wizard marks one look «موصى به» from industries.recommended_template_id.
-- Kids and baby shops now get the Kids look (kids, apps/platform
-- lib/store-templates/kids.ts): "how old is the child?" first, one slider
-- that keeps only what fits that age, sizes suggested from the store's own
-- chart, and gift wrap as one switch. Only the wizard reads this column; no
-- store's look changes.
--
-- Apply after the release that ships the kids template: before it, the
-- wizard would recommend an id its picker does not list.
UPDATE public.industries
SET recommended_template_id = 'kids'
WHERE name = 'Kids & Baby'
  AND recommended_template_id IS DISTINCT FROM 'kids';
