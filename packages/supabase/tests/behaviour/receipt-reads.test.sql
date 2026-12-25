-- Behaviour test for the receipt that reads itself (20261224190200). Every
-- check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   nothing is read until a super admin turns it on; support staff cannot;
--   each receipt is handed out once, again only after 5 minutes, 3 times at most;
--   the checks are made in the database from what was read: amount, a number
--   and a file never seen before, the day, our account (hidden middles are
--   fine), and a real, finished transfer from the app the shop named;
--   "read" never moves money; "credit" adds it only when every check passes,
--   up to 100,000 IQD, while nobody on the team is checking it, and never a
--   second one before the first had its second look, nor after a bad one;
--   one transfer never pays twice: a receipt decided with no number typed is
--   read as well, and while a receipt's number is unknown, or the same amount
--   came by hand, a person decides;
--   nothing more is added by itself while 20 wait for their second look;
--   the second look keeps it, or takes the money back with a reason: a minus
--   line, a refused receipt the shop reads about, out of the money reports;
--   only the service role runs any of it, and no shop reads the table.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- What a statement was refused with.
CREATE FUNCTION pg_temp.refused(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'not refused';
EXCEPTION WHEN OTHERS THEN RETURN SQLERRM;
END $$;

SELECT set_config('test.role', 'service_role', false);

INSERT INTO public.plan_limits (plan, base_price_iqd, order_price_iqd, trial_order_cap, lock_order_allowance, extra_member_price_iqd) VALUES
  ('starter', 9000, 55, 0, 50, NULL);
INSERT INTO auth.users (id) VALUES
  ('e4000000-0000-4000-8000-000000000001'), ('e4000000-0000-4000-8000-000000000002'), ('e4000000-0000-4000-8000-0000000000a1');
INSERT INTO public.admin_users (user_id, admin_role, is_active, email) VALUES
  ('e4000000-0000-4000-8000-000000000001', 'super_admin', true, 'ali@example.test'),
  ('e4000000-0000-4000-8000-000000000002', 'support_staff', true, 'karrar@example.test');
INSERT INTO public.tenants (id, display_id, business_name, plan, status, trial_ends_at)
SELECT ('f4000000-0000-4000-8000-00000000000' || n)::uuid, 500 + n, 'Shop ' || n, 'starter', 'active', now() - interval '60 days'
  FROM generate_series(1, 7) n;
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, auto_renew)
SELECT ('f4000000-0000-4000-8000-00000000000' || n)::uuid, 'starter', 'active', now() - interval '10 days', now() + interval '20 days', true
  FROM generate_series(1, 7) n;
INSERT INTO public.wallet (tenant_id, balance_iqd)
SELECT ('f4000000-0000-4000-8000-00000000000' || n)::uuid, 1000 FROM generate_series(1, 7) n;
INSERT INTO public.admin_settings (key, value) VALUES
  ('topup_payment', '{"qi_card": "6330 1234 5678 9012", "zain_cash": "0770 123 4567"}');

-- Receipt n of shop s, just sent.
CREATE FUNCTION pg_temp.send(n integer, s integer, p_amount integer DEFAULT 25000, p_method text DEFAULT 'qi_card') RETURNS uuid
LANGUAGE sql AS $$
  INSERT INTO public.wallet_topup_requests (id, tenant_id, requested_by, amount_iqd, method, receipt_path, created_at)
  VALUES (('d4000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, ('f4000000-0000-4000-8000-00000000000' || s)::uuid,
          'e4000000-0000-4000-8000-0000000000a1', p_amount, p_method,
          'f4000000-0000-4000-8000-00000000000' || s || '/d4000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg', now())
  RETURNING id $$;
CREATE FUNCTION pg_temp.id(n integer) RETURNS uuid LANGUAGE sql AS $$ SELECT ('d4000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
-- A good read of receipt n, with some of it changed.
CREATE FUNCTION pg_temp.a_read(n integer, p_change jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('app', 'qi_card', 'amount_iqd', 25000, 'transfer_no', 'TX-' || lpad(n::text, 6, '0'),
         'paid_on', (now() AT TIME ZONE 'Asia/Baghdad')::date, 'to_account', '6330 **** **** 9012',
         'went_through', true, 'looks_real', true, 'doubt', NULL) || p_change $$;
CREATE FUNCTION pg_temp.save(n integer, p_change jsonb DEFAULT '{}', p_hash text DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.receipt_read_save(pg_temp.id(n), pg_temp.a_read(n, p_change), coalesce(p_hash, encode(sha256(('file' || n)::bytea), 'hex')), 'claude-opus-5-6') $$;
CREATE FUNCTION pg_temp.checks(n integer) RETURNS jsonb LANGUAGE sql AS $$ SELECT checks FROM public.wallet_topup_reads WHERE request_id = pg_temp.id(n) $$;
CREATE FUNCTION pg_temp.balance(s integer) RETURNS numeric LANGUAGE sql AS $$
  SELECT balance_iqd FROM public.wallet WHERE tenant_id = ('f4000000-0000-4000-8000-00000000000' || s)::uuid $$;

-- 1. Off until a super admin turns it on.
SELECT pg_temp.send(1, 1);
SELECT pg_temp.check(public.receipt_read_next() IS NULL AND public.admin_receipt_reads() = '{"mode": "off", "by": null, "full": false, "reads": []}', 'off at first');
SELECT pg_temp.check(pg_temp.refused($$SELECT public.admin_receipt_reader_set('e4000000-0000-4000-8000-000000000002', 'credit')$$) LIKE 'not an active staff member%',
  'support staff cannot turn it on');
SELECT pg_temp.check(pg_temp.refused($$SELECT public.admin_receipt_reader_set('e4000000-0000-4000-8000-000000000001', 'all')$$) = 'off, read or credit', 'a mode it knows');

-- 2. Read only: handed out once, checked, and the money stays.
SELECT public.admin_receipt_reader_set('e4000000-0000-4000-8000-000000000001', 'read');
SELECT pg_temp.check(public.receipt_read_next() ->> 'id' = pg_temp.id(1)::text, 'the waiting receipt is handed out');
SELECT pg_temp.check(public.receipt_read_next() IS NULL, 'not twice');
SELECT pg_temp.check(public.admin_receipt_reads() #>> '{reads,0,state}' = 'reading', 'the tab says it is being read');
UPDATE public.wallet_topup_reads SET started_at = now() - interval '6 minutes';
SELECT pg_temp.check(public.admin_receipt_reads() #>> '{reads,0,state}' = 'failed', 'not for ever');
SELECT pg_temp.check(public.receipt_read_next() ->> 'id' = pg_temp.id(1)::text, 'a read that never came back is tried again');
SELECT pg_temp.check(public.receipt_read_save(pg_temp.id(1), NULL, NULL, NULL) = '{"credited": false, "go_ahead": false}' , 'a failed read moves nothing');
SELECT pg_temp.check((SELECT state = 'failed' AND tries = 2 FROM public.wallet_topup_reads), 'and says so');
UPDATE public.wallet_topup_reads SET started_at = now() - interval '6 minutes';
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(1) = '{"credited": false, "go_ahead": true}' AND pg_temp.balance(1) = 1000
  AND pg_temp.checks(1) = '{"amount": true, "number": true, "day": true, "account": true, "real": true}', 'read, checked, nothing added: ' || pg_temp.checks(1)::text);
SELECT pg_temp.check((SELECT transfer_no = 'TX000001' FROM public.wallet_topup_checks WHERE request_id = pg_temp.id(1)), 'the number is filled in for staff');
SELECT pg_temp.check(pg_temp.save(1) = '{"credited": false, "go_ahead": false}', 'a late second answer changes nothing');
SELECT pg_temp.check((public.admin_receipt_reads() #>> '{reads,0,transfer_no}') = 'TX000001' AND public.admin_receipt_reads() ->> 'mode' = 'read'
  AND public.admin_receipt_reads() ->> 'by' = 'ali', 'the tab reads it, and in whose name');
SELECT pg_temp.check((public.decide_wallet_topup_request(pg_temp.id(1), false, 'e4000000-0000-4000-8000-000000000002', NULL, 'Not clear')) ->> 'success' = 'true', 'staff decide');
SELECT pg_temp.check(public.admin_receipt_reads() -> 'reads' = '[]', 'a decided one leaves the tab');

-- 3. Each check on its own. Credit is on: one wrong thing and nothing is added.
SELECT public.admin_receipt_reader_set('e4000000-0000-4000-8000-000000000001', 'credit');
CREATE FUNCTION pg_temp.only_wrong(n integer, p_change jsonb, p_wrong text, p_hash text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v jsonb;
BEGIN
  PERFORM pg_temp.send(n, 2);
  PERFORM public.receipt_read_next();
  v := pg_temp.save(n, p_change, p_hash);
  PERFORM pg_temp.check(v = '{"credited": false, "go_ahead": false}' AND pg_temp.balance(2) = 1000, p_wrong || ' stops it: ' || v::text);
  PERFORM pg_temp.check((SELECT array_agg(key) = ARRAY[p_wrong] FROM jsonb_each_text(pg_temp.checks(n)) WHERE value = 'false'),
    'only ' || p_wrong || ': ' || pg_temp.checks(n)::text);
END $$;
SELECT pg_temp.only_wrong(10, '{"amount_iqd": 2500}', 'amount');
SELECT pg_temp.only_wrong(11, '{"amount_iqd": null}', 'amount');
SELECT pg_temp.only_wrong(12, '{"transfer_no": "tx 000001"}', 'number');
SELECT pg_temp.only_wrong(13, '{"transfer_no": null}', 'number');
SELECT pg_temp.only_wrong(14, '{"paid_on": "2025-01-01"}', 'day');
SELECT pg_temp.only_wrong(15, '{"paid_on": null}', 'day');
SELECT pg_temp.only_wrong(16, '{"to_account": "6330 **** **** 9013"}', 'account');
SELECT pg_temp.only_wrong(17, '{"to_account": "6330 1234 **** *012"}', 'account');
SELECT pg_temp.only_wrong(18, '{"to_account": null}', 'account');
SELECT pg_temp.only_wrong(19, '{"looks_real": false, "doubt": "The amount is in another font"}', 'real');
SELECT pg_temp.only_wrong(20, '{"went_through": false}', 'real');
SELECT pg_temp.only_wrong(23, '{"doubt": "The date is cut off"}', 'real');
SELECT pg_temp.only_wrong(21, '{"app": "zain_cash"}', 'real');
UPDATE public.wallet_topup_requests SET receipt_sha256 = repeat('c', 64) WHERE id = pg_temp.id(10);
SELECT pg_temp.only_wrong(22, '{}', 'number', repeat('c', 64));
-- A doubt about the receipt as a whole is the last check; one about a part names that part, and stops the money the same.
SELECT pg_temp.only_wrong(24, '{"doubt": "It is a drawing", "doubt_about": "whole"}', 'real');
CREATE FUNCTION pg_temp.doubted(n integer, p_change jsonb, p_about text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v jsonb;
BEGIN
  PERFORM pg_temp.send(n, 2);
  PERFORM public.receipt_read_next();
  v := pg_temp.save(n, p_change);
  PERFORM pg_temp.check(v = '{"credited": false, "go_ahead": false}' AND pg_temp.balance(2) = 1000, 'a doubt about its ' || p_about || ' stops it: ' || v::text);
  PERFORM pg_temp.check((SELECT bool_and(value = 'true') FROM jsonb_each_text(pg_temp.checks(n))), 'and is no check of ours: ' || pg_temp.checks(n)::text);
  PERFORM pg_temp.check((SELECT e ->> 'doubt_about' = p_about FROM jsonb_array_elements(public.admin_receipt_reads() -> 'reads') e
                          WHERE e ->> 'id' = pg_temp.id(n)::text), 'the tab says which part');
END $$;
SELECT pg_temp.doubted(25, '{"looks_real": false, "doubt": "The amount is in another font", "doubt_about": "amount"}', 'amount');
SELECT pg_temp.doubted(26, '{"looks_real": false, "doubt_about": "day"}', 'day');
SELECT pg_temp.only_wrong(27, '{"amount_iqd": 2500, "doubt": "The amount is in another font", "doubt_about": "amount"}', 'amount');
SELECT pg_temp.only_wrong(28, '{"went_through": false, "doubt": "The amount is in another font", "doubt_about": "amount"}', 'real');

-- 4. All right: added at once, in the name of who turned it on, and said in the staff log.
SELECT pg_temp.send(30, 3);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(30) = '{"credited": true, "go_ahead": true}' AND pg_temp.balance(3) = 26000, 'added at once');
SELECT pg_temp.check((SELECT outcome = 'approved' AND credited_iqd = 25000 AND decided_by = 'e4000000-0000-4000-8000-000000000001' AND receipt_no IS NOT NULL
    FROM public.wallet_topup_requests WHERE id = pg_temp.id(30))
  AND EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'receipt_added_by_itself' AND details ->> 'request_id' = pg_temp.id(30)::text
                 AND admin_user_id IS NULL AND admin_label = 'Receipt reader'), 'approved, and logged as nobody''s own step');
SELECT pg_temp.check((SELECT count(*) = 1 FROM jsonb_array_elements(public.admin_receipt_reads() -> 'reads') r WHERE r ->> 'id' = pg_temp.id(30)::text AND r ->> 'credited_at' IS NOT NULL),
  'it waits for a second look');

-- Nobody heard it come (it was night): at 9 it rings once, though the money is in; the read-only one a person refused does not.
SELECT pg_temp.check((SELECT array_agg(c.request_id) IS NULL FROM public.wallet_topup_checks c WHERE c.request_id = pg_temp.id(30) AND c.alerted_at IS NOT NULL), 'unheard so far');
INSERT INTO public.admin_push_subscriptions (admin_user_id, endpoint) VALUES ('e4000000-0000-4000-8000-000000000002', 'https://push.test/karrar');
INSERT INTO public.chat_push_config (id, staff_function_url, edge_secret) VALUES (1, 'https://push.test/send-staff-push', 'secret')
  ON CONFLICT (id) DO UPDATE SET staff_function_url = excluded.staff_function_url, edge_secret = excluded.edge_secret;
SELECT set_config('test.waiting', (SELECT count(*) FROM public.wallet_topup_requests WHERE decided_at IS NULL)::text, false);
SELECT pg_temp.check(public.topup_alert_waiting((date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') + interval '1 day 9 hours') AT TIME ZONE 'Asia/Baghdad')
  = current_setting('test.waiting')::integer + 1, 'the waiting ones and the one to look at again');
SELECT pg_temp.check((SELECT alerted_at IS NOT NULL FROM public.wallet_topup_checks WHERE request_id = pg_temp.id(30))
  AND NOT EXISTS (SELECT 1 FROM public.wallet_topup_checks WHERE request_id = pg_temp.id(1) AND alerted_at IS NOT NULL), 'rung for it, not for a refused one');
DELETE FROM public.admin_push_subscriptions;

-- 5. Not a second one before that look; a Zain Cash number with its country code matches.
SELECT pg_temp.send(31, 3, 25000, 'zain_cash');
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(31, '{"app": "zain_cash", "to_account": "+964 770 123 4567"}') = '{"credited": false, "go_ahead": true}' AND pg_temp.balance(3) = 26000,
  'one at a time per shop: ' || pg_temp.checks(31)::text);
-- Too much money, or somebody on it: a person decides.
SELECT pg_temp.send(32, 4, 100001);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(32, '{"amount_iqd": 100001}') = '{"credited": false, "go_ahead": true}', 'over 100,000 waits for a person');
SELECT pg_temp.send(33, 4);
SELECT public.receipt_read_next();
INSERT INTO public.wallet_topup_checks (request_id, claimed_by, claimed_name, claimed_at)
  VALUES (pg_temp.id(33), 'e4000000-0000-4000-8000-000000000002', 'Karrar', now());
SELECT pg_temp.check(pg_temp.save(33) = '{"credited": false, "go_ahead": true}' AND pg_temp.balance(4) = 1000, 'somebody is checking it');

-- 6. The second look.
SELECT pg_temp.check(pg_temp.refused(format('SELECT public.admin_receipt_second_look(%L, %L, false, %L)', pg_temp.id(30), 'e4000000-0000-4000-8000-000000000002', ' x ')) = 'second_look_needs_reason', 'taking back needs a reason');
SELECT pg_temp.check(pg_temp.refused(format('SELECT public.admin_receipt_second_look(%L, %L, true)', pg_temp.id(31), 'e4000000-0000-4000-8000-000000000002')) = 'second_look_not_found', 'only one that was added by itself');
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.admin_receipt_second_look('d4000000-0000-4000-8000-000000000030', 'e4000000-0000-4000-8000-000000000002', true);
SELECT public.admin_receipt_reads(), public.receipt_read_next();
SELECT public.admin_receipt_reader_set('e4000000-0000-4000-8000-000000000001', 'credit');
SELECT public.receipt_read_save('d4000000-0000-4000-8000-000000000099', NULL, NULL, NULL), public.receipt_reader_full();
COMMIT;
SELECT pg_temp.check(pg_temp.balance(3) = 26000 AND pg_temp.refused(format('SELECT public.admin_receipt_second_look(%L, %L, false, %L)', pg_temp.id(30), 'e4000000-0000-4000-8000-000000000002', 'Fake')) = 'second_look_done', 'fine: the money stays, looked at once');
-- After a good look the next one is added again; this one is fake, and the shop already spent it.
SELECT pg_temp.send(34, 3);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(34) ->> 'credited' = 'true' AND pg_temp.balance(3) = 51000, 'the next one is added');
UPDATE public.wallet SET balance_iqd = 5000 WHERE tenant_id = 'f4000000-0000-4000-8000-000000000003';
SELECT public.admin_receipt_second_look(pg_temp.id(34), 'e4000000-0000-4000-8000-000000000002', false, 'The money never arrived');
SELECT pg_temp.check(pg_temp.balance(3) = -20000 AND (SELECT outcome = 'rejected' AND reject_reason = 'The money never arrived' AND credited_iqd IS NULL FROM public.wallet_topup_requests WHERE id = pg_temp.id(34))
  AND (SELECT count(*) = 1 FROM public.notifications WHERE type = 'wallet.topup_rejected' AND payload = '{"amount": 25000, "reason": "The money never arrived", "taken_back": true}')
  AND (SELECT undone IS NOT NULL FROM public.admin_money_in_facts f JOIN public.wallet_transactions w ON w.id = f.id WHERE w.reference_id = 'topup_request:' || pg_temp.id(34)),
  'taken back: a debt, a refused receipt, the shop told, out of the money in');
SELECT pg_temp.send(35, 3);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(35) = '{"credited": false, "go_ahead": true}', 'after a bad one a person decides for that shop');

-- 7. One transfer never pays twice, also when nobody typed its number.
-- Approved with no number typed: its photo is read after all, and a second photo of the transfer stops.
SELECT pg_temp.send(40, 5);
SELECT public.decide_wallet_topup_request(pg_temp.id(40), true, 'e4000000-0000-4000-8000-000000000002', 25000);
SELECT pg_temp.check(public.receipt_read_next() ->> 'id' = pg_temp.id(40)::text, 'a decided receipt with no number is read');
SELECT pg_temp.check(pg_temp.save(40) = '{"credited": false, "go_ahead": true}' AND pg_temp.balance(5) = 26000, 'and moves nothing');
SELECT pg_temp.send(41, 5);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(41, '{"transfer_no": "TX-000040"}') = '{"credited": false, "go_ahead": false}'
  AND pg_temp.checks(41) ->> 'number' = 'false' AND pg_temp.balance(5) = 26000, 'the same transfer again stops');
-- A number nobody could read holds that shop's next one back.
SELECT pg_temp.send(42, 4);
SELECT public.decide_wallet_topup_request(pg_temp.id(42), false, 'e4000000-0000-4000-8000-000000000002', NULL, 'Not clear');
SELECT public.receipt_read_next();
SELECT pg_temp.save(42, '{"transfer_no": null}');
SELECT pg_temp.send(43, 4);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(43) = '{"credited": false, "go_ahead": true}' AND pg_temp.balance(4) = 1000, 'its own unknown number');
-- So does another shop's approved one, for the same app and amount, until its number is typed.
SELECT public.decide_wallet_topup_request(pg_temp.id(13), true, 'e4000000-0000-4000-8000-000000000002', 25000);
SELECT pg_temp.send(44, 1);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(44) = '{"credited": false, "go_ahead": true}' AND pg_temp.balance(1) = 1000, 'another shop''s unknown number');
INSERT INTO public.wallet_topup_checks AS c (request_id, transfer_no) VALUES (pg_temp.id(13), 'TYPED13')
  ON CONFLICT (request_id) DO UPDATE SET transfer_no = excluded.transfer_no;
SELECT pg_temp.send(45, 1);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(45) ->> 'credited' = 'true' AND pg_temp.balance(1) = 26000, 'known: added again');
-- The same amount given by hand is most likely this very transfer; another amount is not.
SELECT public.admin_topup_wallet('f4000000-0000-4000-8000-000000000005', 30000, 'By hand', 'e4000000-0000-4000-8000-000000000001', 'cash', 'admin_topup:one');
SELECT pg_temp.send(46, 5, 30000);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(46, '{"amount_iqd": 30000}') = '{"credited": false, "go_ahead": true}' AND pg_temp.balance(5) = 56000, 'the same amount by hand');
SELECT pg_temp.send(47, 5);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(47) ->> 'credited' = 'true' AND pg_temp.balance(5) = 81000, 'another amount is added');

-- 8. Twenty wait for a second look: a person decides until one is done.
SELECT pg_temp.send(n, 2) FROM generate_series(101, 118) n;
INSERT INTO public.wallet_topup_reads (request_id, state, transfer_no, credited_at)
SELECT pg_temp.id(n), 'read', 'FULL' || n, now() FROM generate_series(101, 118) n;
SELECT pg_temp.check((public.admin_receipt_reads() ->> 'full')::boolean AND public.receipt_reader_full(), 'twenty wait');
SELECT pg_temp.send(48, 6);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(48) = '{"credited": false, "go_ahead": true}' AND pg_temp.balance(6) = 1000, 'nothing is added while twenty wait');
SELECT public.admin_receipt_second_look(pg_temp.id(45), 'e4000000-0000-4000-8000-000000000002', true);
SELECT pg_temp.check(public.admin_receipt_reads() ->> 'full' = 'false', 'one was looked at');
SELECT pg_temp.send(49, 7);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(49) ->> 'credited' = 'true' AND pg_temp.balance(7) = 26000, 'and it adds again');

-- 9. Who turned it on has left: nothing is added in their name.
UPDATE public.admin_users SET is_active = false WHERE user_id = 'e4000000-0000-4000-8000-000000000001';
SELECT public.admin_receipt_second_look(pg_temp.id(49), 'e4000000-0000-4000-8000-000000000002', true);
SELECT pg_temp.send(36, 7);
SELECT public.receipt_read_next();
SELECT pg_temp.check(pg_temp.save(36) = '{"credited": false, "go_ahead": true}', 'nobody answers for it');

-- 10. No shop near any of it.
SELECT pg_temp.check(NOT has_table_privilege('authenticated', 'public.wallet_topup_reads', 'SELECT')
  AND NOT has_function_privilege('authenticated', 'public.receipt_read_save(uuid, jsonb, text, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.receipt_read_next()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.admin_receipt_second_look(uuid, uuid, boolean, text)', 'EXECUTE'), 'no shop');
SELECT set_config('test.role', 'authenticated', false);
SELECT pg_temp.check(pg_temp.refused('SELECT public.receipt_read_next()') LIKE '%service-role only', 'service role only');

SELECT 'ALL ASSERTIONS PASSED' AS result;
