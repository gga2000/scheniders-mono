-- New shops open on the original store's look (scheniders_original,
-- apps/platform/lib/store-templates/scheniders-original.ts): Scheniders'
-- own store with its starter photos, which the editor asks each merchant
-- to swap. The setup wizard marked the Soft look «موصى به» for the trades
-- that had no look of their own; those now point at the original. Trades
-- with their own look (boutique, menu, kids...) keep it. Only the wizard
-- reads this column; no store's look changes.
UPDATE public.industries
SET recommended_template_id = 'scheniders_original'
WHERE recommended_template_id = 'soft_light';
