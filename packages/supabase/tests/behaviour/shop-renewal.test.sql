-- set_shop_renewal: who may, when, the log row, and the call staff get.
\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.check(_ok boolean, _what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF _ok IS NOT TRUE THEN RAISE EXCEPTION 'FAILED: %', _what; END IF; END $$;
CREATE FUNCTION pg_temp.code(_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE _sql; RETURN 'none'; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE; END $$;
CREATE FUNCTION pg_temp.shop(_n integer) RETURNS uuid LANGUAGE sql AS $$
    SELECT ('10000000-0000-4000-8000-00000000000' || _n)::uuid $$;
CREATE FUNCTION pg_temp.open_calls(_n integer) RETURNS bigint LANGUAGE sql AS $$
    SELECT count(*) FROM public.support_tasks WHERE tenant_id = pg_temp.shop(_n) AND topic LIKE 'renewal%' AND done_at IS NULL $$;
CREATE FUNCTION pg_temp.act(_n integer) RETURNS void LANGUAGE sql AS $$
    SELECT set_config('test.admin_of', pg_temp.shop(_n)::text, false) $$;

-- 1 paying, 2 trial, 3 internal, 4 demo, 5 month over.
INSERT INTO public.tenants (id, plan, status, is_demo) VALUES
  (pg_temp.shop(1), 'growth', 'active', false), (pg_temp.shop(2), 'growth', 'trial', false),
  (pg_temp.shop(3), 'internal', 'active', false), (pg_temp.shop(4), 'growth', 'active', true),
  (pg_temp.shop(5), 'growth', 'active', false);
INSERT INTO public.subscriptions (tenant_id, status, current_period_end)
SELECT pg_temp.shop(n), CASE n WHEN 2 THEN 'trialing' ELSE 'active' END,
       now() + CASE n WHEN 5 THEN -interval '1 hour' ELSE interval '14 days' END
  FROM generate_series(1, 5) n;

SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.set_shop_renewal(uuid,boolean,text)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.set_shop_renewal(uuid,boolean,text)', 'EXECUTE'), 'signed-in people only');
SELECT pg_temp.check(pg_temp.code(format('SELECT public.set_shop_renewal(%L, false, %L)', pg_temp.shop(1), 'price')) = '42501', 'nobody signed in: refused');
SELECT set_config('test.uid', '30000000-0000-4000-8000-000000000001', false), pg_temp.act(2);
SELECT pg_temp.check(pg_temp.code(format('SELECT public.set_shop_renewal(%L, false, %L)', pg_temp.shop(1), 'price')) = '42501', 'another shop''s admin: refused');
SELECT pg_temp.check(public.set_shop_renewal(pg_temp.shop(2), false, 'price')->>'error' = 'no_paid_month', 'a trial has nothing to stop');
SELECT pg_temp.act(3);
SELECT pg_temp.check(public.set_shop_renewal(pg_temp.shop(3), false, 'price')->>'error' = 'exempt', 'an internal shop pays no month');
SELECT pg_temp.act(5);
SELECT pg_temp.check(public.set_shop_renewal(pg_temp.shop(5), false, 'price')->>'error' = 'no_paid_month', 'a month that ended is the lock''s');
SELECT pg_temp.act(1);
SELECT set_config('test.locked', pg_temp.shop(1)::text, false);
SELECT pg_temp.check(public.set_shop_renewal(pg_temp.shop(1), false, 'price')->>'error' = 'no_paid_month', 'a locked shop pays from the lock screen');
SELECT set_config('test.locked', '', false);
SELECT pg_temp.check(pg_temp.code(format('SELECT public.set_shop_renewal(%L, false, %L)', pg_temp.shop(1), 'bored')) = '22023', 'a reason is one of ours');
SELECT pg_temp.check((SELECT bool_and(auto_renew) FROM public.subscriptions)
  AND NOT EXISTS (SELECT 1 FROM public.admin_activity_logs) AND NOT EXISTS (SELECT 1 FROM public.support_tasks), 'refusals change nothing');

-- Off, beside a call staff already promised for later.
INSERT INTO public.support_tasks (tenant_id, kind, due_at) VALUES (pg_temp.shop(1), 'staff_call_back', now() + interval '3 days');
SET ROLE authenticated;
SELECT public.set_shop_renewal('10000000-0000-4000-8000-000000000001', false, 'no_orders') ->> 'success' AS off_as_the_shop;
RESET ROLE;
SELECT pg_temp.check((SELECT NOT auto_renew FROM public.subscriptions WHERE tenant_id = pg_temp.shop(1)), 'renewal is off');
SELECT pg_temp.check((SELECT kind = 'staff_call_back' AND topic = 'renewal_no_orders' AND due_at = public.support_clock_start(created_at)
  FROM public.support_tasks WHERE tenant_id = pg_temp.shop(1) AND topic IS NOT NULL), 'staff have a call to make, saying why');
SELECT pg_temp.check((SELECT done_at IS NULL AND due_at > now() + interval '2 days' FROM public.support_tasks
  WHERE tenant_id = pg_temp.shop(1) AND topic IS NULL), 'the promised call keeps its own time');
SELECT pg_temp.check((SELECT admin_user_id IS NULL AND admin_label = 'The shop' AND details @> '{"auto_renew": false, "source": "shop_settings"}'
  AND details->>'reason' LIKE '%no orders came' FROM public.admin_activity_logs), 'one log row by the shop');
SELECT public.set_shop_renewal(pg_temp.shop(1), false, 'price');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.admin_activity_logs) AND pg_temp.open_calls(1) = 1, 'off twice is one switch');

-- On, then off again the same day: the same call, not a second ring.
SELECT id AS call_id FROM public.support_tasks WHERE tenant_id = pg_temp.shop(1) AND topic IS NOT NULL \gset
SELECT public.set_shop_renewal(pg_temp.shop(1), true);
SELECT pg_temp.check((SELECT auto_renew FROM public.subscriptions WHERE tenant_id = pg_temp.shop(1)) AND pg_temp.open_calls(1) = 0, 'back on: the call is no longer needed');
SELECT public.set_shop_renewal(pg_temp.shop(1), false, 'price');
SELECT pg_temp.check((SELECT count(*) = 1 AND bool_and(id = :'call_id' AND topic = 'renewal_price' AND done_at IS NULL)
  FROM public.support_tasks WHERE tenant_id = pg_temp.shop(1) AND topic IS NOT NULL), 'off again within a day opens the same call with the new reason');

-- Staff called: a later stop is a new call.
UPDATE public.support_tasks SET done_at = now(), done_by = gen_random_uuid() WHERE id = :'call_id';
SELECT public.set_shop_renewal(pg_temp.shop(1), true);
SELECT public.set_shop_renewal(pg_temp.shop(1), false, 'closing');
SELECT pg_temp.check((SELECT count(*) = 2 FROM public.support_tasks WHERE tenant_id = pg_temp.shop(1) AND topic IS NOT NULL) AND pg_temp.open_calls(1) = 1, 'after a call, a new stop is a new call');

-- Turned on another way (staff, or the shop paying its lock): that call closes too, the promised one stays.
UPDATE public.subscriptions SET auto_renew = true WHERE tenant_id = pg_temp.shop(1);
SELECT pg_temp.check(pg_temp.open_calls(1) = 0
  AND (SELECT done_by IS NULL FROM public.support_tasks WHERE tenant_id = pg_temp.shop(1) AND topic = 'renewal_closing')
  AND EXISTS (SELECT 1 FROM public.support_tasks WHERE tenant_id = pg_temp.shop(1) AND topic IS NULL AND done_at IS NULL), 'on from anywhere closes the call');
SELECT public.set_shop_renewal(pg_temp.shop(1), false, 'closing');
SELECT pg_temp.check((SELECT count(*) = 2 FROM public.support_tasks WHERE tenant_id = pg_temp.shop(1) AND topic IS NOT NULL) AND pg_temp.open_calls(1) = 1, 'off again the same day: the same call');
UPDATE public.subscriptions SET auto_renew = false, current_period_end = current_period_end + interval '1 day' WHERE tenant_id = pg_temp.shop(1);
SELECT pg_temp.check(pg_temp.open_calls(1) = 1, 'still off: still a call');
-- Paying the lock with too little in the wallet: on, not charged, off again. The shop still wants a call.
BEGIN;
UPDATE public.subscriptions SET auto_renew = true WHERE tenant_id = pg_temp.shop(1);
UPDATE public.subscriptions SET auto_renew = false WHERE tenant_id = pg_temp.shop(1);
COMMIT;
SELECT pg_temp.check(pg_temp.open_calls(1) = 1, 'a payment that did not go through keeps the call');

-- A shop may stop without saying why. It still gets a call, and a reason it gave earlier that day stays.
SELECT public.set_shop_renewal(pg_temp.shop(1), true);
SELECT public.set_shop_renewal(pg_temp.shop(1), false);
SELECT pg_temp.check((SELECT topic = 'renewal_closing' FROM public.support_tasks
  WHERE tenant_id = pg_temp.shop(1) AND topic IS NOT NULL AND done_at IS NULL), 'off again without a word keeps the reason it gave');
SELECT public.set_shop_renewal(pg_temp.shop(1), true);
UPDATE public.support_tasks SET done_by = gen_random_uuid() WHERE tenant_id = pg_temp.shop(1) AND topic IS NOT NULL;
SELECT public.set_shop_renewal(pg_temp.shop(1), false);
SELECT pg_temp.check((SELECT topic = 'renewal_unsaid' FROM public.support_tasks
  WHERE tenant_id = pg_temp.shop(1) AND topic IS NOT NULL AND done_at IS NULL), 'off without a reason is still a call');
SELECT pg_temp.check((SELECT count(*) >= 1 FROM public.admin_activity_logs
  WHERE tenant_id = pg_temp.shop(1) AND details->>'reason' LIKE '%did not say why'), 'and the log says none was given');

SELECT pg_temp.act(4);
SELECT public.set_shop_renewal(pg_temp.shop(4), false, 'other');
SELECT pg_temp.check((SELECT NOT auto_renew FROM public.subscriptions WHERE tenant_id = pg_temp.shop(4)) AND pg_temp.open_calls(4) = 0, 'the demo store gives nobody a call');
SELECT pg_temp.check(pg_temp.code(format('INSERT INTO public.support_tasks (tenant_id, kind, topic, due_at) VALUES (%L, %L, %L, now())', pg_temp.shop(2), 'call_back', 'renewal_price')) = '23514', 'renewal reasons only on staff''s own calls');
