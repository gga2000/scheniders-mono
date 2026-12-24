-- =============================================================================
-- Grow page (admin app package 6): behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (20261216060300_grow_tools)
--   Access: a merchant login can run none of the page's functions or read its
--     tables; the admin app (service role) can, and a message also needs an
--     active super admin behind it.
--   Own phone first: a message is written to the super admin's own shop
--     first; only he can send that message, within two hours, once.
--   One a day: a second group message the same Baghdad day is refused and
--     says when the next one may go.
--   Who gets it: each open shop's first active owner, as an in-app message
--     the phone and web push ring for; closed and demo shops cannot be picked.
--   The page: paying shops now and four weeks ago, each signup door with its
--     shops, paid share and orders (staff-brought shops as "staff", shops from
--     before the door was kept as "unknown"), and each message's opened count.
--
-- Runs in CI through run.sh: grow-tools.fixture.sql, then the migrations in
-- grow-tools.migrations, then the newest definition of each function in
-- grow-tools.functions.
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or the first failed check.
-- =============================================================================

\set ON_ERROR_STOP 1

BEGIN;

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.check(boolean, text) TO PUBLIC;

-- The error code and message a call raises, or 'ok'.
CREATE FUNCTION pg_temp.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.err(text) TO PUBLIC;

INSERT INTO public.admin_users (user_id, admin_role, is_active, display_name) VALUES
  ('e0000000-0000-4000-8000-000000000001', 'super_admin', true, 'Ali'),
  ('e0000000-0000-4000-8000-000000000002', 'support_staff', true, 'Karrar'),
  ('e0000000-0000-4000-8000-000000000004', 'super_admin', true, 'No shop');

-- A = Ali's own shop. T1 trial, T2 paying (came from an ad), T3 brought by
-- staff and paid once, long ago; T4 cancelled; D the demo store.
INSERT INTO public.tenants (id, display_id, business_name, plan, status, is_demo, signup_source, signup_detail, created_at) VALUES
  ('a2000000-0000-4000-8000-00000000000a', 100, 'A',  'growth',  'active',    false, NULL,  NULL,       now() - interval '90 days'),
  ('a2000000-0000-4000-8000-000000000001', 101, 'T1', 'starter', 'trial',     false, 'direct', NULL,    now() - interval '2 days'),
  ('a2000000-0000-4000-8000-000000000002', 102, 'T2', 'growth',  'active',    false, 'ad',  'facebook', now() - interval '20 days'),
  ('a2000000-0000-4000-8000-000000000003', 103, 'T3', 'starter', 'active',    false, NULL,  NULL,       now() - interval '80 days'),
  ('a2000000-0000-4000-8000-000000000004', 104, 'T4', 'starter', 'cancelled', false, 'ad',  'tiktok',   now() - interval '60 days'),
  ('a2000000-0000-4000-8000-00000000000d', 999, 'D',  'growth',  'active',    true,  NULL,  NULL,       now() - interval '99 days');

INSERT INTO public.leads (converted_tenant_id) VALUES ('a2000000-0000-4000-8000-000000000003');

INSERT INTO public.tenant_members (tenant_id, user_id, role, status, joined_at) VALUES
  ('a2000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-000000000001', 'admin', 'active', now() - interval '90 days'),
  ('a2000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000001', 'admin', 'active', now() - interval '2 days'),
  -- T2: a later owner and a staff member; the first owner gets the message.
  ('a2000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000022', 'admin', 'active', now() - interval '5 days'),
  ('a2000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000002', 'admin', 'active', now() - interval '20 days'),
  ('a2000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000023', 'staff', 'active', now() - interval '25 days');
-- T3 has no owner left: it is skipped.

-- Paid months: T2 now, T3 once long ago, T2 also four weeks ago.
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_at) VALUES
  ('a2000000-0000-4000-8000-000000000002', 'charge', -25000, 0, 'subscription:x', now() - interval '45 days'),
  ('a2000000-0000-4000-8000-000000000002', 'charge', -25000, 0, 'subscription:y', now() - interval '15 days'),
  ('a2000000-0000-4000-8000-000000000003', 'charge', -9000,  0, 'subscription:z', now() - interval '75 days');

INSERT INTO public.orders (tenant_id, status, is_test)
SELECT 'a2000000-0000-4000-8000-000000000002', 'delivered', false FROM generate_series(1, 4);
INSERT INTO public.orders (tenant_id, status, is_test) VALUES
  ('a2000000-0000-4000-8000-000000000002', 'delivered', true),
  ('a2000000-0000-4000-8000-000000000002', 'pending_checkout', false),
  ('a2000000-0000-4000-8000-000000000003', 'new', false);
-- Practice orders from the guide and stock staff took are not sales either.
INSERT INTO public.orders (tenant_id, status, guide_practice, take_kind) VALUES
  ('a2000000-0000-4000-8000-000000000002', 'new', true, NULL),
  ('a2000000-0000-4000-8000-000000000002', 'completed', NULL, 'gift');

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
SELECT set_config('test.role', 'authenticated', true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check(pg_temp.err('SELECT public.admin_grow_board()') LIKE '42501%', 'merchant cannot read the Grow page');
SELECT pg_temp.check(pg_temp.err($q$SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000001', 'hi', 'trials', 'Trials', ARRAY['a2000000-0000-4000-8000-000000000001']::uuid[])$q$) LIKE '42501%',
  'merchant cannot write a group message');
SELECT pg_temp.check(pg_temp.err($q$SELECT public.admin_shop_message_send('e0000000-0000-4000-8000-000000000001', 1)$q$) LIKE '42501%',
  'merchant cannot send a group message');
SELECT pg_temp.check(pg_temp.err('SELECT 1 FROM public.shop_messages') LIKE '42501%', 'merchant cannot read the messages');
SELECT pg_temp.check(pg_temp.err('SELECT 1 FROM public.shop_message_recipients') LIKE '42501%', 'merchant cannot read who got them');
RESET ROLE;
SELECT set_config('test.role', 'service_role', true);
SET LOCAL ROLE service_role;
SELECT pg_temp.check(public.push_rings('fermi.message', 'support', 'Fermi', '{}'::jsonb, NULL), 'a group message rings the web push');
SELECT pg_temp.check(public.shop_message_owner('a2000000-0000-4000-8000-000000000002') = 'f2000000-0000-4000-8000-000000000002', 'a shop''s first owner gets its messages');
SELECT pg_temp.check(public.shop_message_owner('a2000000-0000-4000-8000-000000000003') IS NULL, 'a shop with no owner gets none');


-- ---------------------------------------------------------------------------
-- Own phone first
-- ---------------------------------------------------------------------------
SELECT pg_temp.check(pg_temp.err($q$SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000002', 'hi', 'trials', 'Trials', ARRAY['a2000000-0000-4000-8000-000000000001']::uuid[])$q$) LIKE '%not_super_admin%',
  'support staff cannot write one');
SELECT pg_temp.check(pg_temp.err($q$SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000001', '   ', 'trials', 'Trials', ARRAY['a2000000-0000-4000-8000-000000000001']::uuid[])$q$) LIKE '%body_length%',
  'empty words are refused');
SELECT pg_temp.check(pg_temp.err($q$SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000001', repeat('x', 301), 'trials', 'Trials', ARRAY['a2000000-0000-4000-8000-000000000001']::uuid[])$q$) LIKE '%body_length%',
  'over 300 letters is refused');
SELECT pg_temp.check(pg_temp.err($q$SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000001', 'hi', 'x', 'X', '{}'::uuid[])$q$) LIKE '%no_shops%',
  'no shops is refused');
SELECT pg_temp.check(pg_temp.err($q$SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000001', 'hi', 'x', 'X', ARRAY['a2000000-0000-4000-8000-000000000004']::uuid[])$q$) LIKE '%shop_not_open%',
  'a cancelled shop cannot be picked');
SELECT pg_temp.check(pg_temp.err($q$SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000001', 'hi', 'x', 'X', ARRAY['a2000000-0000-4000-8000-00000000000d']::uuid[])$q$) LIKE '%shop_not_open%',
  'the demo store cannot be picked');
SELECT pg_temp.check(pg_temp.err($q$SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000004', 'hi', 'x', 'X', ARRAY['a2000000-0000-4000-8000-000000000001']::uuid[])$q$) LIKE '%no_own_shop%',
  'a super admin with no shop of his own has no phone to try it on');
SELECT pg_temp.check((SELECT count(*) FROM public.shop_messages) = 0 AND (SELECT count(*) FROM public.notifications) = 0,
  'refused tries leave nothing behind');

CREATE TEMP TABLE r AS
SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000001', '  New: plans page  ', 'pick', 'Picked shops',
       ARRAY['a2000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000002',
             'a2000000-0000-4000-8000-000000000003', 'a2000000-0000-4000-8000-000000000001']::uuid[]) AS j;
SELECT pg_temp.check((SELECT (j->>'shops')::int = 3 AND (j->>'owners')::int = 2 FROM r), 'three shops picked, two have an owner');
SELECT pg_temp.check((SELECT j->'test_shop'->>'name' = 'A' FROM r), 'the try goes to Ali''s own shop');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.notifications n
                       WHERE n.tenant_id = 'a2000000-0000-4000-8000-00000000000a'
                         AND n.recipient_id = 'e0000000-0000-4000-8000-000000000001'
                         AND n.type = 'fermi.message' AND n.audience = 'user'
                         AND n.entity_label = 'New: plans page' AND n.payload->>'preview' = 'New: plans page'),
  'Ali gets the words, trimmed, in his own shop');
SELECT pg_temp.check((SELECT count(*) FROM public.notifications) = 1, 'nobody else got anything yet');

SELECT pg_temp.check(pg_temp.err(format('SELECT public.admin_shop_message_send(%L, %s)', 'e0000000-0000-4000-8000-000000000004', (SELECT j->>'id' FROM r))) LIKE '%not_your_test%',
  'another super admin cannot send what Ali tried');

CREATE TEMP TABLE s AS SELECT public.admin_shop_message_send('e0000000-0000-4000-8000-000000000001', (SELECT (j->>'id')::bigint FROM r)) AS j;
SELECT pg_temp.check((SELECT (j->>'reached')::int = 2 AND (j->>'skipped')::int = 1 FROM s), 'sent to two owners, T3 skipped');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.notifications WHERE recipient_id = 'f2000000-0000-4000-8000-000000000001'
                        AND tenant_id = 'a2000000-0000-4000-8000-000000000001'), 'the trial shop''s owner got it');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.notifications WHERE recipient_id = 'f2000000-0000-4000-8000-000000000002'), 'T2''s first owner got it');
SELECT pg_temp.check((SELECT count(*) = 0 FROM public.notifications WHERE recipient_id IN
                        ('f2000000-0000-4000-8000-000000000022', 'f2000000-0000-4000-8000-000000000023')), 'the later owner and the staff member did not');
SELECT pg_temp.check((SELECT count(*) = 2 FROM public.shop_message_recipients), 'who got it is kept');
SELECT pg_temp.check((SELECT sent_at IS NOT NULL AND shops_reached = 2 AND sent_by = 'e0000000-0000-4000-8000-000000000001'
                        FROM public.shop_messages WHERE id = (SELECT (j->>'id')::bigint FROM r)), 'the message is marked sent');
SELECT pg_temp.check(pg_temp.err(format('SELECT public.admin_shop_message_send(%L, %s)', 'e0000000-0000-4000-8000-000000000001', (SELECT j->>'id' FROM r))) LIKE '%already_sent%',
  'it cannot go twice');

-- ---------------------------------------------------------------------------
-- One a day, and a try goes stale
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE r2 AS
SELECT public.admin_shop_message_test('e0000000-0000-4000-8000-000000000001', 'Second', 'trials', 'Trials',
       ARRAY['a2000000-0000-4000-8000-000000000001']::uuid[]) AS j;
SELECT pg_temp.check(pg_temp.err(format('SELECT public.admin_shop_message_send(%L, %s)', 'e0000000-0000-4000-8000-000000000001', (SELECT j->>'id' FROM r2))) LIKE '%one_a_day%',
  'a second group message the same day is refused');
SELECT pg_temp.check(public.shop_message_next_at(now()) =
        (((now() AT TIME ZONE 'Asia/Baghdad')::date + 1)::timestamp AT TIME ZONE 'Asia/Baghdad'),
  'the next one may go at Baghdad midnight');
UPDATE public.shop_messages SET sent_at = sent_at - interval '1 day' WHERE sent_at IS NOT NULL;
UPDATE public.shop_messages SET tested_at = now() - interval '3 hours' WHERE id = (SELECT (j->>'id')::bigint FROM r2);
SELECT pg_temp.check(pg_temp.err(format('SELECT public.admin_shop_message_send(%L, %s)', 'e0000000-0000-4000-8000-000000000001', (SELECT j->>'id' FROM r2))) LIKE '%test_too_old%',
  'a try older than two hours must be done again');
SELECT pg_temp.check(public.shop_message_next_at(now()) = now(), 'a day later a message may go');

-- ---------------------------------------------------------------------------
-- The page
-- ---------------------------------------------------------------------------
-- T1's owner opened it; T2's owner marked everything read.
INSERT INTO public.notification_user_state (notification_id, user_id, read_at)
SELECT n.id, n.recipient_id, now() FROM public.notifications n WHERE n.recipient_id = 'f2000000-0000-4000-8000-000000000001';

UPDATE public.tenants SET store_config_rev = 3 WHERE business_name = 'T1';
CREATE TEMP TABLE b AS SELECT public.admin_grow_board() AS j;
SELECT pg_temp.check((SELECT bool_and((x->>'published')::boolean = (x->>'name' = 'T1')) FROM b, jsonb_array_elements(j->'shops') x), 'only T1 published its store');
SELECT pg_temp.check((SELECT x->>'orders' FROM b, jsonb_array_elements(j->'shops') x WHERE x->>'name' = 'T1') = '0', 'T1 has no order yet');
SELECT pg_temp.check((SELECT x->>'orders' FROM b, jsonb_array_elements(j->'shops') x WHERE x->>'name' = 'T2') = '4', 'T2 shows its 4 real orders, not the test, unfinished, practice or taken-stock ones');
SELECT pg_temp.check((SELECT (j->>'paying_now')::int = 1 AND (j->>'paying_4w_ago')::int = 1 FROM b), 'one shop pays now, one paid four weeks ago');
SELECT pg_temp.check((SELECT jsonb_array_length(j->'shops') = 4 FROM b), 'the open shops: A, T1, T2, T3');
SELECT pg_temp.check((SELECT bool_and((x->>'paying')::boolean = (x->>'name' = 'T2')) FROM b, jsonb_array_elements(j->'shops') x), 'only T2 is paying');
SELECT pg_temp.check((SELECT (x->>'has_owner')::boolean = false FROM b, jsonb_array_elements(j->'shops') x WHERE x->>'name' = 'T3'), 'T3 shows it has no owner');
SELECT pg_temp.check((SELECT x->>'shops' = '2' AND x->>'paid' = '1' AND x->>'orders' = '4' AND x->'details'->0->>'detail' = 'facebook'
                        FROM b, jsonb_array_elements(j->'doors') x WHERE x->>'door' = 'ad'), 'ads: T2 and T4, one paid, four real orders, mostly facebook');
SELECT pg_temp.check((SELECT x->>'shops' = '1' AND x->>'paid' = '1' AND x->>'orders' = '1'
                        FROM b, jsonb_array_elements(j->'doors') x WHERE x->>'door' = 'staff'), 'staff brought T3, which paid once');
SELECT pg_temp.check((SELECT x->>'shops' = '1' FROM b, jsonb_array_elements(j->'doors') x WHERE x->>'door' = 'unknown'), 'A is from before the door was kept');
SELECT pg_temp.check((SELECT x->>'shops' = '1' FROM b, jsonb_array_elements(j->'doors') x WHERE x->>'door' = 'direct'), 'T1 came direct');
SELECT pg_temp.check((SELECT NOT EXISTS (SELECT 1 FROM jsonb_array_elements(j->'doors') x WHERE x->>'door' IS NULL) FROM b), 'the demo store is in no door');
SELECT pg_temp.check((SELECT j->'messages'->1->>'opened' = '1' AND j->'messages'->1->>'reached' = '2' AND j->'messages'->1->>'by' = 'Ali' FROM b),
  'the sent message: two got it, one opened');
SELECT pg_temp.check((SELECT j->'messages'->0->>'sent_at' IS NULL FROM b), 'the newest, never sent, shows as a try');

INSERT INTO public.notification_feed_state (user_id, read_before) VALUES ('f2000000-0000-4000-8000-000000000002', now() + interval '1 minute');
SELECT pg_temp.check((SELECT public.admin_grow_board()->'messages'->1->>'opened' = '2'), 'marking all read counts as opened');

-- Delivering by hand (the send uses this for each owner).
SELECT pg_temp.check(public.shop_message_deliver(1, 'a2000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000001', 'Hand') IS NOT NULL,
  'one message to one person');

SELECT 'ALL ASSERTIONS PASSED' AS result;
ROLLBACK;
