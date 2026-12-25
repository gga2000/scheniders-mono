-- Behaviour test for push round 2 (Ali, 7 Dec 2026): the 5 switches × computer
-- and phone (notify_device_on), quiet hours, and which phones hear what
-- (dispatch_app_alert): «يحتاجك» and team notes now reach the phone.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- Shop 21…1: Ali (owner), Noor, Mohammed (no money permission).
INSERT INTO public.user_profiles (id, display_name) VALUES
  ('22000000-0000-4000-8000-000000000001', 'Ali'),
  ('22000000-0000-4000-8000-000000000002', 'noor'),
  ('22000000-0000-4000-8000-000000000003', 'Mohammed');
INSERT INTO public.tenant_members (tenant_id, user_id)
SELECT '21000000-0000-4000-8000-000000000001', id FROM public.user_profiles;
-- One phone each: device 23…N belongs to user 22…N.
INSERT INTO public.app_devices (id, user_id, tenant_id, fcm_token)
SELECT ('23000000-0000-4000-8000-00000000000' || right(id::text, 1))::uuid, id,
       '21000000-0000-4000-8000-000000000001', 'token'
FROM public.user_profiles;

CREATE FUNCTION pg_temp.on(p_user int, p_switch text, p_device text) RETURNS boolean LANGUAGE sql AS $$
  SELECT public.notify_device_on(('22000000-0000-4000-8000-00000000000' || p_user)::uuid,
                                 '21000000-0000-4000-8000-000000000001', p_switch, p_device)
$$;
CREATE FUNCTION pg_temp.phones(p_key text) RETURNS text[] LANGUAGE sql AS $$
  SELECT COALESCE(array_agg(right(d, 1) ORDER BY d), '{}')
  FROM public.test_alerts a, jsonb_array_elements_text(a.body -> p_key) d
$$;
CREATE FUNCTION pg_temp.notify(p_type text, p_category text, p_actor text, p_payload jsonb,
                               p_audience text DEFAULT 'tenant', p_recipient int DEFAULT NULL)
RETURNS void LANGUAGE sql AS $$
  DELETE FROM public.test_alerts;
  INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, actor_name,
                                    entity_type, entity_id, payload)
  VALUES ('21000000-0000-4000-8000-000000000001', p_type, p_category, p_audience,
          CASE WHEN p_recipient IS NULL THEN NULL
               ELSE ('22000000-0000-4000-8000-00000000000' || p_recipient)::uuid END,
          p_actor, 'order', '24000000-0000-4000-8000-000000000001', p_payload);
$$;

-- Defaults as drawn: money off the computer, team off the phone, the rest on.
SELECT pg_temp.check(pg_temp.on(1, 'attention', 'computer') AND pg_temp.on(1, 'attention', 'phone'), 'needs-you on everywhere');
SELECT pg_temp.check(NOT pg_temp.on(1, 'money', 'computer') AND pg_temp.on(1, 'money', 'phone'), 'money: phone only');
SELECT pg_temp.check(pg_temp.on(1, 'team', 'computer') AND NOT pg_temp.on(1, 'team', 'phone'), 'team: computer only');

-- A stored row wins; a phone column never set keeps the default.
INSERT INTO public.notification_prefs (user_id, tenant_id, category, push, phone) VALUES
  ('22000000-0000-4000-8000-000000000002', '21000000-0000-4000-8000-000000000001', 'changes', false, NULL);
SELECT pg_temp.check(NOT pg_temp.on(2, 'changes', 'computer') AND pg_temp.on(2, 'changes', 'phone'), 'computer off, phone default on');

-- The bell's master switch silences the computer only.
INSERT INTO public.notification_prefs (user_id, tenant_id, category, push) VALUES
  ('22000000-0000-4000-8000-000000000003', '21000000-0000-4000-8000-000000000001', '*', false);
SELECT pg_temp.check(NOT pg_temp.on(3, 'new_orders', 'computer') AND pg_temp.on(3, 'new_orders', 'phone'), 'master switch: computer only');
DELETE FROM public.notification_prefs WHERE category = '*';

-- Quiet hours for Ali right now: computer silent; phone rings only for new orders.
-- The window starts this minute and runs an hour (wrapping past midnight):
-- quiet_end is exclusive, so a fixed 0-1439 window misses 23:59 and fails then.
INSERT INTO public.notification_settings (user_id, tenant_id, quiet_hours_enabled, quiet_start, quiet_end, time_zone)
SELECT '22000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', true, m, (m + 60) % 1440, 'Asia/Baghdad'
FROM (SELECT (EXTRACT(HOUR FROM now() AT TIME ZONE 'Asia/Baghdad') * 60
            + EXTRACT(MINUTE FROM now() AT TIME ZONE 'Asia/Baghdad'))::smallint AS m) t;
SELECT pg_temp.check(NOT pg_temp.on(1, 'new_orders', 'computer'), 'quiet: computer silent');
SELECT pg_temp.check(pg_temp.on(1, 'new_orders', 'phone'), 'quiet: phone still rings for a new order');
SELECT pg_temp.check(NOT pg_temp.on(1, 'attention', 'phone') AND NOT pg_temp.on(1, 'changes', 'phone'), 'quiet: the rest waits');

-- A new order rings every phone (Ali in quiet hours too).
SELECT pg_temp.notify('order.created', 'orders', 'Automation', '{"new_status":"new"}');
SELECT pg_temp.check(pg_temp.phones('devices') = '{1,2,3}', 'new order: every phone');

-- noor hands an order to the courier: Ali (quiet) and noor (own change) get
-- the card silently, Mohammed hears it.
SELECT pg_temp.notify('order.status_changed', 'orders', 'noor', '{"old_status":"confirmed","new_status":"in_transit"}');
SELECT pg_temp.check(pg_temp.phones('devices') = '{3}', 'change: Mohammed hears it');
SELECT pg_temp.check(pg_temp.phones('self_devices') = '{1,2}', 'change: quiet Ali and noor follow silently');
SELECT pg_temp.check((SELECT body ->> 'kind' FROM public.test_alerts) = 'with_courier', 'change kind kept');

-- A new order with Mohammed's phone switch off: his phone gets nothing.
INSERT INTO public.notification_prefs (user_id, tenant_id, category, push, phone) VALUES
  ('22000000-0000-4000-8000-000000000003', '21000000-0000-4000-8000-000000000001', 'new_orders', true, false);
SELECT pg_temp.notify('order.created', 'orders', 'Automation', '{"new_status":"new"}');
SELECT pg_temp.check(pg_temp.phones('devices') = '{1,2}' AND pg_temp.phones('self_devices') = '{}', 'new order switch off: skipped');

-- «يحتاجك» reaches phones (not Ali in quiet hours), no order card, no self list.
SELECT pg_temp.notify('inventory.out_of_stock', 'inventory', NULL, '{}');
SELECT pg_temp.check(pg_temp.phones('devices') = '{2,3}', 'out of stock: phones outside quiet hours');
SELECT pg_temp.check((SELECT body ->> 'kind' FROM public.test_alerts) = 'needs_you', 'kind needs_you');
SELECT pg_temp.check((SELECT NOT (body ? 'order_id') AND NOT (body ? 'self_devices') FROM public.test_alerts), 'a note, not an order card');

-- Wallet lines only to people who may see money.
SELECT pg_temp.notify('finance.wallet_low', 'finance', NULL, '{"balance":4500}');
SELECT pg_temp.check(pg_temp.phones('devices') = '{2}', 'wallet: not Mohammed');

-- A mention for noor: team is off on phones by default, so nothing; on, only hers.
SELECT pg_temp.notify('chat.mention', 'chat', 'Ali', '{}', 'user', 2);
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.test_alerts), 'mention: phone team switch off by default');
INSERT INTO public.notification_prefs (user_id, tenant_id, category, push, phone) VALUES
  ('22000000-0000-4000-8000-000000000002', '21000000-0000-4000-8000-000000000001', 'team', true, true),
  ('22000000-0000-4000-8000-000000000003', '21000000-0000-4000-8000-000000000001', 'team', true, true);
SELECT pg_temp.notify('chat.mention', 'chat', 'Ali', '{}', 'user', 2);
SELECT pg_temp.check(pg_temp.phones('devices') = '{2}', 'mention: only the person mentioned');
SELECT pg_temp.check((SELECT body ->> 'kind' FROM public.test_alerts) = 'team_note', 'kind team_note');

-- New photos are ready: the one who asked hears it as a quiet note, under what waits for them.
SELECT pg_temp.notify('product.photos_ready', 'system', NULL, '{"products":1}', 'user', 3);
SELECT pg_temp.check(pg_temp.phones('devices') = '{3}' AND (SELECT body ->> 'kind' FROM public.test_alerts) = 'team_note', 'photos ready: only the one who asked');

-- A Prime payment still goes only to its recipient, under money.
SELECT pg_temp.notify('prime.payment', 'delivery', NULL, '{"amount":100000}', 'user', 2);
SELECT pg_temp.check(pg_temp.phones('devices') = '{2}' AND (SELECT body ->> 'kind' FROM public.test_alerts) = 'courier_paid', 'payment: recipient only');

-- A muted order stays quiet on that phone.
INSERT INTO public.notification_mutes VALUES
  ('22000000-0000-4000-8000-000000000003', 'order', '24000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001');
SELECT pg_temp.notify('order.status_changed', 'orders', 'noor', '{"old_status":"confirmed","new_status":"delivered"}');
SELECT pg_temp.check(pg_temp.phones('devices') = '{}' AND pg_temp.phones('self_devices') = '{1,2}', 'muted order: Mohammed gets nothing');
