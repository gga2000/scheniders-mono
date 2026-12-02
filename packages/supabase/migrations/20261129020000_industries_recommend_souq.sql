-- The setup wizard marks one look «موصى به» from industries.recommended_template_id.
-- Shops with many products to search through now get the Souq look (souq,
-- apps/platform lib/store-templates/souq.ts): search first, one-tap filters,
-- add-to-cart from the list. Electronics, Automotive (parts and accessories),
-- Home & Furniture, Books & Stationery and Other are those trades. Only the
-- wizard reads this column; no store's look changes.
--
-- Apply after the release that ships the souq template: before it, the wizard
-- would recommend an id its picker does not list.
UPDATE public.industries
SET recommended_template_id = 'souq'
WHERE name IN ('Electronics', 'Automotive', 'Home & Furniture', 'Books & Stationery', 'Other')
  AND recommended_template_id IS DISTINCT FROM 'souq';
