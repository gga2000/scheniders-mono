-- Behaviour test for the notification center, rounds 1 and 2 (7 Dec 2026),
-- run against the migrations listed in notification-center.migrations.
--
-- Rules under test:
--   - every line has one kind; the bell's buttons filter by it;
--   - a cart the buyer finished within half an hour without a reminder, and
--     the Prime sync's "delivered" next to Prime's own line, are hidden, and
--     the cart trigger stops writing the first kind;
--   - order lines carry the order's customer, city, total, first item and
--     source; the drawer filters by person, words, phone digits and date;
--   - «داخل التطبيق» off for a category hides it from the feed and the bell;
--   - the per-kind counts, and the new orders' total only for money people;
--   - the bell counts what needs someone, new orders and team lines, never
--     status changes and never the reader's own actions;
--   - «يحتاجك» lists what is still not fixed (stock, Prime parcels, wallet,
--     waiting orders) and drops each line once it is fixed, read or hidden;
--   - nobody sees another shop's lines; the helpers are not callable;
--   - round 2: an order line says where the order is now, an edit line says
--     what changed (from the order's history, same statement), the same
--     for every member of the shop (orders are open to all members);
--   - a person's change of address, governorate, city, second phone, price,
--     delivery fee or discount writes an edit line; automation's does not.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

CREATE FUNCTION pg_temp.as_user(p_uid uuid, p_tenant uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('test.uid', coalesce(p_uid::text, ''), false),
         set_config('test.tenant', coalesce(p_tenant::text, ''), false);
$$;

-- Shop A: Ali (owner, money) and Noor (staff, no money). Shop B: Omar.
INSERT INTO public.user_profiles (id, display_name) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'Ali'),
  ('a1000000-0000-4000-8000-000000000002', 'noor'),
  ('a1000000-0000-4000-8000-000000000003', 'Omar');
INSERT INTO public.test_members (user_id, tenant_id, money) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', true),
  ('a1000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a', false),
  ('a1000000-0000-4000-8000-000000000003', 'bb000000-0000-4000-8000-00000000000b', true);

-- ── Kinds ──────────────────────────────────────────────────────────────────
SELECT pg_temp.check(public.notification_kind('inventory.out_of_stock', 'inventory') = 'attention', 'out of stock needs someone');
SELECT pg_temp.check(public.notification_kind('prime.cancelled', 'delivery') = 'attention', 'Prime cancelled needs someone');
SELECT pg_temp.check(public.notification_kind('prime.delivered', 'delivery') = 'delivery', 'Prime delivered is delivery news');
SELECT pg_temp.check(public.notification_kind('order.created', 'orders') = 'new_orders', 'new order');
SELECT pg_temp.check(public.notification_kind('customer.cart_recovered', 'customer') = 'new_orders', 'cart back is a new order');
SELECT pg_temp.check(public.notification_kind('order.status_changed', 'orders') = 'changes', 'status change');
SELECT pg_temp.check(public.notification_kind('order.updated', 'orders') = 'changes', 'order edit');
SELECT pg_temp.check(public.notification_kind('chat.mention', 'chat') = 'team', 'mention is team');
SELECT pg_temp.check(public.notification_kind('support.reply', 'support') = 'team', 'support reply is team');
SELECT pg_temp.check(public.notification_kind('team.member_joined', 'team') = 'team', 'teammate joined');
SELECT pg_temp.check(public.notification_kind('wallet.topup_approved', 'finance') = 'money', 'top-up is money');
SELECT pg_temp.check(public.notification_kind('finance.wallet_empty', 'finance') = 'attention', 'empty wallet needs someone');
SELECT pg_temp.check(public.notification_kind('customer.review_created', 'customer') = 'other', 'review is other');

-- ── Data ───────────────────────────────────────────────────────────────────
-- Orders in shop A: one from the store 3 h ago (still new), one by Noor by
-- hand 1 h ago, one delivered by Prime, one 30 h ago (too old to wait), and a
-- test order.
INSERT INTO public.orders (id, tenant_id, customer_name, phone, city, price, items, source, status, created_at) VALUES
  ('0d000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', 'زينب علي', '07701234567', 'بغداد', 45000.4,
   '[{"name":"Fusion","quantity":2,"image_url":"https://img.test/f.jpg"},{"name":"Envoy","quantity":1}]', 'storefront', 'new', now() - interval '3 hours'),
  ('0d000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a', 'حسن كريم', '07809998877', 'البصرة', 30000,
   '[{"name":"Envoy"}]', 'manual', 'confirmed', now() - interval '1 hour'),
  ('0d000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-00000000000a', 'مريم', '07500000001', 'الكوت', 20000,
   '[]', 'storefront', 'delivered', now() - interval '3 days'),
  ('0d000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-00000000000a', 'قديم', '07500000002', 'بغداد', 10000,
   '[]', 'storefront', 'new', now() - interval '30 hours'),
  ('0d000000-0000-4000-8000-000000000005', 'aa000000-0000-4000-8000-00000000000a', 'تجربة', '07500000003', 'بغداد', 10000,
   '[]', 'storefront', 'new', now() - interval '4 hours');
UPDATE public.orders SET is_test = true WHERE id = '0d000000-0000-4000-8000-000000000005';
INSERT INTO public.prime_shipments (order_id) VALUES ('0d000000-0000-4000-8000-000000000003');

-- Carts: one finished in 4 minutes, one back after the reminder, one after 2 h.
INSERT INTO public.abandoned_carts (id, tenant_id, subtotal_iqd, customer_name, created_at) VALUES
  ('ca000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', 25000, 'سريع', now() - interval '10 minutes'),
  ('ca000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a', 35000, 'بعد التذكير', now() - interval '20 minutes'),
  ('ca000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-00000000000a', 15000, '  ', now() - interval '3 hours');

-- The trigger writes only real comebacks.
UPDATE public.abandoned_carts SET recovered_at = created_at + interval '4 minutes', recovery_kind = 'organic'
 WHERE id = 'ca000000-0000-4000-8000-000000000001';
UPDATE public.abandoned_carts SET recovered_at = created_at + interval '6 minutes', recovery_kind = 'after_reminder'
 WHERE id = 'ca000000-0000-4000-8000-000000000002';
UPDATE public.abandoned_carts SET recovered_at = created_at + interval '2 hours', recovery_kind = 'organic'
 WHERE id = 'ca000000-0000-4000-8000-000000000003';
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notifications WHERE entity_id = 'ca000000-0000-4000-8000-000000000001'),
  'a checkout finished in minutes writes no cart line');
SELECT pg_temp.check((SELECT payload ->> 'customer' = 'بعد التذكير' AND (payload ->> 'after_reminder')::boolean
                             AND (payload ->> 'subtotal')::int = 35000
                      FROM public.notifications WHERE entity_id = 'ca000000-0000-4000-8000-000000000002'),
  'a cart back after the reminder is written with its customer');
SELECT pg_temp.check((SELECT payload -> 'customer' = 'null'::jsonb AND NOT (payload ->> 'after_reminder')::boolean
                             AND (payload ->> 'waited_minutes')::int = 120
                      FROM public.notifications WHERE entity_id = 'ca000000-0000-4000-8000-000000000003'),
  'a cart back after 2 h is written, a blank name is no name');
-- Put the real cart lines at the times the carts came back.
UPDATE public.notifications SET created_at = now() - interval '14 minutes' WHERE entity_id = 'ca000000-0000-4000-8000-000000000002';
UPDATE public.notifications SET created_at = now() - interval '70 minutes' WHERE entity_id = 'ca000000-0000-4000-8000-000000000003';
-- The old organic line, written before this change, stays in the table but is hidden.
INSERT INTO public.notifications (tenant_id, type, category, actor_name, entity_type, entity_id, created_at)
VALUES ('aa000000-0000-4000-8000-00000000000a', 'customer.cart_recovered', 'customer', 'Automation', 'cart',
        'ca000000-0000-4000-8000-000000000001', now() - interval '6 minutes');

INSERT INTO public.notifications (id, tenant_id, type, category, actor_name, entity_type, entity_id, entity_label, payload, priority, created_at) VALUES
  ('e0000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', 'order.created', 'orders', NULL, 'order',
   '0d000000-0000-4000-8000-000000000001', '4261207001', '{}', 'normal', now() - interval '3 hours'),
  ('e0000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a', 'order.created', 'orders', 'noor', 'order',
   '0d000000-0000-4000-8000-000000000002', '4261207002', '{}', 'normal', now() - interval '1 hour'),
  ('e0000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-00000000000a', 'order.status_changed', 'orders', 'Automation', 'order',
   '0d000000-0000-4000-8000-000000000003', '4261204003', '{"old_status":"in_transit","new_status":"delivered"}', 'normal', now() - interval '50 minutes'),
  ('e0000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-00000000000a', 'prime.delivered', 'delivery', 'Prime', 'order',
   '0d000000-0000-4000-8000-000000000003', '4261204003', '{}', 'normal', now() - interval '50 minutes'),
  ('e0000000-0000-4000-8000-000000000005', 'aa000000-0000-4000-8000-00000000000a', 'order.status_changed', 'orders', 'noor', 'order',
   '0d000000-0000-4000-8000-000000000002', '4261207002', '{"old_status":"new","new_status":"confirmed"}', 'normal', now() - interval '40 minutes'),
  ('e0000000-0000-4000-8000-000000000006', 'aa000000-0000-4000-8000-00000000000a', 'wallet.topup_approved', 'finance', 'Fermi', NULL,
   NULL, NULL, '{"amount":25000}', 'normal', now() - interval '30 minutes'),
  ('e0000000-0000-4000-8000-000000000007', 'aa000000-0000-4000-8000-00000000000a', 'order.created', 'orders', 'Ali', 'order',
   '0d000000-0000-4000-8000-000000000004', '4261206004', '{}', 'normal', now() - interval '30 hours'),
  ('e0000000-0000-4000-8000-000000000008', 'aa000000-0000-4000-8000-00000000000a', 'chat.mention', 'chat', 'noor', NULL,
   NULL, NULL, '{}', 'normal', now() - interval '20 minutes'),
  -- Shop B's own new order: nobody in shop A may see it.
  ('e0000000-0000-4000-8000-0000000000b1', 'bb000000-0000-4000-8000-00000000000b', 'order.created', 'orders', NULL, 'order',
   NULL, '9999', '{}', 'normal', now() - interval '5 minutes');

-- ── Feed ───────────────────────────────────────────────────────────────────
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');

SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_feed(100) WHERE entity_id = 'ca000000-0000-4000-8000-000000000001'),
  'the old checkout-in-minutes cart line is hidden');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.notification_feed(100) WHERE entity_id = 'ca000000-0000-4000-8000-000000000002'),
  'the cart back after the reminder shows');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_feed(100) WHERE id = 'e0000000-0000-4000-8000-000000000003'),
  'the Prime sync''s delivered line is hidden next to Prime''s own');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.notification_feed(100) WHERE id = 'e0000000-0000-4000-8000-000000000004'),
  'Prime''s own delivered line shows');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.notification_feed(100) WHERE id = 'e0000000-0000-4000-8000-000000000005'),
  'a person''s status change shows');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_feed(100) WHERE id = 'e0000000-0000-4000-8000-0000000000b1'),
  'another shop''s line never shows');

SELECT pg_temp.check((
  SELECT kind = 'new_orders' AND order_customer = 'زينب علي' AND order_city = 'بغداد' AND order_total = 45000
     AND order_item = 'Fusion' AND order_item_qty = 2 AND order_item_lines = 2
     AND order_item_image = 'https://img.test/f.jpg' AND order_source = 'storefront'
  FROM public.notification_feed(100) WHERE id = 'e0000000-0000-4000-8000-000000000001'),
  'a new order line carries customer, city, total, first item, lines, photo, source');
SELECT pg_temp.check((
  SELECT order_item = 'Envoy' AND order_item_qty = 1 AND order_item_lines = 1
  FROM public.notification_feed(100) WHERE id = 'e0000000-0000-4000-8000-000000000002'),
  'an item without a quantity counts as one');
SELECT pg_temp.check((
  SELECT order_customer IS NULL AND kind = 'team'
  FROM public.notification_feed(100) WHERE id = 'e0000000-0000-4000-8000-000000000008'),
  'a line about no order has no order details');

SELECT pg_temp.check((SELECT array_agg(id ORDER BY created_at DESC) FROM public.notification_feed(100, NULL, 'new_orders'))
  = ARRAY(SELECT n.id FROM public.notifications n
          WHERE n.tenant_id = 'aa000000-0000-4000-8000-00000000000a'
            AND (n.type = 'order.created' OR (n.type = 'customer.cart_recovered'
                 AND n.entity_id IN ('ca000000-0000-4000-8000-000000000002', 'ca000000-0000-4000-8000-000000000003')))
          ORDER BY n.created_at DESC),
  'the new orders button lists new orders and real cart comebacks only');
SELECT pg_temp.check((SELECT array_agg(id) FROM public.notification_feed(100, NULL, 'changes'))
  = ARRAY['e0000000-0000-4000-8000-000000000005'::uuid],
  'the changes button lists status changes, without the hidden Prime double');
SELECT pg_temp.check((SELECT count(*) FROM public.notification_feed(100, NULL, 'all', 'noor')) = 3,
  'the person filter keeps only that person''s lines');
SELECT pg_temp.check((SELECT array_agg(id) FROM public.notification_feed(100, NULL, 'all', NULL, 'زينب'))
  = ARRAY['e0000000-0000-4000-8000-000000000001'::uuid],
  'search finds the customer''s name');
SELECT pg_temp.check((SELECT array_agg(id ORDER BY created_at) FROM public.notification_feed(100, NULL, 'all', NULL, '0780 999'))
  = ARRAY['e0000000-0000-4000-8000-000000000002'::uuid, 'e0000000-0000-4000-8000-000000000005'::uuid],
  'search finds phone digits, spaces ignored');
SELECT pg_temp.check((SELECT array_agg(id) FROM public.notification_feed(100, NULL, 'all', NULL, '4261206004'))
  = ARRAY['e0000000-0000-4000-8000-000000000007'::uuid],
  'search finds the order number');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_feed(100, NULL, 'all', NULL, '077')),
  'three digits are too few to search phones');
SELECT pg_temp.check((SELECT count(*) FROM public.notification_feed(100, NULL, 'all', NULL, NULL, now() - interval '2 hours'))
  = (SELECT count(*) FROM public.notification_feed(100) WHERE created_at >= now() - interval '2 hours'),
  'the date filter keeps lines since then');
SELECT pg_temp.check((SELECT count(*) FROM public.notification_feed(2)) = 2, 'the limit holds');

-- Money lines: Noor has no money permission.
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.notification_feed(100, NULL, 'money')), 'Ali sees the top-up');
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_feed(100, NULL, 'money')), 'Noor does not see the top-up');

-- ── Counts per kind and person ─────────────────────────────────────────────
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check((SELECT total = 5 AND unread = 5 AND amount = 85000
                      FROM public.notification_facets() WHERE facet = 'kind' AND key = 'new_orders'),
  'new orders: 3 orders + 2 real carts, total of the unread orders');
SELECT pg_temp.check((SELECT total FROM public.notification_facets() WHERE facet = 'kind' AND key = 'changes') = 1,
  'changes counted without the hidden double');
SELECT pg_temp.check((SELECT total FROM public.notification_facets() WHERE facet = 'actor' AND key = 'noor') = 2,
  'per person: Noor''s order and status change');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_facets() WHERE facet = 'actor' AND key = 'Prime'),
  'the person list only counts order lines');
SELECT pg_temp.check((SELECT total FROM public.notification_facets(now() - interval '2 hours') WHERE facet = 'kind' AND key = 'new_orders') = 3,
  'counts since a date');
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check((SELECT amount IS NULL FROM public.notification_facets() WHERE facet = 'kind' AND key = 'new_orders'),
  'no sales total for someone without money permission');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_facets() WHERE facet = 'kind' AND key = 'money'),
  'no money count for someone without money permission');

-- ── The bell's number ──────────────────────────────────────────────────────
-- Ali: 3 new orders minus his own, 2 real carts, Noor's mention. Status
-- changes, delivery news and the hidden cart do not count.
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(public.notification_unread_count() = 5, 'Ali''s bell: 2 orders + 2 carts + 1 mention');
-- Noor: her own order and mention do not count; Ali's order does.
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(public.notification_unread_count() = 4, 'Noor''s bell: 2 orders (not hers) + 2 carts');
-- Reading a line takes it off.
INSERT INTO public.notification_user_state (notification_id, user_id, read_at)
VALUES ('e0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', now());
SELECT pg_temp.check(public.notification_unread_count() = 3, 'a read line leaves the bell');
SELECT pg_temp.check((SELECT unread FROM public.notification_facets() WHERE facet = 'kind' AND key = 'new_orders') = 4,
  'and leaves the unread count of its kind');
SELECT pg_temp.check((SELECT count(*) FROM public.notification_feed(100, NULL, 'new_orders', NULL, NULL, NULL, true)) = 4
                 AND NOT EXISTS (SELECT 1 FROM public.notification_feed(100, NULL, 'new_orders', NULL, NULL, NULL, true)
                                 WHERE id = 'e0000000-0000-4000-8000-000000000001'),
  'the unread switch works with a kind button');
SELECT pg_temp.check((SELECT count(*) FROM public.notification_feed(100, NULL, 'all', NULL, NULL, NULL, true))
                   = (SELECT count(*) FROM public.notification_feed(100, NULL, 'unread')),
  'the unread switch on «الكل» is the old unread button');

-- «داخل التطبيق» off for customers hides the carts for Ali only.
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');
INSERT INTO public.notification_prefs (user_id, tenant_id, category, in_app)
VALUES ('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', 'customer', false);
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_feed(100) WHERE type = 'customer.cart_recovered'),
  'in-app off hides the category from the feed');
SELECT pg_temp.check(public.notification_unread_count() = 3, 'and from the bell');
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.notification_feed(100) WHERE type = 'customer.cart_recovered'),
  'Noor still sees the carts');
DELETE FROM public.notification_prefs;

-- ── «يحتاجك» ───────────────────────────────────────────────────────────────
INSERT INTO public.products (id, tenant_id, stock_quantity, low_stock_threshold) VALUES
  ('9d000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', 0, 3),
  ('9d000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a', 2, 3);
INSERT INTO public.wallet (tenant_id, balance_iqd, threshold_iqd) VALUES ('aa000000-0000-4000-8000-00000000000a', 0, 5000);
INSERT INTO public.orders (id, tenant_id, customer_name, price, status, created_at) VALUES
  ('0d000000-0000-4000-8000-000000000006', 'aa000000-0000-4000-8000-00000000000a', 'تأجيل', 20000, 'in_transit', now() - interval '2 days');
INSERT INTO public.prime_shipments (order_id) VALUES ('0d000000-0000-4000-8000-000000000006');

INSERT INTO public.notifications (id, tenant_id, type, category, actor_name, entity_type, entity_id, entity_label, payload, priority, created_at) VALUES
  -- Two out-of-stock lines about the same product: one line in the strip.
  ('f0000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', 'inventory.out_of_stock', 'inventory', 'Automation', 'product',
   '9d000000-0000-4000-8000-000000000001', 'Fusion', '{"stock":0}', 'high', now() - interval '2 days'),
  ('f0000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a', 'inventory.out_of_stock', 'inventory', 'Automation', 'product',
   '9d000000-0000-4000-8000-000000000001', 'Fusion', '{"stock":0}', 'high', now() - interval '1 day'),
  ('f0000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-00000000000a', 'inventory.low_stock', 'inventory', 'Automation', 'product',
   '9d000000-0000-4000-8000-000000000002', 'Envoy', '{"stock":3}', 'normal', now() - interval '1 day'),
  ('f0000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-00000000000a', 'prime.cancelled', 'delivery', 'Prime', 'order',
   '0d000000-0000-4000-8000-000000000006', '4261205006', '{}', 'high', now() - interval '5 hours'),
  ('f0000000-0000-4000-8000-000000000005', 'aa000000-0000-4000-8000-00000000000a', 'finance.wallet_empty', 'finance', 'Automation', NULL,
   NULL, NULL, '{}', 'urgent', now() - interval '3 days'),
  ('f0000000-0000-4000-8000-000000000006', 'aa000000-0000-4000-8000-00000000000a', 'prime.ticket_reply', 'delivery', 'Prime', 'ticket',
   'f1000000-0000-4000-8000-000000000001', 'تذكرة', '{}', 'normal', now() - interval '2 hours'),
  ('f0000000-0000-4000-8000-000000000007', 'aa000000-0000-4000-8000-00000000000a', 'order.sla_breached', 'orders', 'Automation', 'order',
   '0d000000-0000-4000-8000-000000000001', '4261207001', '{}', 'high', now() - interval '1 hour'),
  ('f0000000-0000-4000-8000-000000000008', 'aa000000-0000-4000-8000-00000000000a', 'prime.ticket_reply', 'delivery', 'Prime', 'ticket',
   'f1000000-0000-4000-8000-000000000002', 'قديمة', '{}', 'normal', now() - interval '9 days');

SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check((SELECT array_agg(key ORDER BY key) FROM public.notification_attention()) = ARRAY[
    'f0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000004',
    'f0000000-0000-4000-8000-000000000005', 'f0000000-0000-4000-8000-000000000006', 'orders.waiting'],
  'the strip: newest Fusion line, Envoy low, Prime cancelled, empty wallet, ticket reply, waiting orders');
SELECT pg_temp.check((SELECT key FROM public.notification_attention() LIMIT 1) = 'f0000000-0000-4000-8000-000000000005',
  'urgent first');
SELECT pg_temp.check((SELECT (payload ->> 'count')::int = 1 FROM public.notification_attention() WHERE key = 'orders.waiting'),
  'one order waits: new and 2-24 h old, not the test order, not the 30 h one');
SELECT pg_temp.check((SELECT (payload ->> 'stock')::int = 2 FROM public.notification_attention() WHERE key = 'f0000000-0000-4000-8000-000000000003'),
  'the stock shown is the stock now');

-- Noor hides the Fusion line: the older Fusion line does not take its place.
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a');
INSERT INTO public.notification_user_state (notification_id, user_id, dismissed_at)
VALUES ('f0000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002', now());
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_attention()
                                 WHERE entity_id = '9d000000-0000-4000-8000-000000000001'),
  'a hidden line hides its thing, older lines about it included');
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.notification_attention()
                             WHERE entity_id = '9d000000-0000-4000-8000-000000000001'),
  'only for the person who hid it');

-- Fixing each thing takes its line off.
UPDATE public.products SET stock_quantity = 10 WHERE id = '9d000000-0000-4000-8000-000000000001';
UPDATE public.products SET stock_quantity = 4 WHERE id = '9d000000-0000-4000-8000-000000000002';
UPDATE public.prime_shipments SET problem_checked_at = now() WHERE order_id = '0d000000-0000-4000-8000-000000000006';
UPDATE public.wallet SET balance_iqd = 3000;
INSERT INTO public.notification_user_state (notification_id, user_id, read_at)
VALUES ('f0000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000001', now());
UPDATE public.orders SET status = 'confirmed' WHERE id = '0d000000-0000-4000-8000-000000000001';
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_attention()),
  'restocked, checked, topped up, read and confirmed: the strip is empty');

-- A low wallet still above zero stays for a low-wallet line, not an empty one.
INSERT INTO public.notifications (tenant_id, type, category, actor_name, payload, priority, created_at)
VALUES ('aa000000-0000-4000-8000-00000000000a', 'finance.wallet_low', 'finance', 'Automation', '{}', 'high', now() - interval '1 hour');
SELECT pg_temp.check((SELECT count(*) FROM public.notification_attention() WHERE type = 'finance.wallet_low') = 1,
  'the low-wallet line stays while the balance is under the threshold');
-- Noor never sees wallet lines.
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_attention() WHERE type LIKE 'finance.%'),
  'no wallet lines for someone without money permission');
-- Hiding a line takes it off for that person only.
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');
INSERT INTO public.notification_user_state (notification_id, user_id, dismissed_at)
SELECT id, 'a1000000-0000-4000-8000-000000000001', now() FROM public.notifications WHERE type = 'finance.wallet_low';
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_attention()), 'a hidden line leaves the strip');

-- Omar (shop B) with shop A open by mistake sees nothing of shop A.
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-00000000000a');
UPDATE public.products SET stock_quantity = 0 WHERE id = '9d000000-0000-4000-8000-000000000001';
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_attention()), 'no strip for a shop you are not in');
SELECT pg_temp.check((SELECT count(*) FROM public.notification_feed(100)) = 1, 'Omar sees only shop B''s line');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_facets() WHERE key = 'changes'), 'Omar counts nothing of shop A');

-- Signed out: nothing.
SELECT pg_temp.as_user(NULL, NULL);
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.notification_feed(100)), 'signed out: no feed');
SELECT pg_temp.check(public.notification_unread_count() = 0, 'signed out: bell 0');

-- ── Who may call what ──────────────────────────────────────────────────────
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.notification_is_noise(text, text, jsonb, uuid)', 'EXECUTE'),
  'the noise helper is not callable');
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.notification_hidden_categories(uuid, uuid[])', 'EXECUTE'),
  'the prefs helper is not callable');
SELECT pg_temp.check(has_function_privilege('authenticated', 'public.notification_attention()', 'EXECUTE')
                 AND NOT has_function_privilege('anon', 'public.notification_attention()', 'EXECUTE'),
  'the strip: signed in only');
SELECT pg_temp.check(has_function_privilege('authenticated', 'public.notification_facets(timestamptz)', 'EXECUTE')
                 AND NOT has_function_privilege('anon', 'public.notification_facets(timestamptz)', 'EXECUTE'),
  'the counts: signed in only');
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.log_cart_recovered_notification()', 'EXECUTE'),
  'the cart trigger is not callable');
SELECT pg_temp.check((SELECT array_agg(pronargs) FROM pg_proc WHERE proname = 'notification_feed') = ARRAY[7::smallint],
  'only the newest feed signature is left');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.notification_feed(integer, timestamptz, text, text, text, timestamptz, boolean)', 'EXECUTE')
                 AND has_function_privilege('authenticated', 'public.notification_feed(integer, timestamptz, text, text, text, timestamptz, boolean)', 'EXECUTE'),
  'the newest feed: signed in only');

-- ── Round 2: which order, and what changed ─────────────────────────────────
-- Sara is an employee in shop A: no money, and (like every member) she opens orders.
INSERT INTO public.user_profiles (id, display_name) VALUES ('a1000000-0000-4000-8000-000000000004', 'Sara');
INSERT INTO public.test_members (user_id, tenant_id, money)
VALUES ('a1000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-00000000000a', false);

INSERT INTO public.orders (id, tenant_id, order_id, customer_name, phone, city, address_details, price, items, source, status, created_at)
VALUES ('0d000000-0000-4000-8000-000000000101', 'aa000000-0000-4000-8000-00000000000a', '4261207999', 'سارة كريم', '07811112222',
        'الحلة', 'قرب المركز', 55750, '[{"name":"Fusion"},{"name":"Envoy"}]', 'storefront', 'confirmed', now() - interval '2 hours');
-- karrar's edit and its line share one moment, as one statement writes them;
-- a later edit (notes) is another moment and must not be matched.
INSERT INTO public.order_events (tenant_id, order_id, kind, actor_name, data, created_at) VALUES
  ('aa000000-0000-4000-8000-00000000000a', '0d000000-0000-4000-8000-000000000101', 'edit', 'karrar',
   '{"fields":[{"f":"items","old":"Fusion","new":"Fusion، Envoy"},{"f":"price","old":36750,"new":55750}]}', now() - interval '20 minutes'),
  ('aa000000-0000-4000-8000-00000000000a', '0d000000-0000-4000-8000-000000000101', 'courier_status',
   NULL, '{"status":"ONWAY"}', now() - interval '20 minutes'),
  ('aa000000-0000-4000-8000-00000000000a', '0d000000-0000-4000-8000-000000000101', 'edit', 'karrar',
   '{"fields":[{"f":"notes","old":"","new":"اتصل العصر"}]}', now() - interval '5 minutes');
INSERT INTO public.notifications (id, tenant_id, type, category, actor_name, entity_type, entity_id, entity_label, payload, created_at) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a', 'order.updated', 'orders', 'karrar',
   'order', '0d000000-0000-4000-8000-000000000101', '#4261207999', '{}', now() - interval '20 minutes'),
  ('f2000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-00000000000a', 'order.status_changed', 'orders', 'Automation',
   'order', '0d000000-0000-4000-8000-000000000101', '#4261207999', '{"old_status":"new","new_status":"contacted"}', now() - interval '40 minutes'),
  ('f2000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-00000000000a', 'order.updated', 'orders', 'karrar',
   'order', '0d000000-0000-4000-8000-000000000101', '#4261207999', '{}', now() - interval '50 minutes'),
  ('f2000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-00000000000a', 'prime.delivered', 'delivery', 'Prime',
   'order', '0d000000-0000-4000-8000-000000000101', '#4261207999', '{"customer":"سارة كريم","city":"الحلة","count":1}', now() - interval '1 minute');

SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check((SELECT order_edit ->> 'by' FROM public.notification_feed(100) WHERE id = 'f2000000-0000-4000-8000-000000000001') = 'karrar',
  'an edit line says who edited');
SELECT pg_temp.check((SELECT jsonb_array_length(order_edit -> 'fields') FROM public.notification_feed(100)
                      WHERE id = 'f2000000-0000-4000-8000-000000000001') = 2
                 AND (SELECT order_edit -> 'fields' -> 1 ->> 'new' FROM public.notification_feed(100)
                      WHERE id = 'f2000000-0000-4000-8000-000000000001') = '55750',
  'an edit line says what changed: its own edit, not a later one');
SELECT pg_temp.check((SELECT order_edit FROM public.notification_feed(100) WHERE id = 'f2000000-0000-4000-8000-000000000003') IS NULL,
  'an edit line with no history of that moment says nothing made up');
SELECT pg_temp.check((SELECT order_edit FROM public.notification_feed(100) WHERE id = 'f2000000-0000-4000-8000-000000000002') IS NULL,
  'only edit lines carry an edit');
SELECT pg_temp.check((SELECT order_status FROM public.notification_feed(100) WHERE id = 'f2000000-0000-4000-8000-000000000002') = 'confirmed',
  'a status line says where the order is now');
SELECT pg_temp.check((SELECT payload ->> 'customer' FROM public.notification_feed(100) WHERE id = 'f2000000-0000-4000-8000-000000000004') = 'سارة كريم',
  'a Prime line names the customer');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.notification_feed(100, NULL, 'all', NULL, 'سارة') WHERE id = 'f2000000-0000-4000-8000-000000000001'),
  'search finds an order by customer name');

-- Sara reads the same lines: orders are open to every member of the shop
-- (orders RLS is shop membership only; 'orders.view' is an inert key since
-- 20261111131639), so the bell names the order for her too.
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-00000000000a');
SELECT pg_temp.check((SELECT order_customer FROM public.notification_feed(100) WHERE id = 'f2000000-0000-4000-8000-000000000002') = 'سارة كريم'
                 AND (SELECT order_status FROM public.notification_feed(100) WHERE id = 'f2000000-0000-4000-8000-000000000002') = 'confirmed',
  'an employee without money still sees whose order it is and where it is now');
SELECT pg_temp.check((SELECT order_edit ->> 'by' FROM public.notification_feed(100) WHERE id = 'f2000000-0000-4000-8000-000000000001') = 'karrar',
  'an employee sees what an edit changed');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.notification_feed(100, NULL, 'all', NULL, '1111 2222') WHERE id = 'f2000000-0000-4000-8000-000000000001'),
  'an employee finds an order by phone');

-- The strip names a parcel's customer for every member.
INSERT INTO public.orders (id, tenant_id, customer_name, city, price, items, status, created_at)
VALUES ('0d000000-0000-4000-8000-000000000102', 'aa000000-0000-4000-8000-00000000000a', 'نصير', 'الكوت', 24000, '[]', 'in_transit', now() - interval '1 day');
INSERT INTO public.prime_shipments (tenant_id, order_id) VALUES ('aa000000-0000-4000-8000-00000000000a', '0d000000-0000-4000-8000-000000000102');
INSERT INTO public.notifications (id, tenant_id, type, category, actor_name, entity_type, entity_id, entity_label, payload, priority, created_at)
VALUES ('f2000000-0000-4000-8000-000000000005', 'aa000000-0000-4000-8000-00000000000a', 'prime.cancelled', 'delivery', 'Prime',
        'order', '0d000000-0000-4000-8000-000000000102', '#4261207888', '{"customer":"نصير","city":"الكوت"}', 'high', now() - interval '30 minutes');
SELECT pg_temp.check((SELECT payload ->> 'customer' FROM public.notification_attention() WHERE id = 'f2000000-0000-4000-8000-000000000005') = 'نصير',
  'the strip names the parcel''s customer for an employee');
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');

-- Which edits write a line.
CREATE FUNCTION pg_temp.edit_lines() RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.notifications
  WHERE type = 'order.updated' AND entity_id = '0d000000-0000-4000-8000-000000000101'
$$;
CREATE TEMP TABLE before_count AS SELECT pg_temp.edit_lines() AS c;
-- Automation re-prices: no line.
SELECT pg_temp.as_user(NULL, NULL);
UPDATE public.orders SET price = 56000, delivery_fee = 5000 WHERE id = '0d000000-0000-4000-8000-000000000101';
SELECT pg_temp.check(pg_temp.edit_lines() = (SELECT c FROM before_count), 'automation''s price change writes no line');
-- Automation changes the products: a line, as before.
UPDATE public.orders SET items = '[{"name":"Fusion"},{"name":"Envoy"},{"name":"Wave"}]' WHERE id = '0d000000-0000-4000-8000-000000000101';
SELECT pg_temp.check(pg_temp.edit_lines() = (SELECT c FROM before_count) + 1, 'a products change writes a line from anyone');
SELECT pg_temp.check((SELECT actor_name FROM public.notifications WHERE type = 'order.updated'
                      AND entity_id = '0d000000-0000-4000-8000-000000000101' ORDER BY created_at DESC, id LIMIT 1) = 'Automation',
  'automation''s line is signed Automation');
-- Ali changes the address, then the discount, by hand: a line each.
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-00000000000a');
UPDATE public.orders SET address_details = 'حي حطين - قرب المركز' WHERE id = '0d000000-0000-4000-8000-000000000101';
UPDATE public.orders SET discount_amount = 750 WHERE id = '0d000000-0000-4000-8000-000000000101';
UPDATE public.orders SET governorate_code = 'BAB', city = 'الحلة' WHERE id = '0d000000-0000-4000-8000-000000000101';
SELECT pg_temp.check(pg_temp.edit_lines() = (SELECT c FROM before_count) + 4, 'a person''s address, discount and governorate changes write lines');
SELECT pg_temp.check((SELECT count(*) FROM public.notifications WHERE type = 'order.updated'
                      AND entity_id = '0d000000-0000-4000-8000-000000000101' AND actor_name = 'Ali') = 3,
  'signed with the person''s name');
-- A status change by hand is a status line, not an edit line.
UPDATE public.orders SET status = 'in_transit' WHERE id = '0d000000-0000-4000-8000-000000000101';
SELECT pg_temp.check(pg_temp.edit_lines() = (SELECT c FROM before_count) + 4, 'a status change is not an edit line');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.notifications WHERE type = 'order.status_changed'
                             AND entity_id = '0d000000-0000-4000-8000-000000000101' AND payload ->> 'new_status' = 'in_transit'),
  'a status change writes its status line');

-- Reading stops at the page (24 Dec 2026): the newest lines of all of a
-- person's stores, in order, and the number stops at 100.
INSERT INTO public.user_profiles (id, display_name) VALUES ('a1000000-0000-4000-8000-000000000009', 'Sara');
INSERT INTO public.test_members (user_id, tenant_id, money) VALUES
  ('a1000000-0000-4000-8000-000000000009', 'cc000000-0000-4000-8000-00000000000c', true),
  ('a1000000-0000-4000-8000-000000000009', 'dd000000-0000-4000-8000-00000000000d', false);
INSERT INTO public.notifications (tenant_id, type, category, entity_label, created_at)
SELECT CASE WHEN g % 2 = 0 THEN 'cc000000-0000-4000-8000-00000000000c' ELSE 'dd000000-0000-4000-8000-00000000000d' END::uuid,
       CASE WHEN g % 10 < 2 THEN 'wallet.topup_approved' ELSE 'order.created' END,
       CASE WHEN g % 10 < 2 THEN 'finance' ELSE 'orders' END,
       'n' || g, now() - g * interval '1 minute'
  FROM generate_series(1, 200) g;
SELECT pg_temp.as_user('a1000000-0000-4000-8000-000000000009', 'cc000000-0000-4000-8000-00000000000c');
-- Money lines (n10, n20... in store C, n1, n11... in store D) show only where she may see money.
SELECT pg_temp.check((SELECT array_agg(entity_label) FROM public.notification_feed(p_limit => 11))
                     = ARRAY['n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10', 'n12', 'n13'],
  'two stores mix by time, newest first, money only where allowed');
SELECT pg_temp.check((SELECT array_agg(entity_label) FROM public.notification_feed(p_limit => 2, p_filter => 'money')) = ARRAY['n10', 'n20'],
  'one kind, newest first');
SELECT pg_temp.check(public.notification_unread_count() = 100, 'the number stops at 100');
INSERT INTO public.notification_feed_state (user_id, read_before, cleared_before)
VALUES ('a1000000-0000-4000-8000-000000000009', now() - interval '6 minutes 30 seconds', NULL);
SELECT pg_temp.check(public.notification_unread_count() = 5, 'read all: only newer lines count');
UPDATE public.notification_feed_state SET cleared_before = now() - interval '4 minutes 30 seconds'
 WHERE user_id = 'a1000000-0000-4000-8000-000000000009';
SELECT pg_temp.check(public.notification_unread_count() = 3, 'cleared after reading: the later of the two counts');
SELECT pg_temp.check((SELECT count(*) FROM public.notification_feed()) = 3, 'the list starts after the clear');

-- With the API's own rights.
CREATE TEMP TABLE as_api (feed bigint, unread integer);
GRANT ALL ON as_api TO service_role;
GRANT USAGE ON SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.notification_unread_count(),
  public.notification_feed(integer, timestamptz, text, text, text, timestamptz, boolean) TO service_role;
BEGIN;
SET LOCAL ROLE service_role;
INSERT INTO as_api SELECT (SELECT count(*) FROM public.notification_feed()), public.notification_unread_count();
COMMIT;
SELECT pg_temp.check((SELECT feed = 3 AND unread = 3 FROM as_api), 'the service role gets the same answers');
