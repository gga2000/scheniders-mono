-- Merchant guide: the daily steps of the trial (one small step a day, with a
-- streak). The guide's quiet record gets one event per step, so a step's day
-- comes from the database's clock (created_at) and never from the browser.
-- The first step, opening the shop, is already there as 'basics_done'.

ALTER TABLE public.merchant_guide_events
    DROP CONSTRAINT IF EXISTS merchant_guide_events_known;

ALTER TABLE public.merchant_guide_events
    ADD CONSTRAINT merchant_guide_events_known CHECK (event IN (
        'story_seen', 'story_done', 'welcome_done',
        'shop_done', 'product_done', 'open_done',
        'basics_done', 'done_card_closed',
        'day_order_done', 'day_products_done', 'day_delivery_done',
        'day_share_done', 'day_ring_done', 'day_look_done'
    ));
