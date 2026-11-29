-- The setup wizard lists industries from this table and marks one look
-- «موصى به» from recommended_template_id. Flower and gift shops get their
-- own row, recommending the Gifts look (gifts, apps/platform
-- lib/store-templates/gifts.ts): occasion tiles over a row of gifts, a card
-- the shopper writes and watches fill in, the receiver's details, and who
-- pays. Only the wizard reads this table; no store's look changes.
--
-- Apply AFTER the release that ships the gifts template: before it, the
-- wizard would recommend an id its picker does not list.
INSERT INTO public.industries (name, name_ar, icon, color, avg_order_value_iqd, is_active, sort_order, recommended_template_id)
SELECT 'Flowers & Gifts', 'ورد وهدايا', 'Gift', '#6F4AA8', 45000, true, 13, 'gifts'
WHERE NOT EXISTS (SELECT 1 FROM public.industries WHERE name = 'Flowers & Gifts');
