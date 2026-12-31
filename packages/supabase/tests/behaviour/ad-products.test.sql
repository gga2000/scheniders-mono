-- Behaviour test for the ads that know their product. Every check raises on a
-- wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test: only the shop's admins name what an ad sells, on their own
-- ads and products, and naming a campaign clears what was under it; the most
-- an order may cost counts every order that ended, the refused and cancelled
-- too, never the last week's; an ad is «on» when it spent today, or yesterday
-- until this morning's numbers are in; a supplier's order that lands in time
-- keeps the product off the list, and so does a zero nobody counts; each admin
-- hears once in three days, and once more when the last piece goes; the line
-- leaves «يحتاجك» with the ad, or with more pieces.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.eq(p_got anyelement, p_want anyelement, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL %: got %, want %', p_label, p_got, p_want; END IF;
END $$;
CREATE FUNCTION pg_temp.fails(p_sql text, p_state text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> p_state THEN RAISE EXCEPTION 'FAIL %: failed with % (%), want %', p_label, SQLSTATE, SQLERRM, p_state; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: went through', p_label;
END $$;
CREATE FUNCTION pg_temp.link(p_rows text) RETURNS integer LANGUAGE sql AS $$
    SELECT public.link_ads('00000000-0000-0000-0000-0000000000a1', p_rows::jsonb)
$$;
CREATE FUNCTION pg_temp.links() RETURNS text LANGUAGE sql AS $$
    SELECT coalesce(string_agg(ap.meta_id || ':' || ap.level || ':' || coalesce(right(ap.product_id::text, 1), 'store'), ' ' ORDER BY ap.meta_id), '')
      FROM public.ad_products ap
$$;

\set A '00000000-0000-0000-0000-0000000000a1'
\set P '10000000-0000-0000-0000-000000000001'
\set Q '10000000-0000-0000-0000-000000000002'

SELECT set_config('test.uid', '90000000-0000-0000-0000-000000000001', false), set_config('test.member_of', :'A', false);
SET ROLE authenticated;

-- 1. What each ad sells -----------------------------------------------------------
SELECT pg_temp.eq(pg_temp.link('[{"id":"111","sells":"product","product_id":"10000000-0000-0000-0000-000000000001"},
                                 {"id":"110","sells":"product","product_id":"10000000-0000-0000-0000-000000000002"},
                                 {"id":"112","sells":"product","product_id":"10000000-0000-0000-0000-000000000001"},
                                 {"id":"200","sells":"store"}]'), 4, 'four links');
SELECT pg_temp.eq(pg_temp.links(), '110:adset:2 112:ad:1 200:campaign:store', 'naming an ad set clears its ads, one named later stands');
SELECT pg_temp.eq((SELECT set_by FROM public.ad_products WHERE meta_id = '112'), '90000000-0000-0000-0000-000000000001'::uuid, 'who named it');
SELECT pg_temp.eq(pg_temp.link('[{"id":"100","sells":"product","product_id":"10000000-0000-0000-0000-000000000001"}]'), 1, 'the campaign');
SELECT pg_temp.eq(pg_temp.links(), '100:campaign:1 200:campaign:store', 'naming a campaign clears all under it, not its neighbour');
SELECT pg_temp.eq(pg_temp.link('[{"id":"200","sells":"nothing"},{"id":"211","sells":"product","product_id":"10000000-0000-0000-0000-000000000002"}]'), 2, 'one off, one on');
SELECT pg_temp.eq(pg_temp.links(), '100:campaign:1 211:ad:2', 'a link taken away');

SELECT pg_temp.fails($$SELECT pg_temp.link('[{"id":"911","sells":"store"}]')$$, 'P0002', 'another shop''s ad');
SELECT pg_temp.fails($$SELECT pg_temp.link('[{"id":"111","sells":"product","product_id":"10000000-0000-0000-0000-000000000009"}]')$$, 'P0002', 'another shop''s product');
SELECT pg_temp.fails($$SELECT pg_temp.link('[{"id":"111","sells":"product","product_id":"10000000-0000-0000-0000-000000000004"}]')$$, 'P0002', 'packaging');
SELECT pg_temp.fails($$SELECT pg_temp.link('[{"id":"111","sells":"product"}]')$$, '22023', 'a product with no id');
SELECT pg_temp.fails($$SELECT pg_temp.link('[{"id":"111","sells":"store","product_id":"10000000-0000-0000-0000-000000000001"}]')$$, '22023', 'store and a product');
SELECT pg_temp.fails($$SELECT pg_temp.link('[{"id":"111"}]')$$, '22023', 'nothing said');
SELECT pg_temp.fails($$SELECT pg_temp.link('[]')$$, '22023', 'no links');
SELECT pg_temp.fails($$SELECT public.link_ads('00000000-0000-0000-0000-0000000000b2', '[{"id":"911","sells":"store"}]')$$, '42501', 'another shop');
SELECT pg_temp.fails($$INSERT INTO public.ad_products (tenant_id, meta_id, level) VALUES ('00000000-0000-0000-0000-0000000000a1', '111', 'ad')$$, '42501', 'written past link_ads');
SELECT pg_temp.eq(pg_temp.links(), '100:campaign:1 211:ad:2', 'nothing moved after the refusals');

-- The packer sees and changes nothing.
SELECT set_config('test.uid', '90000000-0000-0000-0000-000000000003', false);
SELECT pg_temp.eq(pg_temp.links(), '', 'the packer reads no links');
SELECT pg_temp.fails($$SELECT pg_temp.link('[{"id":"111","sells":"store"}]')$$, '42501', 'the packer names an ad');
SELECT pg_temp.fails($$SELECT public.product_ad_limits('00000000-0000-0000-0000-0000000000a1', '{}')$$, '42501', 'the packer asks for limits');
SELECT pg_temp.fails($$SELECT public.ads_low_stock('00000000-0000-0000-0000-0000000000a1')$$, '42501', 'the packer asks for running ads');
RESET ROLE;

-- 2. The most an order may cost -----------------------------------------------------
-- Oud, 40 days ago, from the store: 6 paid (30,000 - 10,000 = 20,000 each), 2 refused, 1 cancelled, 1 no answer.
INSERT INTO public.orders (tenant_id, created_at, status, source, items, price, delivery_fee)
SELECT :'A', now() - interval '40 days', s.status, 'storefront',
       '[{"product_id":"10000000-0000-0000-0000-000000000001","quantity":1}]', 30000, 5000
  FROM unnest(ARRAY['delivered','delivered','completed','delivered','delivered','delivered','rejected','return_pending','cancelled','no_response']) s(status);
-- Not counted for Oud: typed in by a teammate, still open, placed two days ago.
INSERT INTO public.orders (tenant_id, created_at, status, source, items, price, delivery_fee) VALUES
    (:'A', now() - interval '40 days', 'delivered', 'manual', '[{"product_id":"10000000-0000-0000-0000-000000000001","quantity":1}]', 90000, 5000),
    (:'A', now() - interval '40 days', 'in_transit', 'storefront', '[{"product_id":"10000000-0000-0000-0000-000000000001","quantity":1}]', 90000, 5000),
    (:'A', now() - interval '2 days', 'cancelled', 'storefront', '[{"product_id":"10000000-0000-0000-0000-000000000001","quantity":1}]', 90000, 5000),
-- Musk: few orders, so the typed one counts too. Amber: paid, but nobody knows its cost.
    (:'A', now() - interval '20 days', 'delivered', 'storefront', '[{"product_id":"10000000-0000-0000-0000-000000000002","quantity":2}]', 20000, 5000),
    (:'A', now() - interval '20 days', 'rejected', 'manual', '[{"product_id":"10000000-0000-0000-0000-000000000002","quantity":1}]', 10000, 5000),
    (:'A', now() - interval '20 days', 'delivered', 'storefront', '[{"product_id":"10000000-0000-0000-0000-000000000003","quantity":1}]', 15000, 5000);

SELECT set_config('test.uid', '90000000-0000-0000-0000-000000000001', false);
SET ROLE authenticated;
CREATE FUNCTION pg_temp.lim(p uuid) RETURNS text LANGUAGE sql AS $$
    SELECT concat_ws('/', l.ended, l.paid, l.refused, l.cancelled, l.uncosted, l.kept)
      FROM public.product_ad_limits('00000000-0000-0000-0000-0000000000a1', '{10000000-0000-0000-0000-000000000001,10000000-0000-0000-0000-000000000002,10000000-0000-0000-0000-000000000003,10000000-0000-0000-0000-000000000009}') l
     WHERE l.product_id IS NOT DISTINCT FROM p
$$;
SELECT pg_temp.eq(pg_temp.lim(:'P'), '10/6/2/2/0/120000', 'Oud: 12,000 an order, the refused and cancelled carried');
SELECT pg_temp.eq(pg_temp.lim(:'Q'), '2/1/1/0/0/12000', 'Musk: the typed order counts while there are few');
SELECT pg_temp.eq(pg_temp.lim('10000000-0000-0000-0000-000000000003'), '1/1/0/0/1/0', 'Amber: its cost is missing');
SELECT pg_temp.eq(pg_temp.lim(NULL), '12/8/2/2/1/132000', 'the whole store');
SELECT pg_temp.eq(pg_temp.lim('10000000-0000-0000-0000-000000000009'), NULL, 'no row for another shop''s product');
SELECT pg_temp.fails($$SELECT public.product_ad_limits('00000000-0000-0000-0000-0000000000b2', '{}')$$, '42501', 'another shop''s limits');
RESET ROLE;

-- 3. The ad is on, the stock is ending ----------------------------------------------
-- Oud: 60 ordered in 30 days on the shelf is 2 a day; 6 are free, so 3 days.
INSERT INTO public.orders (tenant_id, created_at, status, source, items, price)
VALUES (:'A', now() - interval '3 days', 'confirmed', 'storefront', '[{"product_id":"10000000-0000-0000-0000-000000000001","quantity":60}]', 0);
SET ROLE authenticated;
CREATE FUNCTION pg_temp.low() RETURNS text LANGUAGE sql AS $$
    SELECT coalesce(string_agg(concat_ws('/', l.name, l.pieces, l.days_left, array_to_string(l.ad_ids, '+'), l.coming), ' | ' ORDER BY l.days_left, l.name), '')
      FROM public.ads_low_stock('00000000-0000-0000-0000-0000000000a1') l
$$;
SELECT pg_temp.eq(pg_temp.low(), 'Oud/6/3/111+112/0', 'Oud runs out, the ad that stopped is not named, Musk has enough');
RESET ROLE;

INSERT INTO public.purchase_orders (id, tenant_id, po_number, status, expected_date)
VALUES ('30000000-0000-0000-0000-000000000001', :'A', 'PO-1', 'sent', (now() AT TIME ZONE 'Asia/Baghdad')::date + 2);
INSERT INTO public.purchase_order_items (po_id, product_id, quantity_ordered) VALUES ('30000000-0000-0000-0000-000000000001', :'P', 40);
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.low(), '', '40 land in two days: nothing to say');
RESET ROLE;
UPDATE public.purchase_orders SET expected_date = expected_date + 7;
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.low(), 'Oud/6/3/111+112/40', '40 land too late: said, with what is coming');
RESET ROLE;
UPDATE public.products SET made_to_order = true WHERE id = :'P';
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.low(), '', 'made to order: there is no shelf to empty');
RESET ROLE;
UPDATE public.products SET made_to_order = false, is_filler = true WHERE id = :'P';
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.low(), '', 'an example product is nobody''s stock');
RESET ROLE;
UPDATE public.products SET is_filler = false WHERE id = :'P';

-- Meta's numbers of today came in at eight: ad 111 spent yesterday only, so it stopped.
CREATE FUNCTION pg_temp.synced(p_at time) RETURNS void LANGUAGE sql AS $$
    UPDATE public.meta_ads_connections SET last_synced_at = ((now() AT TIME ZONE 'Asia/Baghdad')::date + p_at) AT TIME ZONE 'Asia/Baghdad'
$$;
SELECT pg_temp.synced('07:59');
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.low(), 'Oud/6/3/111+112/40', 'too early to say that an ad of yesterday stopped');
RESET ROLE;
SELECT pg_temp.synced('08:00');
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.low(), 'Oud/6/3/112/40', 'only the ad that spent today');
RESET ROLE;
UPDATE public.ad_insights_daily SET spend_iqd = 0 WHERE ad_id = '112';
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.low(), '', 'every ad of it stopped yesterday');
RESET ROLE;
UPDATE public.ad_insights_daily SET spend_iqd = 10000 WHERE ad_id = '112';
UPDATE public.meta_ads_connections SET last_synced_at = NULL;

-- Sizes: 30 ordered in 30 days is one a day; 3 of the size on sale are left, the 40 of the one switched off are nobody's.
INSERT INTO public.product_variants (id, product_id, tenant_id, stock_quantity, is_enabled) VALUES
    ('11000000-0000-0000-0000-000000000001', :'Q', :'A', 3, NULL),
    ('11000000-0000-0000-0000-000000000002', :'Q', :'A', 40, false);
INSERT INTO public.orders (id, tenant_id, created_at, status, source, items, price)
VALUES ('40000000-0000-0000-0000-000000000001', :'A', now() - interval '3 days', 'confirmed', 'storefront', '[{"product_id":"10000000-0000-0000-0000-000000000002","quantity":28}]', 0);
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.low(), 'Musk/3/3/211/0 | Oud/6/3/111+112/40', 'a size switched off is not stock');
RESET ROLE;
DELETE FROM public.product_variants WHERE product_id = :'Q';
DELETE FROM public.orders WHERE id = '40000000-0000-0000-0000-000000000001';

-- Marked sold out in the store, by hand or with a shown count of zero: said with pieces on the shelf and more on the way in time.
UPDATE public.purchase_orders SET expected_date = expected_date - 7;
UPDATE public.products SET storefront_sold_out = true WHERE id = :'P';
SET ROLE authenticated;
SELECT pg_temp.eq(pg_temp.low() || ' ' || (SELECT closed FROM public.ads_low_stock(:'A')), 'Oud/0/0/111+112/40 true', 'its ad pays for a page nobody can order from');
RESET ROLE;
UPDATE public.products SET storefront_sold_out = false, storefront_stock = 0 WHERE id = :'P';
SET ROLE authenticated;
SELECT pg_temp.eq((SELECT closed FROM public.ads_low_stock(:'A')), true, 'the store shows zero');
RESET ROLE;
UPDATE public.products SET storefront_stock = NULL WHERE id = :'P';
UPDATE public.purchase_orders SET expected_date = expected_date + 7;

-- 4. The line on the phone ------------------------------------------------------------
SELECT pg_temp.eq((SELECT schedule || ' ' || command FROM cron.job WHERE jobname = 'ads-low-stock'), '20 6-18 * * * SELECT public.alert_ads_low_stock()', 'the job');
SELECT pg_temp.eq(public.alert_ads_low_stock(), 0, 'no plan with ads, no line');
SELECT set_config('test.has_ads', :'A', false);
SELECT pg_temp.eq(public.alert_ads_low_stock(), 1, 'one line: the active owner, not the packer');
SELECT pg_temp.eq((SELECT concat_ws('/', type, audience, right(recipient_id::text, 1), entity_label, payload, priority, public.notification_kind(type, category)) FROM public.notifications),
                  'inventory.ad_low_stock/user/1/Oud/{"days": 3, "stock": 6, "closed": false}/high/attention', 'what it says');
SELECT pg_temp.eq(public.alert_ads_low_stock(), 0, 'not again an hour later');

-- «يحتاجك»: the ad's line stands beside the product's own, reading it does not take it away, more pieces or a stopped ad do.
INSERT INTO public.notifications (tenant_id, type, category, audience, entity_type, entity_id, created_at)
VALUES (:'A', 'inventory.low_stock', 'inventory', 'tenant', 'product', :'P', now() + interval '1 minute');
UPDATE public.products SET low_stock_threshold = 10 WHERE id = :'P';
INSERT INTO public.notification_feed_state VALUES ('90000000-0000-0000-0000-000000000001', now() + interval '1 hour');
CREATE FUNCTION pg_temp.needs() RETURNS text LANGUAGE sql AS $$
    SELECT coalesce(string_agg(concat_ws('/', a.type, a.payload ->> 'stock', a.payload ->> 'closed'), ' ' ORDER BY a.type), '') FROM public.notification_attention() a
$$;
SELECT pg_temp.eq(pg_temp.needs(), 'inventory.ad_low_stock/6/false inventory.low_stock/7', 'its own line, with the pieces no order holds');
UPDATE public.products SET stock_quantity = 5 WHERE id = :'P';
SELECT pg_temp.eq(pg_temp.needs(), 'inventory.ad_low_stock/4/false inventory.low_stock/5', 'the pieces left now');
UPDATE public.products SET stock_quantity = 60 WHERE id = :'P';
SELECT pg_temp.eq(pg_temp.needs(), '', 'more pieces came in');
UPDATE public.products SET stock_quantity = 7 WHERE id = :'P';
UPDATE public.ad_insights_daily SET spend_date = spend_date - 5;
SELECT pg_temp.eq(pg_temp.needs(), 'inventory.low_stock/7', 'the ad stopped');
UPDATE public.ad_insights_daily SET spend_date = spend_date + 5;
DELETE FROM public.notifications WHERE type = 'inventory.low_stock';

-- «يحتاجك» for wholesale: a shop's order from its own link, and a shop that says its account is wrong. Each goes once it is answered.
INSERT INTO public.wholesale_asks VALUES ('a5000000-0000-0000-0000-000000000001', :'A', 'waiting');
INSERT INTO public.wholesale_shops VALUES ('a5000000-0000-0000-0000-000000000002', :'A', now());
INSERT INTO public.notifications (tenant_id, type, category, audience, entity_type, entity_id, payload, created_at) VALUES
    (:'A', 'wholesale.asked', 'finance', 'tenant', 'wholesale_ask', 'a5000000-0000-0000-0000-000000000001', '{}', now()),
    (:'A', 'wholesale.differs', 'finance', 'tenant', 'wholesale_shop', 'a5000000-0000-0000-0000-000000000002', '{}', now());
SELECT pg_temp.eq(pg_temp.needs(), 'inventory.ad_low_stock/6/false wholesale.asked wholesale.differs', 'both stand there, read or not');
SELECT pg_temp.eq(public.notification_kind('wholesale.asked', 'finance') || ' ' || public.notification_kind('wholesale.differs', 'finance'), 'attention attention', 'they wait for a person');
UPDATE public.wholesale_asks SET status = 'accepted';
SELECT pg_temp.eq(pg_temp.needs(), 'inventory.ad_low_stock/6/false wholesale.differs', 'the order was answered');
UPDATE public.wholesale_shops SET differs_at = NULL;
SELECT pg_temp.eq(pg_temp.needs(), 'inventory.ad_low_stock/6/false', 'the account was agreed');
DELETE FROM public.notifications WHERE type LIKE 'wholesale.%';

UPDATE public.products SET stock_quantity = 1 WHERE id = :'P';
SELECT pg_temp.eq(public.alert_ads_low_stock(), 0, 'a zero with nothing behind it: this shop does not count');
INSERT INTO public.inventory_ledger (tenant_id, product_id, delta_stock, reason, created_at) VALUES (:'A', :'P', -6, 'manual:count', now() - interval '15 days');
SELECT pg_temp.eq(public.alert_ads_low_stock(), 0, 'zero for two weeks and still selling: the count is behind, not the shelf');
UPDATE public.inventory_ledger SET created_at = now() - interval '1 day';
SELECT pg_temp.eq(public.alert_ads_low_stock(), 1, 'the last piece went: once more');
SELECT pg_temp.eq(public.alert_ads_low_stock(), 0, 'and not again');
UPDATE public.notifications SET created_at = created_at - interval '4 days';
SELECT pg_temp.eq(public.alert_ads_low_stock(), 1, 'still running after three days');
UPDATE public.notifications SET created_at = created_at - interval '4 days';
UPDATE public.meta_ads_connections SET is_active = false;
SELECT pg_temp.eq(public.alert_ads_low_stock(), 0, 'ads not linked any more');
UPDATE public.meta_ads_connections SET is_active = true;
UPDATE public.ad_insights_daily SET spend_date = spend_date - 5;
SELECT pg_temp.eq(public.alert_ads_low_stock(), 0, 'the ads stopped');

SET ROLE authenticated;
SELECT pg_temp.fails('SELECT public.alert_ads_low_stock()', '42501', 'only the server rings');
SELECT pg_temp.fails($$SELECT public.ads_low_stock_rows('00000000-0000-0000-0000-0000000000a1')$$, '42501', 'the unguarded rows');
RESET ROLE;
SET ROLE anon;
SELECT pg_temp.fails($$SELECT public.link_ads('00000000-0000-0000-0000-0000000000a1', '[]')$$, '42501', 'a visitor');
RESET ROLE;
