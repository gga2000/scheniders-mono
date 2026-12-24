-- Behaviour test for alert_delivery_problems (whole-app audit R-14): which
-- new-order alerts the hourly check calls lost, and which silences are meant.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

-- Shop 31…1: Ali has a phone, noor a computer. Shop 31…2: nobody's anything.
INSERT INTO public.user_profiles (id, display_name) VALUES
  ('32000000-0000-4000-8000-000000000001', 'Ali'), ('32000000-0000-4000-8000-000000000002', 'noor'),
  ('32000000-0000-4000-8000-000000000003', 'new owner');
INSERT INTO public.tenant_members (tenant_id, user_id) VALUES
  ('31000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001'),
  ('31000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000002'),
  ('31000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000003');
INSERT INTO public.app_devices (user_id, tenant_id, fcm_token, created_at) VALUES
  ('32000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', 'token', now() - interval '9 days');
INSERT INTO public.chat_push_subscriptions (user_id, tenant_id, created_at) VALUES
  ('32000000-0000-4000-8000-000000000002', '31000000-0000-4000-8000-000000000001', now() - interval '9 days');

CREATE FUNCTION pg_temp.order_in(p_actor text DEFAULT 'Automation', p_status text DEFAULT 'new',
                                 p_ago interval DEFAULT '20 minutes', p_shop int DEFAULT 1) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.notifications (tenant_id, type, actor_name, entity_type, entity_id, payload, created_at)
  VALUES (('31000000-0000-4000-8000-00000000000' || p_shop)::uuid, 'order.created', p_actor, 'order', gen_random_uuid(),
          jsonb_build_object('new_status', p_status), now() - p_ago)
  RETURNING id
$$;
CREATE FUNCTION pg_temp.went(p_id uuid, p_channel text, p_status text DEFAULT 'sent') RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.notification_deliveries (notification_id, tenant_id, channel, status, detail, created_at)
  SELECT id, tenant_id, p_channel, p_status, p_status || ' detail', created_at FROM public.notifications WHERE id = p_id
$$;
-- "count channels" of the lost orders.
CREATE FUNCTION pg_temp.unheard() RETURNS text LANGUAGE sql AS $$
  SELECT (r #>> '{unheard,count}') || ' ' || (r #>> '{unheard,channels}') FROM public.alert_delivery_problems() r
$$;

-- Only the server may ask.
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.alert_delivery_problems(timestamptz)', 'EXECUTE')
                 AND NOT has_function_privilege('anon', 'public.alert_delivery_problems(timestamptz)', 'EXECUTE'), 'server only');
BEGIN;
SET LOCAL ROLE service_role;
SELECT 1 / (public.alert_delivery_problems() IS NOT NULL)::int AS the_console_may_ask;
COMMIT;

SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'no orders, nothing lost');

-- Both rang.
SELECT pg_temp.went(id, c) FROM pg_temp.order_in() id, unnest(ARRAY['app', 'push']) c;
SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'delivered on both');

-- A refused or removed device still left its row: that is "failed", not "unheard".
SELECT pg_temp.went(id, 'app', 'failed'), pg_temp.went(id, 'push', 'pruned') FROM pg_temp.order_in() id;
SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'a failed device is not unheard');
SELECT pg_temp.check((SELECT r -> 'failed' = '{"count": 1, "tenant_ids": ["31000000-0000-4000-8000-000000000001"], "sample": "failed detail"}'
                      FROM public.alert_delivery_problems() r), 'failed counted with what it said');

-- Meant to be silent.
SELECT pg_temp.order_in(p_shop => 2);
SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'a shop with no phone or computer on is not a lost alert');
SELECT pg_temp.order_in(p_status => 'pending_checkout');
SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'an unfinished checkout never rings');
SELECT pg_temp.order_in(p_ago => '2 minutes'), pg_temp.order_in(p_ago => '3 hours');
SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'too fresh, or an earlier check''s hour');
SELECT pg_temp.order_in(p_ago => '10 days');

-- An order Ali typed in: his own phone is silent, noor's computer should ring.
SELECT pg_temp.order_in(p_actor => 'Ali');
SELECT pg_temp.check(pg_temp.unheard() = '1 ["push"]', 'own order: only the other person''s computer');
DELETE FROM public.notifications WHERE actor_name = 'Ali';

-- The senders never ran.
SELECT pg_temp.order_in();
SELECT pg_temp.check(pg_temp.unheard() = '1 ["app", "push"]', 'nothing sent: one order, both channels');
SELECT pg_temp.check((SELECT r #>> '{unheard,tenant_ids,0}' = '31000000-0000-4000-8000-000000000001'
                             AND (r #>> '{unheard,oldest_at}')::timestamptz BETWEEN now() - interval '25 minutes' AND now() - interval '19 minutes'
                      FROM public.alert_delivery_problems() r), 'names the shop and since when');

-- Each reason a device is meant to be silent takes it off the list.
INSERT INTO public.notification_settings (user_id, tenant_id, quiet_hours_enabled) VALUES
  ('32000000-0000-4000-8000-000000000002', '31000000-0000-4000-8000-000000000001', true);
SELECT pg_temp.check(pg_temp.unheard() = '1 ["app"]', 'quiet hours: the computer is left out');
INSERT INTO public.notification_prefs (user_id, tenant_id, category, phone) VALUES
  ('32000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', 'new_orders', false);
SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'phone switch off');
DELETE FROM public.notification_prefs;
UPDATE public.app_devices SET alerts_on = false;
SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'phone muted');
UPDATE public.app_devices SET alerts_on = true, created_at = now();
SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'phone added after the order');
UPDATE public.app_devices SET created_at = now() - interval '9 days';
UPDATE public.user_profiles SET is_active = false WHERE display_name = 'Ali';
SELECT pg_temp.check(pg_temp.unheard() = '0 []', 'switched-off teammate');

-- Calls the sender refused; a slow one is not counted.
INSERT INTO net._http_response (id, status_code, content, timed_out, error_msg, created) VALUES
  (1, 200, '{}', false, NULL, now()), (2, 401, '{"error":"unauthorized"}', false, NULL, now() - interval '5 minutes'),
  (3, NULL, NULL, true, 'Timeout of 5000 ms reached', now()), (4, NULL, NULL, false, 'Could not resolve host', now()),
  (5, 500, 'old', false, NULL, now() - interval '3 hours');
SELECT pg_temp.check((SELECT r -> 'refused' = '{"count": 2, "sample": "Could not resolve host"}'
                      FROM public.alert_delivery_problems() r), 'refused calls');
