-- The setup wizard lists industries from this table and marks one look
-- «موصى به» from recommended_template_id. Salons, barbers and clinics get
-- their own row, recommending the Booking look (booking, apps/platform
-- lib/store-templates/booking.ts): the next free time on the photo,
-- services whose minutes add up, who, and a day and time that really fits,
-- paid at the shop. Only the wizard reads this table; no store's look
-- changes.
--
-- Apply AFTER the release that ships the booking template: before it, the
-- wizard would recommend an id its picker does not list.
INSERT INTO public.industries (name, name_ar, icon, color, avg_order_value_iqd, is_active, sort_order, recommended_template_id)
SELECT 'Salons & Clinics', 'صالونات وعيادات', 'Scissors', '#0F766E', 25000, true, 14, 'booking'
WHERE NOT EXISTS (SELECT 1 FROM public.industries WHERE name = 'Salons & Clinics');
