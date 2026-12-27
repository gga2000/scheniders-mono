-- Behaviour test for the staff money desk (q1-q6, n1, n2, r1:
-- 20261129230113_money_desk_receipts_and_needs_money), run against the newest
-- definitions in packages/supabase/migrations (see run.sh). Every check raises
-- on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   only the service role runs the desk, and the two staff tables (who is
--   checking a receipt, the team's notes) are closed to the browser;
--   staff claim a receipt ("I'll check it"); claiming again is a repeat; a
--   receipt someone else holds is refused unless taken over; a decided or
--   unknown receipt cannot be claimed;
--   a note is 1 to 500 characters on a receipt that exists;
--   the transfer number is cleaned (Arabic and Persian digits, spaces, hidden
--   marks, dashes) and refused when it is not 4 to 40 letters and digits;
--   any other receipt with the same number, in any shop and decided or not,
--   is listed as a repeat;
--   the receipt queue carries the owner's phone, the claim, the number, its
--   repeats and the notes, and everything it carried before;
--   a new receipt alerts staff phones inside support hours (9 AM to 12 AM
--   Baghdad) and marks it; outside them, with nobody to alert, with no sender
--   set up, or when the push cannot be queued, the shop's insert still goes
--   through and the receipt stays unmarked;
--   every 5 minutes, inside support hours, one push names how many receipts
--   still wait unheard, and marks them; nothing before 9, nothing twice;
--   shops needing money: locked, in debt, renewing short (trials too), about
--   two days from empty, most urgent first; never the demo store, a lead's
--   store or the internal plan; a paused, on-hold or cancelled shop only when
--   its wallet is below zero, and then for the debt alone;
--   a trial ends on its own trial date, with or without a subscription row;
--   a locked shop with renewal off says so;
--   money in for one Baghdad day: by how it came and by staff person, gifts,
--   refusals and credit above receipts, midnight to midnight in Baghdad; Qi
--   card test payments taken back are not money in;
--   a press of Add note writes one note however often it is sent;
--   with two staff at once, a claim or a transfer number never blocks a new
--   note or the sweep's mark on that receipt (no deadlock), and a decision
--   still waits for the claim.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- One receipt's row in the staff queue.
CREATE FUNCTION pg_temp.queued(p_id uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT x FROM jsonb_array_elements(public.admin_topup_queue()->'requests') x WHERE x->>'id' = p_id::text;
$$;
CREATE FUNCTION pg_temp.pushes() RETURNS bigint LANGUAGE sql AS $$ SELECT count(*) FROM net.sent $$;
CREATE FUNCTION pg_temp.alerted(p_id uuid) RETURNS boolean LANGUAGE sql AS $$
  SELECT EXISTS (SELECT 1 FROM public.wallet_topup_checks WHERE request_id = p_id AND alerted_at IS NOT NULL);
$$;
-- A receipt sent at a given time.
CREATE FUNCTION pg_temp.receipt(p_id uuid, p_tenant uuid, p_amount integer, p_method text, p_at timestamptz) RETURNS void
LANGUAGE sql AS $$
  INSERT INTO public.wallet_topup_requests (id, tenant_id, requested_by, amount_iqd, method, receipt_path, created_at)
  VALUES (p_id, p_tenant, 'e3000000-0000-4000-8000-0000000000a1', p_amount, p_method,
          p_tenant::text || '/' || p_id::text || '.jpg', p_at);
$$;

INSERT INTO public.plan_limits (plan, base_price_iqd, order_price_iqd, trial_order_cap, lock_order_allowance, extra_member_price_iqd) VALUES
  ('starter', 9000, 55, 0, 50, NULL),
  ('growth', 25000, 55, 0, 50, 5000),
  ('internal', 0, 0, 0, 50, NULL);

-- Staff: S1 Ali (super admin, phone), S2 Sara (support, phone), S3 (support,
-- inactive, phone), S4 (super admin, no phone). M is a shop owner.
INSERT INTO auth.users (id) VALUES
  ('e3000000-0000-4000-8000-000000000001'), ('e3000000-0000-4000-8000-000000000002'),
  ('e3000000-0000-4000-8000-000000000003'), ('e3000000-0000-4000-8000-000000000004'),
  ('e3000000-0000-4000-8000-0000000000a1');
-- In admin_users from the start: approving a receipt takes the staff member
-- from here (20261130031531).
INSERT INTO public.admin_users (user_id, admin_role, is_active, email) VALUES
  ('e3000000-0000-4000-8000-000000000001', 'super_admin', true, 'ali@example.test'),
  ('e3000000-0000-4000-8000-000000000002', 'support_staff', true, 'sara@example.test'),
  ('e3000000-0000-4000-8000-000000000003', 'support_staff', false, 'gone@example.test'),
  ('e3000000-0000-4000-8000-000000000004', 'super_admin', true, NULL);

-- A and B send receipts. 411-422 need money (or nearly); 430-432 never count;
-- 433-437 are paused, on hold or closed: listed only for a wallet below zero.
INSERT INTO public.tenants (id, display_id, business_name, plan, status, trial_ends_at, contact_phone, is_demo, is_prospect, restrictions) VALUES
  ('f3000000-0000-4000-8000-000000000401', 401, 'Shop A', 'starter', 'active', now() - interval '60 days', '07701234567', false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000402', 402, 'Shop B', 'growth', 'active', now() - interval '60 days', '07801234567', false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000411', 411, 'Trial ended', 'starter', 'trial', now() - interval '2 days', '07711111111', false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000412', 412, 'Month unpaid', 'starter', 'active', now() - interval '60 days', '07712222222', false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000413', 413, 'Deep debt', 'starter', 'active', now() - interval '60 days', '07713333333', false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000414', 414, 'Small debt', 'starter', 'active', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000415', 415, 'Renews short', 'starter', 'active', now() - interval '60 days', '07715555555', false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000416', 416, 'Trial ends short', 'growth', 'trial', now() + interval '1 day', '07716666666', false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000417', 417, 'Renewal off', 'starter', 'active', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000418', 418, 'Renews covered', 'starter', 'active', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000419', 419, 'Renews later', 'starter', 'active', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000420', 420, 'Two days left', 'starter', 'active', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000421', 421, 'Half a day left', 'starter', 'active', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000422', 422, 'Five days left', 'starter', 'active', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000430', 430, 'Demo store', 'growth', 'trial', now() - interval '2 days', NULL, true, false, '{}'),
  ('f3000000-0000-4000-8000-000000000431', 431, 'Lead store', 'starter', 'trial', now() - interval '2 days', NULL, false, true, '{}'),
  ('f3000000-0000-4000-8000-000000000432', 432, 'Ali''s own', 'internal', 'active', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000433', 433, 'Paused', 'starter', 'limited', now() - interval '60 days', NULL, false, false, '{"status_before": "active"}'),
  ('f3000000-0000-4000-8000-000000000434', 434, 'On hold', 'starter', 'suspended', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000435', 435, 'Closed', 'starter', 'cancelled', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000436', 436, 'On hold, wallet fine', 'starter', 'suspended', now() - interval '60 days', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000437', 437, 'Closed, wallet zero', 'starter', 'cancelled', now() - interval '60 days', NULL, false, false, '{}');
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, auto_renew) VALUES
  ('f3000000-0000-4000-8000-000000000401', 'starter', 'active', now() - interval '10 days', now() + interval '20 days', true),
  ('f3000000-0000-4000-8000-000000000411', 'starter', 'trialing', now() - interval '16 days', now() - interval '2 days', true),
  ('f3000000-0000-4000-8000-000000000412', 'starter', 'past_due', now() - interval '31 days', now() - interval '1 day', true),
  ('f3000000-0000-4000-8000-000000000413', 'starter', 'active', now() - interval '10 days', now() + interval '20 days', true),
  ('f3000000-0000-4000-8000-000000000414', 'starter', 'active', now() - interval '10 days', now() + interval '20 days', true),
  ('f3000000-0000-4000-8000-000000000415', 'starter', 'active', now() - interval '28 days', now() + interval '2 days', true),
  ('f3000000-0000-4000-8000-000000000416', 'growth', 'trialing', now() - interval '13 days', now() + interval '1 day', true),
  ('f3000000-0000-4000-8000-000000000417', 'starter', 'active', now() - interval '28 days', now() + interval '2 days', false),
  ('f3000000-0000-4000-8000-000000000418', 'starter', 'active', now() - interval '28 days', now() + interval '2 days', true),
  ('f3000000-0000-4000-8000-000000000419', 'starter', 'active', now() - interval '20 days', now() + interval '10 days', true),
  ('f3000000-0000-4000-8000-000000000420', 'starter', 'active', now() - interval '10 days', now() + interval '20 days', true),
  ('f3000000-0000-4000-8000-000000000421', 'starter', 'active', now() - interval '10 days', now() + interval '20 days', true),
  ('f3000000-0000-4000-8000-000000000422', 'starter', 'active', now() - interval '10 days', now() + interval '20 days', true),
  ('f3000000-0000-4000-8000-000000000430', 'growth', 'trialing', now() - interval '16 days', now() - interval '2 days', true),
  ('f3000000-0000-4000-8000-000000000431', 'starter', 'trialing', now() - interval '16 days', now() - interval '2 days', true),
  ('f3000000-0000-4000-8000-000000000433', 'starter', 'active', now() - interval '10 days', now() + interval '1 day', true),
  ('f3000000-0000-4000-8000-000000000434', 'starter', 'past_due', now() - interval '31 days', now() - interval '1 day', true),
  ('f3000000-0000-4000-8000-000000000435', 'starter', 'active', now() - interval '28 days', now() + interval '1 day', true),
  ('f3000000-0000-4000-8000-000000000436', 'starter', 'active', now() - interval '28 days', now() + interval '1 day', true),
  ('f3000000-0000-4000-8000-000000000437', 'starter', 'active', now() - interval '28 days', now() + interval '1 day', true);
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('f3000000-0000-4000-8000-000000000401', 50000), ('f3000000-0000-4000-8000-000000000402', 10000),
  ('f3000000-0000-4000-8000-000000000411', 0), ('f3000000-0000-4000-8000-000000000412', -3000),
  ('f3000000-0000-4000-8000-000000000413', -5000), ('f3000000-0000-4000-8000-000000000414', -1000),
  ('f3000000-0000-4000-8000-000000000415', 4000), ('f3000000-0000-4000-8000-000000000416', 0),
  ('f3000000-0000-4000-8000-000000000417', 0), ('f3000000-0000-4000-8000-000000000418', 9000),
  ('f3000000-0000-4000-8000-000000000419', 0), ('f3000000-0000-4000-8000-000000000420', 1000),
  ('f3000000-0000-4000-8000-000000000421', 500), ('f3000000-0000-4000-8000-000000000422', 5000),
  ('f3000000-0000-4000-8000-000000000430', -900), ('f3000000-0000-4000-8000-000000000431', -900),
  ('f3000000-0000-4000-8000-000000000432', -100), ('f3000000-0000-4000-8000-000000000433', -2000),
  ('f3000000-0000-4000-8000-000000000434', -2000), ('f3000000-0000-4000-8000-000000000435', -2000),
  ('f3000000-0000-4000-8000-000000000436', 0), ('f3000000-0000-4000-8000-000000000437', 0);

-- ---------------------------------------------------------------------------
-- 0. Only the service role, and the staff tables are closed to the browser.
DO $$
DECLARE
  fn text;
  tbl text;
  priv text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
      'public.admin_topup_claim(uuid, uuid, text, boolean)',
      'public.admin_topup_add_note(uuid, uuid, text, text, uuid)',
      'public.admin_topup_set_transfer_no(uuid, uuid, text)',
      'public.topup_transfer_no_clean(text)',
      'public.topup_transfer_no_repeats(uuid, text)',
      'public.admin_topup_queue()',
      'public.topup_alert_recipients()',
      'public.topup_alert_waiting(timestamptz)',
      'public.admin_shops_needing_money(timestamptz)',
      'public.admin_money_in_day(date)',
      'public.admin_money_close(date)',
      'public.admin_money_close_save(uuid, date, bigint, bigint, text)'] LOOP
    PERFORM pg_temp.check(NOT has_function_privilege('anon', fn, 'EXECUTE'), 'anon runs ' || fn);
    PERFORM pg_temp.check(NOT has_function_privilege('authenticated', fn, 'EXECUTE'), 'authenticated runs ' || fn);
    PERFORM pg_temp.check(has_function_privilege('service_role', fn, 'EXECUTE'), 'the service role cannot run ' || fn);
  END LOOP;
  PERFORM pg_temp.check(NOT has_function_privilege('anon', 'public.topup_notify_staff()', 'EXECUTE')
                        AND NOT has_function_privilege('authenticated', 'public.topup_notify_staff()', 'EXECUTE'),
    'the browser runs the alert trigger''s function');

  FOREACH tbl IN ARRAY ARRAY['public.wallet_topup_checks', 'public.wallet_topup_notes'] LOOP
    PERFORM pg_temp.check((SELECT relrowsecurity FROM pg_class WHERE oid = tbl::regclass), tbl || ' has no row level security');
    FOREACH priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
      PERFORM pg_temp.check(NOT has_table_privilege('anon', tbl, priv), 'anon holds ' || priv || ' on ' || tbl);
      PERFORM pg_temp.check(NOT has_table_privilege('authenticated', tbl, priv), 'authenticated holds ' || priv || ' on ' || tbl);
    END LOOP;
    FOREACH priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE'] LOOP
      PERFORM pg_temp.check(has_table_privilege('service_role', tbl, priv), 'the service role lacks ' || priv || ' on ' || tbl);
    END LOOP;
  END LOOP;

  PERFORM pg_temp.check(EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'topup-alert-waiting' AND schedule = '*/5 * * * *'
                                   AND command = 'SELECT public.topup_alert_waiting()'), 'the sweep runs every 5 minutes');

  PERFORM set_config('test.role', 'authenticated', true);
  BEGIN
    PERFORM public.admin_topup_claim(gen_random_uuid(), 'e3000000-0000-4000-8000-000000000001', 'Ali');
    RAISE EXCEPTION 'FAIL a merchant claimed a receipt';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_topup_add_note(gen_random_uuid(), 'e3000000-0000-4000-8000-000000000001', 'Ali', 'x', gen_random_uuid());
    RAISE EXCEPTION 'FAIL a merchant wrote a staff note';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_topup_set_transfer_no(gen_random_uuid(), 'e3000000-0000-4000-8000-000000000001', '123456');
    RAISE EXCEPTION 'FAIL a merchant typed a transfer number';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_shops_needing_money();
    RAISE EXCEPTION 'FAIL a merchant read the shops that need money';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_money_in_day();
    RAISE EXCEPTION 'FAIL a merchant read the day''s money';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('test.role', '', true);
END $$;

-- ---------------------------------------------------------------------------
-- 1. Three receipts: Q1 and Q3 from Shop A, Q2 from Shop B. Nothing set up to
--    push yet.
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000401', 25000, 'qi_card', now() - interval '40 minutes');
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000002', 'f3000000-0000-4000-8000-000000000402', 10000, 'zain_cash', now() - interval '30 minutes');
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000003', 'f3000000-0000-4000-8000-000000000401', 15000, 'qi_card', now() - interval '20 minutes');
UPDATE public.wallet_topup_requests SET receipt_sha256 = repeat('b', 64) WHERE id = 'd3000000-0000-4000-8000-000000000001';

DO $$
DECLARE
  q jsonb := pg_temp.queued('d3000000-0000-4000-8000-000000000001');
  keys text[];
BEGIN
  SELECT array_agg(k ORDER BY k) INTO keys FROM jsonb_object_keys(q) k;
  PERFORM pg_temp.check(keys = ARRAY['amount_iqd', 'balance_iqd', 'billing', 'business_name', 'claimed_at', 'claimed_by', 'claimed_name',
                                     'contact_phone', 'created_at', 'display_id', 'id', 'method', 'notes', 'receipt_path',
                                     'same_amount_recent', 'same_file', 'tenant_id', 'tenant_status', 'transfer_no',
                                     'transfer_no_repeats'],
    'the queue row carries what it did and the desk''s fields: ' || keys::text);
  PERFORM pg_temp.check(q->>'tenant_id' = 'f3000000-0000-4000-8000-000000000401' AND (q->>'display_id')::int = 401
                        AND q->>'business_name' = 'Shop A' AND q->>'tenant_status' = 'active'
                        AND (q->>'amount_iqd')::int = 25000 AND q->>'method' = 'qi_card'
                        AND (q->>'balance_iqd')::int = 50000 AND (q->'billing'->>'locked')::boolean IS FALSE
                        AND q->'same_file' = '[]'::jsonb AND (q->>'same_amount_recent')::int = 0,
    'what the queue carried before is unchanged: ' || q::text);
  PERFORM pg_temp.check(q->>'contact_phone' = '07701234567' AND q->'claimed_by' = 'null'::jsonb AND q->'claimed_name' = 'null'::jsonb
                        AND q->'transfer_no' = 'null'::jsonb AND q->'transfer_no_repeats' = '[]'::jsonb AND q->'notes' = '[]'::jsonb,
    'a fresh receipt: the owner''s phone, nobody on it, no number, no notes: ' || q::text);
  PERFORM pg_temp.check((public.admin_topup_queue()->'requests'->0->>'id') = 'd3000000-0000-4000-8000-000000000001',
    'the queue is still oldest first');
  PERFORM pg_temp.check(NOT EXISTS (SELECT 1 FROM public.wallet_topup_checks), 'a receipt with no sender set up was marked');
END $$;

-- ---------------------------------------------------------------------------
-- 1b. The staff member comes from admin_users (security audit round 4, MD-02):
--     a claim, a note and a transfer number from an id that is no staff
--     member, or one removed since, are refused before the receipt is read,
--     and write nothing.
DO $$
DECLARE
  q1 uuid := 'd3000000-0000-4000-8000-000000000001';
  gone uuid := 'e3000000-0000-4000-8000-000000000003';
  stranger uuid := 'e3000000-0000-4000-8000-0000000000a1';
  who uuid;
  checks bigint := (SELECT count(*) FROM public.wallet_topup_checks);
  notes bigint := (SELECT count(*) FROM public.wallet_topup_notes);
BEGIN
  FOREACH who IN ARRAY ARRAY[gone, stranger, gen_random_uuid()] LOOP
    BEGIN
      PERFORM public.admin_topup_claim(q1, who, 'Someone');
      RAISE EXCEPTION 'FAIL % claimed a receipt', who;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.admin_topup_add_note(q1, who, 'Someone', 'Looks fine', gen_random_uuid());
      RAISE EXCEPTION 'FAIL % wrote a staff note', who;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.admin_topup_set_transfer_no(q1, who, 'ABC12345');
      RAISE EXCEPTION 'FAIL % typed a transfer number', who;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
  PERFORM pg_temp.check((SELECT count(*) FROM public.wallet_topup_checks) = checks
    AND (SELECT count(*) FROM public.wallet_topup_notes) = notes, 'refused staff steps wrote rows');
END $$;

-- ---------------------------------------------------------------------------
-- 2. "I'll check it".
DO $$
DECLARE
  q1 uuid := 'd3000000-0000-4000-8000-000000000001';
  ali uuid := 'e3000000-0000-4000-8000-000000000001';
  sara uuid := 'e3000000-0000-4000-8000-000000000002';
  res jsonb;
  c public.wallet_topup_checks%ROWTYPE;
BEGIN
  res := public.admin_topup_claim(q1, sara, '  Sara  ');
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->>'claimed_name' = 'Sara' AND res->'previous_name' = 'null'::jsonb
                        AND res->>'claimed_at' IS NOT NULL, 'Sara claims Q1: ' || res::text);
  SELECT * INTO c FROM public.wallet_topup_checks WHERE request_id = q1;
  PERFORM pg_temp.check(c.claimed_by = sara AND c.claimed_name = 'Sara' AND c.claimed_at IS NOT NULL, 'the claim is kept');

  res := public.admin_topup_claim(q1, sara, 'Sara');
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->>'repeat' = 'true' AND res->>'claimed_name' = 'Sara',
    'claiming again is a repeat: ' || res::text);

  res := public.admin_topup_claim(q1, ali, 'Ali');
  PERFORM pg_temp.check(res->>'success' = 'false' AND res->>'error' = 'claimed' AND res->>'claimed_name' = 'Sara'
                        AND res->>'claimed_at' IS NOT NULL, 'someone else''s receipt is refused, with who holds it: ' || res::text);
  PERFORM pg_temp.check((SELECT claimed_by FROM public.wallet_topup_checks WHERE request_id = q1) = sara, 'a refused claim moved it');

  res := public.admin_topup_claim(q1, ali, 'Ali', true);
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->>'claimed_name' = 'Ali' AND res->>'previous_name' = 'Sara',
    'Ali takes it over from Sara: ' || res::text);
  PERFORM pg_temp.check((SELECT claimed_by FROM public.wallet_topup_checks WHERE request_id = q1) = ali, 'the take-over is kept');

  res := public.admin_topup_claim('d3000000-0000-4000-8000-0000000000ff', ali, 'Ali');
  PERFORM pg_temp.check(res->>'error' = 'not_found', 'an unknown receipt: ' || res::text);
  res := public.admin_topup_claim((SELECT id FROM public.wallet_topup_requests WHERE receipt_path LIKE '%000000000001.jpg'
                                    AND tenant_id = '30000000-0000-4000-8000-0000000000a0'), ali, 'Ali');
  PERFORM pg_temp.check(res->>'error' = 'already_decided', 'a decided receipt: ' || res::text);

  BEGIN
    PERFORM public.admin_topup_claim(q1, ali, '   ');
    RAISE EXCEPTION 'FAIL a claim with no name';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_topup_claim(q1, ali, repeat('a', 121));
    RAISE EXCEPTION 'FAIL a claim with a 121-character name';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_topup_claim(q1, NULL, 'Ali');
    RAISE EXCEPTION 'FAIL a claim by nobody';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Team notes. Each press of Add note sends its own browser id.
DO $$
DECLARE
  q1 uuid := 'd3000000-0000-4000-8000-000000000001';
  q2 uuid := 'd3000000-0000-4000-8000-000000000002';
  ali uuid := 'e3000000-0000-4000-8000-000000000001';
  sara uuid := 'e3000000-0000-4000-8000-000000000002';
  press uuid := 'c3000000-0000-4000-8000-000000000001';
  res jsonb;
  again jsonb;
BEGIN
  res := public.admin_topup_add_note(q1, sara, 'Sara', '  Called the shop, the photo is cut off  ', press);
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->>'repeat' = 'false'
                        AND res->'note'->>'body' = 'Called the shop, the photo is cut off'
                        AND res->'note'->>'admin_name' = 'Sara' AND res->'note'->>'id' IS NOT NULL
                        AND res->'note'->>'created_at' IS NOT NULL, 'a note: ' || res::text);
  -- The same press again (a double click, a retry after a lost answer).
  again := public.admin_topup_add_note(q1, sara, 'Sara', '  Called the shop, the photo is cut off  ', press);
  PERFORM pg_temp.check(again->>'success' = 'true' AND again->>'repeat' = 'true' AND again->'note' = res->'note',
    'the same press is the same note: ' || again::text);
  -- Its id sent for another receipt, or by someone else, is not that press.
  again := public.admin_topup_add_note(q2, sara, 'Sara', 'Called the shop, the photo is cut off', press);
  PERFORM pg_temp.check(again->>'error' = 'request_reused', 'a press''s id on another receipt: ' || again::text);
  again := public.admin_topup_add_note(q1, ali, 'Ali', 'Called the shop, the photo is cut off', press);
  PERFORM pg_temp.check(again->>'error' = 'request_reused', 'a press''s id from someone else: ' || again::text);
  BEGIN
    PERFORM public.admin_topup_add_note(q1, sara, 'Sara', 'Hello', NULL);
    RAISE EXCEPTION 'FAIL a note with no browser id';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  res := public.admin_topup_add_note(q1, sara, 'Sara', repeat('x', 500), gen_random_uuid());
  PERFORM pg_temp.check(res->>'success' = 'true', 'a 500-character note');
  res := public.admin_topup_add_note(q1, sara, 'Sara', repeat('x', 501), gen_random_uuid());
  PERFORM pg_temp.check(res->>'error' = 'bad_note', 'a 501-character note: ' || res::text);
  res := public.admin_topup_add_note(q1, sara, 'Sara', '   ', gen_random_uuid());
  PERFORM pg_temp.check(res->>'error' = 'bad_note', 'an empty note: ' || res::text);
  res := public.admin_topup_add_note(q1, sara, 'Sara', NULL, gen_random_uuid());
  PERFORM pg_temp.check(res->>'error' = 'bad_note', 'no note: ' || res::text);
  res := public.admin_topup_add_note('d3000000-0000-4000-8000-0000000000ff', sara, 'Sara', 'Hello', gen_random_uuid());
  PERFORM pg_temp.check(res->>'error' = 'not_found', 'a note on an unknown receipt: ' || res::text);
  BEGIN
    PERFORM public.admin_topup_add_note(q1, sara, '', 'Hello', gen_random_uuid());
    RAISE EXCEPTION 'FAIL a note with no name';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  PERFORM pg_temp.check((SELECT count(*) FROM public.wallet_topup_notes WHERE request_id = q1) = 2
                        AND NOT EXISTS (SELECT 1 FROM public.wallet_topup_notes WHERE request_id = q2),
    'only the good notes are kept, each once');
END $$;

-- ---------------------------------------------------------------------------
-- 4. The transfer number.
SELECT pg_temp.check(public.topup_transfer_no_clean('١٢٣ ٤٥٦-٧٨٩٠') = '1234567890', 'Arabic digits, spaces and a dash');
SELECT pg_temp.check(public.topup_transfer_no_clean('۱۲۳۴.۵۶/7_8#9') = '123456789', 'Persian digits, dots, slashes, underscores and #');
SELECT pg_temp.check(public.topup_transfer_no_clean(chr(8207) || '12' || chr(160) || '34' || chr(8239) || '56' || chr(1564) || chr(8297)) = '123456',
  'hidden direction marks and no-break spaces from a copied number');
SELECT pg_temp.check(public.topup_transfer_no_clean(E' ab12\tcd ') = 'AB12CD', 'letters are upper-cased, tabs go');
SELECT pg_temp.check(public.topup_transfer_no_clean(NULL) = '', 'no number');

DO $$
DECLARE
  q1 uuid := 'd3000000-0000-4000-8000-000000000001';
  q2 uuid := 'd3000000-0000-4000-8000-000000000002';
  q3 uuid := 'd3000000-0000-4000-8000-000000000003';
  ali uuid := 'e3000000-0000-4000-8000-000000000001';
  sara uuid := 'e3000000-0000-4000-8000-000000000002';
  res jsonb;
  c public.wallet_topup_checks%ROWTYPE;
  bad text;
BEGIN
  res := public.admin_topup_set_transfer_no(q1, sara, '١٢٣ ٤٥٦-٧٨٩٠');
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->>'transfer_no' = '1234567890' AND res->'repeats' = '[]'::jsonb,
    'Q1''s number, cleaned, the first of its kind: ' || res::text);
  SELECT * INTO c FROM public.wallet_topup_checks WHERE request_id = q1;
  PERFORM pg_temp.check(c.transfer_no = '1234567890' AND c.transfer_no_by = sara AND c.transfer_no_at IS NOT NULL
                        AND c.claimed_by = ali, 'the number is kept beside the claim');

  -- The same number on another shop's receipt.
  res := public.admin_topup_set_transfer_no(q2, ali, ' 1234567890 ');
  PERFORM pg_temp.check(res->>'success' = 'true' AND jsonb_array_length(res->'repeats') = 1
                        AND res->'repeats'->0->>'id' = q1::text AND (res->'repeats'->0->>'display_id')::int = 401
                        AND res->'repeats'->0->>'business_name' = 'Shop A' AND res->'repeats'->0->>'same_shop' = 'false'
                        AND (res->'repeats'->0->>'amount_iqd')::int = 25000 AND res->'repeats'->0->'outcome' = 'null'::jsonb,
    'Q2 has Q1''s number, from another shop: ' || res::text);
  PERFORM pg_temp.check((SELECT claimed_by FROM public.wallet_topup_checks WHERE request_id = q2) IS NULL, 'a number claims nothing');

  -- And on the same shop's other receipt: both, newest first.
  res := public.admin_topup_set_transfer_no(q3, ali, '1234567890');
  PERFORM pg_temp.check(jsonb_array_length(res->'repeats') = 2
                        AND res->'repeats'->0->>'id' = q2::text AND res->'repeats'->0->>'same_shop' = 'false'
                        AND res->'repeats'->1->>'id' = q1::text AND res->'repeats'->1->>'same_shop' = 'true',
    'Q3 repeats Q2 and Q1, newest first: ' || res::text);

  FOREACH bad IN ARRAY ARRAY['abc', '12', 'رقم 1234', repeat('1', 41), '12!34', '١٢-٣'] LOOP
    res := public.admin_topup_set_transfer_no(q3, ali, bad);
    PERFORM pg_temp.check(res->>'error' = 'bad_number', 'a bad number taken: ' || bad || ' ' || res::text);
  END LOOP;
  PERFORM pg_temp.check((SELECT transfer_no FROM public.wallet_topup_checks WHERE request_id = q3) = '1234567890', 'a bad number changed it');

  res := public.admin_topup_set_transfer_no('d3000000-0000-4000-8000-0000000000ff', ali, '5555');
  PERFORM pg_temp.check(res->>'error' = 'not_found', 'a number on an unknown receipt: ' || res::text);

  -- Q1 is approved; its number still warns about the others.
  res := public.decide_wallet_topup_request(q1, true, ali);
  PERFORM pg_temp.check(res->>'success' = 'true', 'Q1 approved: ' || res::text);
  res := public.admin_topup_set_transfer_no(q1, ali, '9999');
  PERFORM pg_temp.check(res->>'error' = 'already_decided', 'a decided receipt''s number: ' || res::text);
  res := public.admin_topup_claim(q1, ali, 'Ali');
  PERFORM pg_temp.check(res->>'error' = 'already_decided', 'claiming a decided receipt: ' || res::text);
  PERFORM pg_temp.check((SELECT transfer_no FROM public.wallet_topup_checks WHERE request_id = q1) = '1234567890', 'the decided number stays');
END $$;

-- ---------------------------------------------------------------------------
-- 5. The queue carries the claim, the number, its repeats and the notes.
DO $$
DECLARE
  q2 jsonb := pg_temp.queued('d3000000-0000-4000-8000-000000000002');
  q3 jsonb;
  res jsonb;
BEGIN
  PERFORM pg_temp.check(pg_temp.queued('d3000000-0000-4000-8000-000000000001') IS NULL, 'a decided receipt left the queue');
  PERFORM pg_temp.check(q2->>'transfer_no' = '1234567890' AND jsonb_array_length(q2->'transfer_no_repeats') = 2
                        AND EXISTS (SELECT 1 FROM jsonb_array_elements(q2->'transfer_no_repeats') x
                                     WHERE x->>'id' = 'd3000000-0000-4000-8000-000000000001' AND x->>'outcome' = 'approved'),
    'Q2 warns of Q3 and of the approved Q1: ' || q2::text);
  PERFORM pg_temp.check(q2->>'contact_phone' = '07801234567' AND q2->'claimed_by' = 'null'::jsonb, 'Q2 is Shop B''s, nobody on it');

  res := public.admin_topup_claim('d3000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-000000000002', 'Sara');
  PERFORM public.admin_topup_add_note('d3000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-000000000002', 'Sara', 'First', gen_random_uuid());
  PERFORM public.admin_topup_add_note('d3000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-000000000001', 'Ali', 'Second', gen_random_uuid());
  q3 := pg_temp.queued('d3000000-0000-4000-8000-000000000003');
  PERFORM pg_temp.check(q3->>'claimed_by' = 'e3000000-0000-4000-8000-000000000002' AND q3->>'claimed_name' = 'Sara'
                        AND q3->>'claimed_at' IS NOT NULL AND q3->>'transfer_no' = '1234567890',
    'Q3: who is on it and its number: ' || q3::text);
  PERFORM pg_temp.check(jsonb_array_length(q3->'notes') = 2 AND q3->'notes'->0->>'body' = 'First' AND q3->'notes'->1->>'body' = 'Second'
                        AND q3->'notes'->1->>'admin_name' = 'Ali',
    'Q3''s notes, oldest first: ' || (q3->'notes')::text);

  -- A number cleared: no number, no warning.
  res := public.admin_topup_set_transfer_no('d3000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-000000000001', '  ');
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->'transfer_no' = 'null'::jsonb AND res->'repeats' = '[]'::jsonb,
    'a cleared number: ' || res::text);
  q3 := pg_temp.queued('d3000000-0000-4000-8000-000000000003');
  PERFORM pg_temp.check(q3->'transfer_no' = 'null'::jsonb AND q3->'transfer_no_repeats' = '[]'::jsonb
                        AND q3->>'claimed_name' = 'Sara', 'clearing the number keeps the claim: ' || q3::text);
  PERFORM pg_temp.check(jsonb_array_length(pg_temp.queued('d3000000-0000-4000-8000-000000000002')->'transfer_no_repeats') = 1,
    'Q2 no longer warns of Q3');
END $$;

-- ---------------------------------------------------------------------------
-- 6. A new receipt alerts staff phones inside support hours.
INSERT INTO public.chat_push_config (id, staff_function_url, edge_secret)
VALUES (1, 'https://example.test/functions/v1/send-staff-push', 'secret');
INSERT INTO public.admin_push_subscriptions (admin_user_id, endpoint) VALUES
  ('e3000000-0000-4000-8000-000000000001', 'https://push.test/ali'),
  ('e3000000-0000-4000-8000-000000000002', 'https://push.test/sara'),
  ('e3000000-0000-4000-8000-000000000003', 'https://push.test/gone');

-- 10:00 and 23:59 in Baghdad alert; 08:30 and 00:00 do not.
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000011', 'f3000000-0000-4000-8000-000000000401', 30000, 'qi_card', '2026-11-20 07:00+00');
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000012', 'f3000000-0000-4000-8000-000000000402', 20000, 'zain_cash', '2026-11-20 05:30+00');
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000013', 'f3000000-0000-4000-8000-000000000402', 21000, 'zain_cash', '2026-11-20 20:59+00');
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000014', 'f3000000-0000-4000-8000-000000000401', 22000, 'qi_card', '2026-11-20 21:00+00');

DO $$
DECLARE
  p net.sent%ROWTYPE;
BEGIN
  PERFORM pg_temp.check(pg_temp.pushes() = 2, 'two receipts inside support hours, two pushes: ' || pg_temp.pushes());
  SELECT * INTO p FROM net.sent WHERE body->>'request_id' = 'd3000000-0000-4000-8000-000000000011';
  PERFORM pg_temp.check(p.url = 'https://example.test/functions/v1/send-staff-push'
                        AND p.headers->>'Authorization' = 'Bearer secret' AND p.headers->>'Content-Type' = 'application/json'
                        AND p.body->>'kind' = 'receipt' AND (p.body->>'count')::int = 1 AND p.body->>'shop' = 'Shop A'
                        AND (p.body->>'amount_iqd')::int = 30000 AND p.body->>'method' = 'qi_card'
                        AND p.body->'recipients' = '["e3000000-0000-4000-8000-000000000001", "e3000000-0000-4000-8000-000000000002"]'::jsonb,
    'the 10:00 push: a receipt, the shop, the amount, to active staff with a phone: ' || to_jsonb(p)::text);
  PERFORM pg_temp.check(EXISTS (SELECT 1 FROM net.sent WHERE body->>'request_id' = 'd3000000-0000-4000-8000-000000000013'), 'the 23:59 push');
  PERFORM pg_temp.check(pg_temp.alerted('d3000000-0000-4000-8000-000000000011') AND pg_temp.alerted('d3000000-0000-4000-8000-000000000013'),
    'alerted receipts are marked');
  PERFORM pg_temp.check(NOT pg_temp.alerted('d3000000-0000-4000-8000-000000000012') AND NOT pg_temp.alerted('d3000000-0000-4000-8000-000000000014'),
    'night receipts wait for the sweep');
END $$;

-- The shop's insert never fails: the push cannot be queued ...
ALTER FUNCTION net.http_post(text, jsonb, jsonb) RENAME TO http_post_working;
CREATE FUNCTION net.http_post(url text, headers jsonb, body jsonb) RETURNS bigint
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'pg_net is down'; END $$;
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000015', 'f3000000-0000-4000-8000-000000000401', 23000, 'qi_card', '2026-11-20 08:00+00');
DROP FUNCTION net.http_post(text, jsonb, jsonb);
ALTER FUNCTION net.http_post_working(text, jsonb, jsonb) RENAME TO http_post;
-- ... nobody has alerts on ...
DELETE FROM public.admin_push_subscriptions;
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000016', 'f3000000-0000-4000-8000-000000000401', 24000, 'qi_card', '2026-11-20 09:00+00');
INSERT INTO public.admin_push_subscriptions (admin_user_id, endpoint) VALUES
  ('e3000000-0000-4000-8000-000000000001', 'https://push.test/ali'),
  ('e3000000-0000-4000-8000-000000000002', 'https://push.test/sara');
-- ... or the sender is not set up.
UPDATE public.chat_push_config SET edge_secret = NULL;
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000017', 'f3000000-0000-4000-8000-000000000401', 26000, 'qi_card', '2026-11-20 10:00+00');
UPDATE public.chat_push_config SET edge_secret = 'secret';

DO $$
BEGIN
  PERFORM pg_temp.check((SELECT count(*) FROM public.wallet_topup_requests
                          WHERE id IN ('d3000000-0000-4000-8000-000000000015', 'd3000000-0000-4000-8000-000000000016',
                                       'd3000000-0000-4000-8000-000000000017')) = 3, 'a failed alert failed the receipt');
  PERFORM pg_temp.check(pg_temp.pushes() = 2, 'no push was queued for them');
  PERFORM pg_temp.check(NOT pg_temp.alerted('d3000000-0000-4000-8000-000000000015') AND NOT pg_temp.alerted('d3000000-0000-4000-8000-000000000016')
                        AND NOT pg_temp.alerted('d3000000-0000-4000-8000-000000000017'), 'unheard receipts stay unmarked for the sweep');
END $$;

-- ---------------------------------------------------------------------------
-- 7. The 5-minute sweep. Unheard and waiting: Q2, Q3 and receipts 12, 14,
--    15, 16 and 17. Not the decided Q1, not the demo store's.
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000018', 'f3000000-0000-4000-8000-000000000430', 5000, 'qi_card', '2026-11-20 03:00+00');

SELECT pg_temp.check(public.topup_alert_waiting('2026-11-21 05:59+00') = 0 AND pg_temp.pushes() = 2, 'nothing at 08:59 in Baghdad');
SELECT pg_temp.check(public.topup_alert_waiting('2026-11-21 06:00+00') = 7, 'at 9:00 in Baghdad, seven receipts wait unheard');
DO $$
DECLARE
  p net.sent%ROWTYPE;
BEGIN
  PERFORM pg_temp.check(pg_temp.pushes() = 3, 'one push for all of them: ' || pg_temp.pushes());
  SELECT * INTO p FROM net.sent ORDER BY ctid DESC LIMIT 1;
  PERFORM pg_temp.check(p.body->>'kind' = 'receipt' AND (p.body->>'count')::int = 7
                        AND p.body->>'request_id' = 'd3000000-0000-4000-8000-000000000012' AND p.body->>'shop' = 'Shop B'
                        AND (p.body->>'amount_iqd')::int = 20000 AND p.body->>'method' = 'zain_cash'
                        AND p.body->'recipients' = '["e3000000-0000-4000-8000-000000000001", "e3000000-0000-4000-8000-000000000002"]'::jsonb,
    'the sweep names the count and the oldest: ' || to_jsonb(p)::text);
  PERFORM pg_temp.check((SELECT count(*) FROM public.wallet_topup_checks WHERE alerted_at = '2026-11-21 06:00+00') = 7,
    'the seven are marked at the sweep''s time');
  PERFORM pg_temp.check(NOT pg_temp.alerted('d3000000-0000-4000-8000-000000000018'), 'the demo store''s receipt is never swept');
  PERFORM pg_temp.check((SELECT claimed_name FROM public.wallet_topup_checks WHERE request_id = 'd3000000-0000-4000-8000-000000000003') = 'Sara',
    'marking keeps the claim');
END $$;
SELECT pg_temp.check(public.topup_alert_waiting('2026-11-21 06:05+00') = 0 AND pg_temp.pushes() = 3, 'nothing twice');

-- A night receipt with nobody to alert, then with the push down, then heard.
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000019', 'f3000000-0000-4000-8000-000000000402', 27000, 'zain_cash', '2026-11-21 00:00+00');
DELETE FROM public.admin_push_subscriptions;
SELECT pg_temp.check(public.topup_alert_waiting('2026-11-21 07:00+00') = 0 AND NOT pg_temp.alerted('d3000000-0000-4000-8000-000000000019'),
  'with nobody to alert the receipt stays unheard');
INSERT INTO public.admin_push_subscriptions (admin_user_id, endpoint) VALUES ('e3000000-0000-4000-8000-000000000002', 'https://push.test/sara');
ALTER FUNCTION net.http_post(text, jsonb, jsonb) RENAME TO http_post_working;
CREATE FUNCTION net.http_post(url text, headers jsonb, body jsonb) RETURNS bigint
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'pg_net is down'; END $$;
SELECT pg_temp.check(public.topup_alert_waiting('2026-11-21 07:05+00') = 0 AND NOT pg_temp.alerted('d3000000-0000-4000-8000-000000000019'),
  'a push that cannot be queued marks nothing');
DROP FUNCTION net.http_post(text, jsonb, jsonb);
ALTER FUNCTION net.http_post_working(text, jsonb, jsonb) RENAME TO http_post;
SELECT pg_temp.check(public.topup_alert_waiting('2026-11-21 07:10+00') = 1, 'then it is heard');
-- A statement does not see rows written by a function it calls, so the push
-- and the mark are read in the next one.
SELECT pg_temp.check(pg_temp.alerted('d3000000-0000-4000-8000-000000000019')
                     AND (SELECT body->'recipients' FROM net.sent ORDER BY ctid DESC LIMIT 1) = '["e3000000-0000-4000-8000-000000000002"]'::jsonb,
  'by whoever has alerts on');

-- The shop's own insert, from the browser, at the real time: it goes through,
-- and alerts only if it is support hours in Baghdad now.
SELECT set_config('test.uid', 'e3000000-0000-4000-8000-0000000000a1', false),
       set_config('test.admin_of', 'f3000000-0000-4000-8000-000000000402', false);
SET ROLE authenticated;
INSERT INTO public.wallet_topup_requests (tenant_id, amount_iqd, method, receipt_path, receipt_sha256)
VALUES ('f3000000-0000-4000-8000-000000000402', 12000, 'zain_cash',
        'f3000000-0000-4000-8000-000000000402/d3000000-0000-4000-8000-000000000020.jpg', repeat('c', 64));
RESET ROLE;
SELECT set_config('test.uid', '', false), set_config('test.admin_of', '', false);
-- The hour is the receipt's own (the default now() of the shop's insert), so
-- a check that runs a moment after 9:00 cannot disagree with it.
SELECT pg_temp.check(
  (SELECT count(*) FROM net.sent n JOIN public.wallet_topup_requests r ON n.body->>'request_id' = r.id::text
    WHERE r.receipt_path LIKE '%d3000000-0000-4000-8000-000000000020.jpg')
  = (SELECT CASE WHEN extract(hour FROM r.created_at AT TIME ZONE 'Asia/Baghdad') >= 9 THEN 1 ELSE 0 END
       FROM public.wallet_topup_requests r WHERE r.receipt_path LIKE '%d3000000-0000-4000-8000-000000000020.jpg')
  AND (SELECT r.created_at > now() - interval '1 minute'
         FROM public.wallet_topup_requests r WHERE r.receipt_path LIKE '%d3000000-0000-4000-8000-000000000020.jpg'),
  'the shop''s own receipt, sent now, alerts inside support hours only');

-- ---------------------------------------------------------------------------
-- 8. Shops that need money. A trial ends on its own date, where its lock
--    starts: 423 has no subscription row, 424's subscription runs on past its
--    trial. 425 is locked with renewal off.
INSERT INTO public.tenants (id, display_id, business_name, plan, status, trial_ends_at, contact_phone, is_demo, is_prospect, restrictions) VALUES
  ('f3000000-0000-4000-8000-000000000423', 423, 'Trial, no subscription', 'starter', 'trial', now() + interval '2 days 12 hours', '07723333333', false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000424', 424, 'Trial ends first', 'starter', 'trial', now() + interval '1 day 12 hours', NULL, false, false, '{}'),
  ('f3000000-0000-4000-8000-000000000425', 425, 'Locked, renewal off', 'starter', 'active', now() - interval '60 days', NULL, false, false, '{}');
INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end, auto_renew) VALUES
  ('f3000000-0000-4000-8000-000000000424', 'starter', 'trialing', now() - interval '4 days', now() + interval '10 days', true),
  ('f3000000-0000-4000-8000-000000000425', 'starter', 'past_due', now() - interval '30 days 12 hours', now() - interval '12 hours', false);
INSERT INTO public.wallet (tenant_id, balance_iqd) VALUES
  ('f3000000-0000-4000-8000-000000000423', 0), ('f3000000-0000-4000-8000-000000000424', 0), ('f3000000-0000-4000-8000-000000000425', 0);
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, payment_method, reference_id, created_at) VALUES
  -- Deep debt: 2,000 in, then a 7,000 month took it below zero three days ago.
  ('f3000000-0000-4000-8000-000000000413', 'topup', 2000, 2000, 'manual', 'admin_topup:x:413', now() - interval '10 days'),
  ('f3000000-0000-4000-8000-000000000413', 'charge', -7000, -5000, NULL, 'seed:413', now() - interval '3 days'),
  ('f3000000-0000-4000-8000-000000000413', 'charge', -0.5, -5000, NULL, 'seed:413b', now() - interval '1 day'),
  -- Small debt: below zero from its first fee.
  ('f3000000-0000-4000-8000-000000000414', 'charge', -1000, -1000, NULL, 'seed:414', now() - interval '2 days'),
  -- Two days left, half a day left, five days left: 1,000 a day on delivered orders.
  ('f3000000-0000-4000-8000-000000000420', 'charge', -7000, 1000, NULL, 'delivered:420', now() - interval '3 days'),
  ('f3000000-0000-4000-8000-000000000421', 'charge', -7000, 500, NULL, 'delivered:421', now() - interval '3 days'),
  ('f3000000-0000-4000-8000-000000000422', 'charge', -7000, 5000, NULL, 'delivered:422', now() - interval '3 days');
-- A gift to Small debt after its fee, whose balance_after was read before
-- that fee committed (a gift moves no money and locks no wallet). It is not
-- the wallet leaving debt.
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_by, created_at, gift_kind, gift_days, gift_worth_iqd, gift_until) VALUES
  ('f3000000-0000-4000-8000-000000000414', 'gift', 0, 0, 'gift:d3000000-0000-4000-8000-000000000414', 'e3000000-0000-4000-8000-000000000001',
   now() - interval '1 day', 'month_days', 3, 900, now() + interval '23 days');
-- 50,000 added to Renews short by mistake and taken back: not its last top-up.
INSERT INTO public.wallet_transactions (id, tenant_id, type, amount_iqd, balance_after_iqd, payment_method, reference_id, created_by, created_at) VALUES
  ('d9000000-0000-4000-8000-000000000051', 'f3000000-0000-4000-8000-000000000415', 'topup', 50000, 54000, 'manual', 'admin_topup:back:415', 'e3000000-0000-4000-8000-000000000001', now() - interval '20 minutes'),
  (gen_random_uuid(), 'f3000000-0000-4000-8000-000000000415', 'adjustment', -50000, 4000, 'manual', 'take_back:d9000000-0000-4000-8000-000000000051', 'e3000000-0000-4000-8000-000000000001', now() - interval '15 minutes');

-- A receipt waiting for Renews short, and two reminders staff sent it.
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000021', 'f3000000-0000-4000-8000-000000000415', 5000, 'zain_cash', '2026-11-20 00:00+00');
INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details, created_at) VALUES
  ('e3000000-0000-4000-8000-000000000001', 'ali@fermi.test', 'f3000000-0000-4000-8000-000000000415', 'money_reminder', '{}', now() - interval '2 days'),
  ('e3000000-0000-4000-8000-000000000002', 'sara@fermi.test', 'f3000000-0000-4000-8000-000000000415', 'money_reminder', '{}', now() - interval '1 hour'),
  ('e3000000-0000-4000-8000-000000000002', 'sara@fermi.test', 'f3000000-0000-4000-8000-000000000413', 'add_note', '{}', now() - interval '1 hour');

DO $$
DECLARE
  r jsonb := public.admin_shops_needing_money();
  s jsonb := r->'shops';
  ids int[];
  x jsonb;
BEGIN
  SELECT array_agg((e->>'display_id')::int ORDER BY n) INTO ids FROM jsonb_array_elements(s) WITH ORDINALITY a(e, n);
  PERFORM pg_temp.check(ids = ARRAY[411, 412, 425, 413, 433, 434, 435, 414, 416, 424, 415, 423, 421, 420],
    'locked (oldest first), in debt (deepest first, paused, on hold and closed shops too), renewing short (soonest first), running low (emptiest first): ' || ids::text);
  PERFORM pg_temp.check(r->>'checked_at' IS NOT NULL, 'the list says when it was made');

  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 411;
  PERFORM pg_temp.check(x->'reasons' = '["locked"]'::jsonb AND x->>'lock_reason' = 'trial_ended' AND x->>'on_trial' = 'true'
                        AND x->>'status' = 'trial' AND (x->>'short_iqd')::int = 9000 AND (x->>'owed_iqd')::int = 0
                        AND x->>'contact_phone' = '07711111111' AND x->>'business_name' = 'Trial ended'
                        AND x->>'tenant_id' = 'f3000000-0000-4000-8000-000000000411' AND x->>'plan' = 'starter'
                        AND (x->>'price_iqd')::int = 9000 AND x->>'lock_since' IS NOT NULL AND x->>'renewal_off' = 'false',
    'a trial that ended unpaid: ' || x::text);
  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 425;
  PERFORM pg_temp.check(x->'reasons' = '["locked"]'::jsonb AND x->>'lock_reason' = 'unpaid' AND x->>'renewal_off' = 'true'
                        AND (x->>'short_iqd')::int = 9000,
    'locked with renewal off says so: money alone does not open it, the shop''s Pay does: ' || x::text);
  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 423;
  PERFORM pg_temp.check(x->'reasons' = '["renewing_short"]'::jsonb AND x->>'on_trial' = 'true'
                        AND (x->>'renews_at')::timestamptz = (SELECT trial_ends_at FROM public.tenants WHERE display_id = 423)
                        AND (x->>'short_iqd')::int = 9000 AND x->>'renewal_off' = 'false',
    'a trial with no subscription row ends on its trial date: ' || x::text);
  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 424;
  PERFORM pg_temp.check(x->'reasons' = '["renewing_short"]'::jsonb
                        AND (x->>'renews_at')::timestamptz = (SELECT trial_ends_at FROM public.tenants WHERE display_id = 424),
    'a trial ends on its trial date, not its subscription''s: ' || x::text);
  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 412;
  PERFORM pg_temp.check(x->'reasons' = '["locked", "debt"]'::jsonb AND x->>'lock_reason' = 'unpaid'
                        AND (x->>'owed_iqd')::int = 3000 AND (x->>'short_iqd')::int = 12000 AND (x->>'balance_iqd')::int = -3000,
    'a month unpaid and a wallet in debt: locked, and what unlocking takes: ' || x::text);
  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 413;
  PERFORM pg_temp.check(x->'reasons' = '["debt"]'::jsonb AND (x->>'owed_iqd')::int = 5000 AND (x->>'short_iqd')::int = 5000
                        AND (x->>'debt_since')::timestamptz = (SELECT created_at FROM public.wallet_transactions WHERE reference_id = 'seed:413')
                        AND (x->'last_topup'->>'amount_iqd')::int = 2000
                        AND (x->'last_topup'->>'at')::timestamptz = (SELECT created_at FROM public.wallet_transactions WHERE reference_id = 'admin_topup:x:413')
                        AND x->'last_reminder' = 'null'::jsonb,
    'in debt since the fee that took it below zero, with the last top-up: ' || x::text);
  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 414;
  PERFORM pg_temp.check(x->'reasons' = '["debt"]'::jsonb AND x->'contact_phone' = 'null'::jsonb
                        AND (x->>'debt_since')::timestamptz = (SELECT created_at FROM public.wallet_transactions WHERE reference_id = 'seed:414')
                        AND x->'last_topup' = 'null'::jsonb,
    'below zero from its first fee, a later gift row''s balance read aside: ' || x::text);
  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 415;
  PERFORM pg_temp.check(x->'reasons' = '["renewing_short"]'::jsonb AND (x->>'short_iqd')::int = 5000 AND x->>'on_trial' = 'false'
                        AND (x->>'renews_at')::timestamptz = (SELECT current_period_end FROM public.subscriptions WHERE tenant_id = 'f3000000-0000-4000-8000-000000000415')
                        AND (x->>'pending_receipt_iqd')::int = 5000 AND x->'last_topup' = 'null'::jsonb
                        AND x->'last_reminder'->>'admin_user_id' = 'e3000000-0000-4000-8000-000000000002'
                        AND x->'last_reminder'->>'actor_email' = 'sara@fermi.test',
    'renewing in 2 days with 4,000 of 9,000, a receipt waiting, Sara''s reminder last: ' || x::text);
  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 416;
  PERFORM pg_temp.check(x->'reasons' = '["renewing_short"]'::jsonb AND x->>'on_trial' = 'true' AND (x->>'short_iqd')::int = 25000
                        AND x->'pending_receipt_iqd' = 'null'::jsonb,
    'a trial whose first month is charged tomorrow from an empty wallet: ' || x::text);
  SELECT e INTO x FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int = 420;
  PERFORM pg_temp.check(x->'reasons' = '["running_low"]'::jsonb AND (x->>'daily_spend_iqd')::int = 1000
                        AND x->'short_iqd' = 'null'::jsonb AND (x->>'balance_iqd')::int = 1000,
    'about a day of fees left: ' || x::text);

  -- A paused, on-hold or closed shop in debt: the debt and nothing else, even
  -- with a month ending tomorrow (433, 435) or a subscription long past due (434).
  FOR x IN SELECT e FROM jsonb_array_elements(s) e WHERE (e->>'display_id')::int IN (433, 434, 435) ORDER BY (e->>'display_id')::int LOOP
    PERFORM pg_temp.check(x->'reasons' = '["debt"]'::jsonb AND (x->>'owed_iqd')::int = 2000 AND (x->>'short_iqd')::int = 2000
                          AND (x->>'balance_iqd')::int = -2000 AND x->'lock_reason' = 'null'::jsonb AND x->'lock_since' = 'null'::jsonb
                          AND x->>'status' = CASE (x->>'display_id')::int WHEN 433 THEN 'limited' WHEN 434 THEN 'suspended' ELSE 'cancelled' END,
      'a shop that is not trial or active owes its debt and nothing else: ' || x::text);
  END LOOP;

  PERFORM pg_temp.check(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(s) e
                                     WHERE (e->>'display_id')::int IN (401, 402, 417, 418, 419, 422, 430, 431, 432, 436, 437, 100900)),
    'not: healthy shops, renewal off, a covered or later renewal, five days left, the demo store, a lead''s store, the internal plan, an on-hold or closed shop with nothing owed');
END $$;

-- ---------------------------------------------------------------------------
-- 9. Money in for 20 November 2025 in Baghdad: 21:00 on the 19th to 21:00 on
--    the 20th, UTC. A year back, so no row above that is dated from now()
--    can fall on these days.
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, payment_method, reference_id, created_by, created_at) VALUES
  ('f3000000-0000-4000-8000-000000000401', 'topup', 25000, 0, 'qi_card', 'topup_request:d9000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001', '2025-11-20 08:00+00'),
  ('f3000000-0000-4000-8000-000000000401', 'topup', 10000, 0, 'zain_cash', 'topup_request:d9000000-0000-4000-8000-000000000002', 'e3000000-0000-4000-8000-000000000002', '2025-11-20 10:00+00'),
  ('f3000000-0000-4000-8000-000000000401', 'topup', 15000, 0, 'qi_card', 'qi_payment:d9000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-0000000000a1', '2025-11-20 12:00+00'),
  ('f3000000-0000-4000-8000-000000000401', 'topup', 20000, 0, 'manual', 'admin_topup:d9000000-0000-4000-8000-000000000004:f3000000-0000-4000-8000-000000000401', 'e3000000-0000-4000-8000-000000000001', '2025-11-20 13:00+00'),
  ('f3000000-0000-4000-8000-000000000401', 'topup', 5000, 0, 'manual', NULL, NULL, '2025-11-20 14:00+00'),
  -- Midnight to midnight in Baghdad.
  ('f3000000-0000-4000-8000-000000000401', 'topup', 1000, 0, 'manual', 'admin_topup:d9000000-0000-4000-8000-000000000005:f3000000-0000-4000-8000-000000000401', 'e3000000-0000-4000-8000-000000000002', '2025-11-19 21:00+00'),
  ('f3000000-0000-4000-8000-000000000401', 'topup', 1000, 0, 'manual', 'admin_topup:d9000000-0000-4000-8000-000000000006:f3000000-0000-4000-8000-000000000401', 'e3000000-0000-4000-8000-000000000002', '2025-11-20 20:59:59+00'),
  ('f3000000-0000-4000-8000-000000000401', 'topup', 1000, 0, 'manual', 'admin_topup:d9000000-0000-4000-8000-000000000007:f3000000-0000-4000-8000-000000000401', 'e3000000-0000-4000-8000-000000000002', '2025-11-19 20:59:59+00'),
  ('f3000000-0000-4000-8000-000000000401', 'topup', 1000, 0, 'manual', 'admin_topup:d9000000-0000-4000-8000-000000000008:f3000000-0000-4000-8000-000000000401', 'e3000000-0000-4000-8000-000000000002', '2025-11-20 21:00+00'),
  -- Fees are not money in; the demo store and a lead's store are not customers.
  ('f3000000-0000-4000-8000-000000000401', 'charge', -9000, 0, NULL, 'subscription:x', NULL, '2025-11-20 09:00+00'),
  ('f3000000-0000-4000-8000-000000000430', 'topup', 50000, 0, 'manual', 'admin_topup:d9000000-0000-4000-8000-000000000009:f3000000-0000-4000-8000-000000000430', 'e3000000-0000-4000-8000-000000000001', '2025-11-20 09:00+00'),
  ('f3000000-0000-4000-8000-000000000431', 'topup', 50000, 0, 'manual', 'admin_topup:d9000000-0000-4000-8000-000000000010:f3000000-0000-4000-8000-000000000431', 'e3000000-0000-4000-8000-000000000001', '2025-11-20 09:00+00');
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id, created_by, created_at, gift_kind, gift_days, gift_worth_iqd, gift_until) VALUES
  ('f3000000-0000-4000-8000-000000000401', 'gift', 0, 0, 'gift:d9000000-0000-4000-8000-000000000011', 'e3000000-0000-4000-8000-000000000002', '2025-11-20 09:00+00', 'trial_days', 5, 1500, '2025-12-01'),
  ('f3000000-0000-4000-8000-000000000402', 'gift', 0, 0, 'gift:d9000000-0000-4000-8000-000000000012', 'e3000000-0000-4000-8000-000000000001', '2025-11-20 11:00+00', 'paid_month', 30, 9000, '2025-12-20'),
  ('f3000000-0000-4000-8000-000000000430', 'gift', 0, 0, 'gift:d9000000-0000-4000-8000-000000000013', 'e3000000-0000-4000-8000-000000000001', '2025-11-20 11:00+00', 'trial_days', 5, 4000, '2025-12-01'),
  ('f3000000-0000-4000-8000-000000000402', 'gift', 0, 0, 'gift:d9000000-0000-4000-8000-000000000014', 'e3000000-0000-4000-8000-000000000001', '2025-11-20 21:00+00', 'month_days', 3, 900, '2025-12-01');
INSERT INTO public.wallet_topup_requests (tenant_id, requested_by, amount_iqd, method, receipt_path, created_at, decided_at, decided_by, outcome, credited_iqd, receipt_no, reject_reason) VALUES
  ('f3000000-0000-4000-8000-000000000402', 'e3000000-0000-4000-8000-0000000000a1', 10000, 'zain_cash', 'f3000000-0000-4000-8000-000000000402/d9000000-0000-4000-8000-000000000021.jpg',
   '2025-11-20 00:00+00', '2025-11-20 10:00+00', 'e3000000-0000-4000-8000-000000000002', 'rejected', NULL, NULL, 'Photo is unclear'),
  ('f3000000-0000-4000-8000-000000000402', 'e3000000-0000-4000-8000-0000000000a1', 10000, 'zain_cash', 'f3000000-0000-4000-8000-000000000402/d9000000-0000-4000-8000-000000000022.jpg',
   '2025-11-20 00:00+00', '2025-11-20 11:00+00', 'e3000000-0000-4000-8000-000000000001', 'approved', 12000, nextval('public.payment_receipt_no_seq'), NULL),
  ('f3000000-0000-4000-8000-000000000402', 'e3000000-0000-4000-8000-0000000000a1', 10000, 'zain_cash', 'f3000000-0000-4000-8000-000000000402/d9000000-0000-4000-8000-000000000023.jpg',
   '2025-11-20 00:00+00', '2025-11-20 12:00+00', 'e3000000-0000-4000-8000-000000000001', 'approved', 8000, nextval('public.payment_receipt_no_seq'), NULL),
  ('f3000000-0000-4000-8000-000000000402', 'e3000000-0000-4000-8000-0000000000a1', 10000, 'zain_cash', 'f3000000-0000-4000-8000-000000000402/d9000000-0000-4000-8000-000000000024.jpg',
   '2025-11-19 00:00+00', '2025-11-19 12:00+00', 'e3000000-0000-4000-8000-000000000002', 'rejected', NULL, NULL, 'Not our account'),
  ('f3000000-0000-4000-8000-000000000430', 'e3000000-0000-4000-8000-0000000000a1', 10000, 'zain_cash', 'f3000000-0000-4000-8000-000000000430/d9000000-0000-4000-8000-000000000025.jpg',
   '2025-11-20 00:00+00', '2025-11-20 12:00+00', 'e3000000-0000-4000-8000-000000000002', 'rejected', NULL, NULL, 'Demo store');

-- 21 November: Qi card test payments against Qi's sandbox, credited and then
-- taken back (as live on 14 and 16 November 2026), beside a real one.
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, payment_method, reference_id, created_by, created_at, description) VALUES
  ('f3000000-0000-4000-8000-000000000401', 'topup', 25000, 0, 'qi_card', 'qi_payment:d9000000-0000-4000-8000-000000000031', 'e3000000-0000-4000-8000-0000000000a1', '2025-11-21 13:37+00', 'Top-up by Qi card'),
  ('f3000000-0000-4000-8000-000000000401', 'topup', 1000, 0, 'qi_card', 'qi_payment:d9000000-0000-4000-8000-000000000032', 'e3000000-0000-4000-8000-0000000000a1', '2025-11-21 13:38+00', 'Top-up by Qi card'),
  ('f3000000-0000-4000-8000-000000000401', 'charge', -26000, 0, NULL, 'qi_sandbox_reverse:2025-11-21', NULL, '2025-11-21 13:39+00', 'Reverse Qi sandbox test top-ups (not real money)'),
  ('f3000000-0000-4000-8000-000000000402', 'topup', 5000, 0, 'qi_card', 'qi_payment:d9000000-0000-4000-8000-000000000033', 'e3000000-0000-4000-8000-0000000000a1', '2025-11-21 15:00+00', 'Top-up by Qi card'),
  ('f3000000-0000-4000-8000-000000000430', 'charge', -5000, 0, NULL, 'qi_sandbox_reverse_b:2025-11-21', NULL, '2025-11-21 15:00+00', 'Reverse Qi sandbox test top-ups (not real money)');

DO $$
DECLARE
  r jsonb := public.admin_money_in_day('2025-11-20');
  ali jsonb;
  sara jsonb;
BEGIN
  PERFORM pg_temp.check(r->>'day' = '2025-11-20' AND (r->>'total_iqd')::int = 77000 AND (r->>'qi_test_reversed_iqd')::int = 0,
    'the day''s money in: ' || r::text);
  PERFORM pg_temp.check(r->'by_source' = '[{"source": "qi_card", "count": 1, "iqd": 25000},
                                           {"source": "by_hand", "count": 3, "iqd": 22000},
                                           {"source": "qi_online", "count": 1, "iqd": 15000},
                                           {"source": "zain_cash", "count": 1, "iqd": 10000},
                                           {"source": "other", "count": 1, "iqd": 5000}]'::jsonb,
    'by how it came, biggest first: ' || (r->'by_source')::text);
  PERFORM pg_temp.check(jsonb_array_length(r->'by_staff') = 2, 'two staff worked the day (the card payment has none): ' || (r->'by_staff')::text);
  SELECT e INTO ali FROM jsonb_array_elements(r->'by_staff') e WHERE e->>'admin_user_id' = 'e3000000-0000-4000-8000-000000000001';
  SELECT e INTO sara FROM jsonb_array_elements(r->'by_staff') e WHERE e->>'admin_user_id' = 'e3000000-0000-4000-8000-000000000002';
  PERFORM pg_temp.check((ali->>'receipts_count')::int = 1 AND (ali->>'receipts_iqd')::int = 25000
                        AND (ali->>'by_hand_count')::int = 1 AND (ali->>'by_hand_iqd')::int = 20000
                        AND (ali->>'refused_count')::int = 0 AND (ali->>'gifts_count')::int = 1
                        AND (ali->>'gift_days')::int = 30 AND (ali->>'gift_worth_iqd')::int = 9000,
    'Ali''s day: ' || ali::text);
  PERFORM pg_temp.check((sara->>'receipts_count')::int = 1 AND (sara->>'receipts_iqd')::int = 10000
                        AND (sara->>'by_hand_count')::int = 2 AND (sara->>'by_hand_iqd')::int = 2000
                        AND (sara->>'refused_count')::int = 1 AND (sara->>'gifts_count')::int = 1
                        AND (sara->>'gift_days')::int = 5 AND (sara->>'gift_worth_iqd')::int = 1500,
    'Sara''s day: ' || sara::text);
  PERFORM pg_temp.check(r->'gifts' = '{"count": 2, "days": 35, "worth_iqd": 10500}'::jsonb, 'free days given that day: ' || (r->'gifts')::text);
  PERFORM pg_temp.check((r->>'refused_count')::int = 1 AND (r->>'above_receipt_iqd')::int = 2000,
    'receipts refused, and credit above what the shop sent: ' || r::text);
  PERFORM pg_temp.check((r->>'waiting_now')::int = (SELECT count(*) FROM public.wallet_topup_requests w JOIN public.tenants t ON t.id = w.tenant_id
                                                     WHERE w.decided_at IS NULL AND NOT t.is_demo AND NOT t.is_prospect)
                        AND (r->>'waiting_now')::int > 0,
    'receipts waiting now, customers only: ' || (r->>'waiting_now'));

  r := public.admin_money_in_day('2025-11-19');
  PERFORM pg_temp.check((r->>'total_iqd')::int = 1000 AND (r->>'refused_count')::int = 1, 'the day before: ' || r::text);
  -- The day after: 1,000 by hand at midnight, the real 5,000 by card; the
  -- 26,000 of test payments were never money in. The demo store's is not ours.
  r := public.admin_money_in_day('2025-11-21');
  PERFORM pg_temp.check((r->>'total_iqd')::int = 6000 AND (r->>'qi_test_reversed_iqd')::int = 26000
                        AND EXISTS (SELECT 1 FROM jsonb_array_elements(r->'by_source') e
                                     WHERE e = '{"source": "qi_online", "count": 1, "iqd": 5000}'::jsonb),
    'Qi test payments taken back are not money in: ' || r::text);
  r := public.admin_money_in_day();
  PERFORM pg_temp.check(r->>'day' = r->>'today' AND (r->>'today')::date = (now() AT TIME ZONE 'Asia/Baghdad')::date, 'no day is today in Baghdad');
  r := public.admin_money_in_day('2025-11-25');
  PERFORM pg_temp.check((r->>'total_iqd')::int = 0 AND r->'by_source' = '[]'::jsonb AND r->'by_staff' = '[]'::jsonb
                        AND r->'gifts' = '{"count": 0, "days": 0, "worth_iqd": 0}'::jsonb AND (r->>'qi_test_reversed_iqd')::int = 0,
    'an empty day: ' || r::text);
END $$;

-- 22 November: a receipt credited above the shop's own figure (it said
-- 10,000, Ali credited 14,000) and one below it (10,000, Sara credited
-- 8,000). Money in is what came in, at most the shop's figure; the 4,000
-- above it was given away and is said once, as credit above receipts.
INSERT INTO public.wallet_topup_requests (id, tenant_id, requested_by, amount_iqd, method, receipt_path, created_at, decided_at, decided_by, outcome, credited_iqd, receipt_no) VALUES
  ('d9000000-0000-4000-8000-000000000041', 'f3000000-0000-4000-8000-000000000402', 'e3000000-0000-4000-8000-0000000000a1', 10000, 'zain_cash',
   'f3000000-0000-4000-8000-000000000402/d9000000-0000-4000-8000-000000000041.jpg', '2025-11-22 00:00+00', '2025-11-22 09:00+00',
   'e3000000-0000-4000-8000-000000000001', 'approved', 14000, nextval('public.payment_receipt_no_seq')),
  ('d9000000-0000-4000-8000-000000000042', 'f3000000-0000-4000-8000-000000000402', 'e3000000-0000-4000-8000-0000000000a1', 10000, 'qi_card',
   'f3000000-0000-4000-8000-000000000402/d9000000-0000-4000-8000-000000000042.jpg', '2025-11-22 00:00+00', '2025-11-22 10:00+00',
   'e3000000-0000-4000-8000-000000000002', 'approved', 8000, nextval('public.payment_receipt_no_seq'));
INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, payment_method, reference_id, created_by, created_at) VALUES
  ('f3000000-0000-4000-8000-000000000402', 'topup', 14000, 0, 'zain_cash', 'topup_request:d9000000-0000-4000-8000-000000000041', 'e3000000-0000-4000-8000-000000000001', '2025-11-22 09:00+00'),
  ('f3000000-0000-4000-8000-000000000402', 'topup', 8000, 0, 'qi_card', 'topup_request:d9000000-0000-4000-8000-000000000042', 'e3000000-0000-4000-8000-000000000002', '2025-11-22 10:00+00');

DO $$
DECLARE
  r jsonb := public.admin_money_in_day('2025-11-22');
  ali jsonb;
  sara jsonb;
BEGIN
  PERFORM pg_temp.check((r->>'total_iqd')::int = 18000 AND (r->>'above_receipt_iqd')::int = 4000,
    'money in stops at the shop''s figure, the rest is credit above receipts: ' || r::text);
  PERFORM pg_temp.check(r->'by_source' = '[{"source": "zain_cash", "count": 1, "iqd": 10000},
                                           {"source": "qi_card", "count": 1, "iqd": 8000}]'::jsonb,
    'by how it came, at the shop''s figure: ' || (r->'by_source')::text);
  SELECT e INTO ali FROM jsonb_array_elements(r->'by_staff') e WHERE e->>'admin_user_id' = 'e3000000-0000-4000-8000-000000000001';
  SELECT e INTO sara FROM jsonb_array_elements(r->'by_staff') e WHERE e->>'admin_user_id' = 'e3000000-0000-4000-8000-000000000002';
  PERFORM pg_temp.check((ali->>'receipts_count')::int = 1 AND (ali->>'receipts_iqd')::int = 10000
                        AND (sara->>'receipts_count')::int = 1 AND (sara->>'receipts_iqd')::int = 8000,
    'each staff member''s receipts, at what came in: ' || (r->'by_staff')::text);
END $$;

-- 23 November: Ali added 50,000 to the wrong shop and took it back five
-- minutes later, then 3,000 to the right one. Money in is the 3,000; the
-- 50,000 is told apart, like the Qi tests.
INSERT INTO public.wallet_transactions (id, tenant_id, type, amount_iqd, balance_after_iqd, payment_method, reference_id, created_by, created_at) VALUES
  ('d9000000-0000-4000-8000-000000000072', 'f3000000-0000-4000-8000-000000000402', 'topup', 50000, 50000, 'manual', 'admin_topup:back:402', 'e3000000-0000-4000-8000-000000000001', '2025-11-23 09:00+00'),
  (gen_random_uuid(), 'f3000000-0000-4000-8000-000000000402', 'adjustment', -50000, 0, 'manual', 'take_back:d9000000-0000-4000-8000-000000000072', 'e3000000-0000-4000-8000-000000000001', '2025-11-23 09:05+00'),
  (gen_random_uuid(), 'f3000000-0000-4000-8000-000000000401', 'topup', 3000, 3000, 'manual', 'admin_topup:right:401', 'e3000000-0000-4000-8000-000000000001', '2025-11-23 09:06+00');
DO $$
DECLARE r jsonb := public.admin_money_in_day('2025-11-23');
BEGIN
  PERFORM pg_temp.check((r->>'total_iqd')::int = 3000 AND (r->>'taken_back_iqd')::int = 50000 AND (r->>'qi_test_reversed_iqd')::int = 0
                        AND r->'by_source' = '[{"source": "by_hand", "count": 1, "iqd": 3000}]'::jsonb
                        AND (r->'by_staff'->0->>'by_hand_iqd')::int = 3000,
    'a top-up staff took back is not money in: ' || r::text);
END $$;

-- A top-up by hand that staff took back never came in, and is on nobody's name.
INSERT INTO public.wallet_transactions (id, tenant_id, type, amount_iqd, balance_after_iqd, payment_method, reference_id, created_by, created_at) VALUES
  ('d9000000-0000-4000-8000-000000000081', 'f3000000-0000-4000-8000-000000000402', 'topup', 5000, 0, 'manual', 'admin_topup:tb:1', 'e3000000-0000-4000-8000-000000000001', '2025-11-24 09:00+00'),
  ('d9000000-0000-4000-8000-000000000082', 'f3000000-0000-4000-8000-000000000402', 'topup', 7000, 0, 'manual', 'admin_topup:tb:2', 'e3000000-0000-4000-8000-000000000001', '2025-11-24 10:00+00'),
  ('d9000000-0000-4000-8000-000000000083', 'f3000000-0000-4000-8000-000000000402', 'adjustment', -5000, 0, NULL, 'take_back:d9000000-0000-4000-8000-000000000081', 'e3000000-0000-4000-8000-000000000001', '2025-11-24 09:10+00');
BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE
  r jsonb := public.admin_money_in_day('2025-11-24');
BEGIN
  PERFORM pg_temp.check((r->>'total_iqd')::int = 7000
                        AND r->'by_source' = '[{"source": "by_hand", "count": 1, "iqd": 7000}]'::jsonb
                        AND (r->'by_staff'->0->>'by_hand_count')::int = 1 AND (r->'by_staff'->0->>'by_hand_iqd')::int = 7000,
    'a top-up taken back is not money in: ' || r::text);
END $$;
COMMIT;

-- ---------------------------------------------------------------------------
-- 10. Two staff at once. A claim or a transfer number holds the receipt row
--     against a decision and another claim, but never against the key lock
--     a new checks or notes row takes on it: the 5-minute sweep and a note
--     go through beside an open claim, so the sweep's marks and a claim's
--     upsert can never wait on each other in a circle (a deadlock).
CREATE FUNCTION pg_temp.wait_for(p_pid integer, p_label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE _tries integer := 0;
BEGIN
  WHILE NOT EXISTS (SELECT 1 FROM pg_locks WHERE pid = p_pid AND NOT granted) LOOP
    _tries := _tries + 1;
    IF _tries > 200 THEN RAISE EXCEPTION 'FAIL %: the session never waited', p_label; END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
END $$;

CREATE EXTENSION IF NOT EXISTS dblink;

-- Q2 carries Q1's number (section 4) and Q1 is credited: the number goes, or
-- the decision below would be refused as a repeat (section 11 tests that).
-- Its own statement, so it is committed before the other sessions look.
SELECT public.admin_topup_set_transfer_no('d3000000-0000-4000-8000-000000000002', 'e3000000-0000-4000-8000-000000000001', '');

-- A night receipt nobody has heard of yet, for the sweep.
SELECT pg_temp.receipt('d3000000-0000-4000-8000-000000000031', 'f3000000-0000-4000-8000-000000000401', 31000, 'qi_card', '2026-11-22 00:00+00');

DO $$
DECLARE
  _conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
      current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
  q2 constant text := 'd3000000-0000-4000-8000-000000000002';
  q3 constant text := 'd3000000-0000-4000-8000-000000000003';
  r31 constant text := 'd3000000-0000-4000-8000-000000000031';
  _other_pid integer;
  _r jsonb;
  _first jsonb;
  _swept integer;
BEGIN
  PERFORM dblink_connect('staff', _conn);
  PERFORM dblink_connect('other', _conn);
  SELECT pid INTO _other_pid FROM dblink('other', 'SELECT pg_backend_pid()') AS t(pid integer);

  -- Ali's claim on Q2 is open. Sara's note on Q2 does not wait for it.
  PERFORM dblink_exec('staff', 'BEGIN');
  SELECT r::jsonb INTO _r FROM dblink('staff', format(
      'SELECT public.admin_topup_claim(%L, ''e3000000-0000-4000-8000-000000000001'', ''Ali'', true)::text', q2)) AS t(r text);
  PERFORM pg_temp.check(_r->>'success' = 'true', 'Ali claims Q2: ' || _r::text);
  PERFORM dblink_exec('other', 'SET lock_timeout = ''3s''');
  BEGIN
    PERFORM * FROM dblink('other', format('SELECT 1 FROM public.wallet_topup_requests WHERE id = %L FOR KEY SHARE', q2)) AS t(x integer);
    SELECT r::jsonb INTO _r FROM dblink('other', format(
        'SELECT public.admin_topup_add_note(%L, ''e3000000-0000-4000-8000-000000000002'', ''Sara'', ''Looking at it too'', gen_random_uuid())::text', q2))
        AS t(r text);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FAIL a new row on a claimed receipt waited for the claim: %', SQLERRM;
  END;
  PERFORM pg_temp.check(_r->>'success' = 'true', 'Sara''s note beside Ali''s open claim: ' || _r::text);
  -- A decision still waits for the claim: the two never cross.
  PERFORM dblink_exec('other', 'RESET lock_timeout');
  PERFORM dblink_send_query('other', format(
      'SELECT public.decide_wallet_topup_request(%L, true, ''e3000000-0000-4000-8000-000000000002'')::text', q2));
  PERFORM pg_temp.wait_for(_other_pid, 'a decision beside an open claim');
  PERFORM dblink_exec('staff', 'COMMIT');
  SELECT r::jsonb INTO _r FROM dblink_get_result('other') AS t(r text);
  PERFORM * FROM dblink_get_result('other') AS t(r text);
  PERFORM pg_temp.check(_r->>'success' = 'true', 'the decision goes through once the claim is in: ' || _r::text);

  -- Sara's transfer number on Q3 is open. Ali's note on Q3 does not wait for it.
  PERFORM dblink_exec('staff', 'BEGIN');
  SELECT r::jsonb INTO _r FROM dblink('staff', format(
      'SELECT public.admin_topup_set_transfer_no(%L, ''e3000000-0000-4000-8000-000000000002'', ''887766'')::text', q3)) AS t(r text);
  PERFORM pg_temp.check(_r->>'success' = 'true', 'Sara types Q3''s number: ' || _r::text);
  PERFORM dblink_exec('other', 'SET lock_timeout = ''3s''');
  BEGIN
    SELECT r::jsonb INTO _r FROM dblink('other', format(
        'SELECT public.admin_topup_add_note(%L, ''e3000000-0000-4000-8000-000000000001'', ''Ali'', ''Bank app shows it'', gen_random_uuid())::text', q3))
        AS t(r text);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FAIL a note waited for an open transfer number: %', SQLERRM;
  END;
  PERFORM pg_temp.check(_r->>'success' = 'true', 'Ali''s note beside Sara''s open number: ' || _r::text);
  PERFORM dblink_exec('staff', 'COMMIT');
  PERFORM dblink_exec('other', 'RESET lock_timeout');

  -- The sweep while a claim on an unheard receipt is open: it waits for the
  -- claim's new row, then both are kept.
  PERFORM dblink_exec('staff', 'BEGIN');
  SELECT r::jsonb INTO _r FROM dblink('staff', format(
      'SELECT public.admin_topup_claim(%L, ''e3000000-0000-4000-8000-000000000001'', ''Ali'')::text', r31)) AS t(r text);
  PERFORM pg_temp.check(_r->>'success' = 'true', 'Ali claims the night receipt: ' || _r::text);
  PERFORM dblink_send_query('other', 'SELECT public.topup_alert_waiting(''2026-11-22 07:00+00'')');
  PERFORM pg_temp.wait_for(_other_pid, 'the sweep beside an open claim');
  PERFORM dblink_exec('staff', 'COMMIT');
  SELECT n INTO _swept FROM dblink_get_result('other') AS t(n integer);
  PERFORM * FROM dblink_get_result('other') AS t(n integer);
  PERFORM pg_temp.check(_swept >= 1, 'the sweep went through: ' || _swept);

  -- Two presses of one note at once (a double click): one note.
  PERFORM dblink_exec('staff', 'BEGIN');
  SELECT r::jsonb INTO _first FROM dblink('staff', format(
      'SELECT public.admin_topup_add_note(%L, ''e3000000-0000-4000-8000-000000000002'', ''Sara'', ''Twin'', ''c3000000-0000-4000-8000-000000000002'')::text', q3))
      AS t(r text);
  PERFORM dblink_send_query('other', format(
      'SELECT public.admin_topup_add_note(%L, ''e3000000-0000-4000-8000-000000000002'', ''Sara'', ''Twin'', ''c3000000-0000-4000-8000-000000000002'')::text', q3));
  PERFORM pg_temp.wait_for(_other_pid, 'the twin press waits for the first');
  PERFORM dblink_exec('staff', 'COMMIT');
  SELECT r::jsonb INTO _r FROM dblink_get_result('other') AS t(r text);
  PERFORM * FROM dblink_get_result('other') AS t(r text);
  PERFORM pg_temp.check(_first->>'repeat' = 'false' AND _r->>'repeat' = 'true' AND _r->'note'->>'id' = _first->'note'->>'id',
    'the twin press finds the first one''s note: ' || _first::text || ' then ' || _r::text);

  PERFORM dblink_disconnect('staff');
  PERFORM dblink_disconnect('other');
END $$;

SELECT pg_temp.check((SELECT claimed_by = 'e3000000-0000-4000-8000-000000000001' AND alerted_at = '2026-11-22 07:00+00'
                        FROM public.wallet_topup_checks WHERE request_id = 'd3000000-0000-4000-8000-000000000031'),
  'the night receipt keeps Ali''s claim and the sweep''s mark');
SELECT pg_temp.check((SELECT claimed_by FROM public.wallet_topup_checks WHERE request_id = 'd3000000-0000-4000-8000-000000000002')
                       = 'e3000000-0000-4000-8000-000000000001'
                     AND (SELECT outcome FROM public.wallet_topup_requests WHERE id = 'd3000000-0000-4000-8000-000000000002') = 'approved'
                     AND EXISTS (SELECT 1 FROM public.wallet_topup_notes WHERE request_id = 'd3000000-0000-4000-8000-000000000002'
                                    AND body = 'Looking at it too'),
  'Q2: the claim, the note and the decision all stand');
SELECT pg_temp.check((SELECT transfer_no FROM public.wallet_topup_checks WHERE request_id = 'd3000000-0000-4000-8000-000000000003') = '887766'
                     AND (SELECT count(*) FROM public.wallet_topup_notes WHERE client_request_id = 'c3000000-0000-4000-8000-000000000002') = 1,
  'Q3: the number stands, and the twin press wrote one note');

-- ---------------------------------------------------------------------------
-- 9. A receipt's credit and a card payment's credit are written once, by an
--    index and not only by the code that writes them (security audit round 4,
--    MD-05). Other kinds of row with the same reference are not in its way.
DO $$
DECLARE
  shop uuid := 'f3000000-0000-4000-8000-000000000401';
  ref text;
BEGIN
  FOREACH ref IN ARRAY ARRAY['topup_request:index-test', 'qi_payment:index-test'] LOOP
    INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id)
    VALUES (shop, 'topup', 1000, 1000, ref);
    BEGIN
      INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id)
      VALUES (shop, 'topup', 1000, 2000, ref);
      RAISE EXCEPTION 'FAIL % was credited twice', ref;
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    -- Taking money back under the same reference is a different row type.
    INSERT INTO public.wallet_transactions (tenant_id, type, amount_iqd, balance_after_iqd, reference_id)
    VALUES (shop, 'refund', -1000, 0, ref);
  END LOOP;
  PERFORM pg_temp.check((SELECT count(*) FROM public.wallet_transactions WHERE reference_id LIKE '%:index-test') = 4,
    'one credit and one refund for each reference');
END $$;

-- ---------------------------------------------------------------------------
-- 11. A receipt already credited is not credited again, unless a super admin
--     says why (Ali's rule of 30 Nov; security audit round 4, MD-03). The
--     same transfer number staff typed, or the same file, on another receipt
--     that was approved. A refused or waiting one does not count.
CREATE FUNCTION pg_temp.rid(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('d3000000-0000-4000-8000-0000000001' || lpad(n::text, 2, '0'))::uuid;
$$;
CREATE FUNCTION pg_temp.bal(p_tenant uuid) RETURNS numeric LANGUAGE sql AS $$
  SELECT balance_iqd FROM public.wallet WHERE tenant_id = p_tenant;
$$;

DO $$
DECLARE
  a constant uuid := 'f3000000-0000-4000-8000-000000000401';
  b constant uuid := 'f3000000-0000-4000-8000-000000000402';
  ali constant uuid := 'e3000000-0000-4000-8000-000000000001';
  sara constant uuid := 'e3000000-0000-4000-8000-000000000002';
  gone constant uuid := 'e3000000-0000-4000-8000-000000000003';
  res jsonb;
  bad text;
  bal_b numeric;
  n public.wallet_topup_notes%ROWTYPE;
BEGIN
  -- R1 is credited first, with its number and the file the console read.
  PERFORM pg_temp.receipt(pg_temp.rid(1), a, 10000, 'qi_card', now() - interval '3 hours');
  PERFORM pg_temp.receipt(pg_temp.rid(2), b, 12000, 'zain_cash', now() - interval '2 hours');
  PERFORM public.admin_topup_set_transfer_no(pg_temp.rid(1), sara, 'rep-1001');
  PERFORM public.admin_topup_set_transfer_no(pg_temp.rid(2), sara, 'REP 1001');
  res := public.decide_wallet_topup_request(pg_temp.rid(1), true, sara, NULL, NULL, false, repeat('7', 64));
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->'overridden' = 'false'::jsonb, 'R1 credited, nothing to override: ' || res::text);
  PERFORM pg_temp.check((SELECT file_sha256 FROM public.wallet_topup_requests WHERE id = pg_temp.rid(1)) = repeat('7', 64),
    'R1 keeps the hash the console read');

  -- R2 has R1's number, from another shop: refused, nothing moves.
  bal_b := pg_temp.bal(b);
  res := public.decide_wallet_topup_request(pg_temp.rid(2), true, sara);
  PERFORM pg_temp.check(res->>'success' = 'false' AND res->>'error' = 'repeat_receipt' AND res->'can_override' = 'false'::jsonb
                        AND jsonb_array_length(res->'repeats') = 1 AND res->'repeats'->0->>'id' = pg_temp.rid(1)::text
                        AND res->'repeats'->0->>'same_transfer_no' = 'true' AND res->'repeats'->0->>'same_file' = 'false'
                        AND res->'repeats'->0->>'same_shop' = 'false' AND (res->'repeats'->0->>'display_id')::int = 401
                        AND res->'repeats'->0->>'business_name' = 'Shop A' AND (res->'repeats'->0->>'credited_iqd')::int = 10000,
    'support cannot credit R2: ' || res::text);
  PERFORM pg_temp.check(pg_temp.bal(b) = bal_b AND NOT EXISTS (SELECT 1 FROM public.wallet_transactions WHERE reference_id = 'topup_request:' || pg_temp.rid(2))
                        AND (SELECT outcome FROM public.wallet_topup_requests WHERE id = pg_temp.rid(2)) IS NULL
                        AND NOT EXISTS (SELECT 1 FROM public.notifications WHERE group_key = 'wallet.topup:' || pg_temp.rid(2)),
    'a refused repeat credited nothing and told the shop nothing');

  -- Nor take the number off and credit it as new (20261224145058): clearing
  -- or changing a number that was already credited is a super admin's.
  FOREACH bad IN ARRAY ARRAY['', 'REP1002'] LOOP
    SET LOCAL ROLE service_role;
    res := public.admin_topup_set_transfer_no('d3000000-0000-4000-8000-000000000102', sara, bad);
    RESET ROLE;
    PERFORM pg_temp.check(res->>'success' = 'false' AND res->>'error' = 'repeat_needs_super_admin',
      'support moved a credited number to "' || bad || '": ' || res::text);
  END LOOP;
  PERFORM pg_temp.check((SELECT transfer_no FROM public.wallet_topup_checks WHERE request_id = pg_temp.rid(2)) = 'REP1001',
    'a refused change moved the number');
  -- The same number again is no change: allowed, and no second row in the log.
  res := public.admin_topup_set_transfer_no(pg_temp.rid(2), sara, 'rep 1001');
  PERFORM pg_temp.check(res->>'success' = 'true', 'the same number refused: ' || res::text);
  PERFORM pg_temp.check((SELECT count(*) FROM public.admin_activity_logs l
                          WHERE l.action = 'set_transfer_number' AND l.details->>'request_id' = pg_temp.rid(2)::text) = 1,
    'the number is logged once, by whoever typed it');
  PERFORM pg_temp.check(EXISTS (SELECT 1 FROM public.admin_activity_logs l
                          WHERE l.action = 'set_transfer_number' AND l.details->>'request_id' = pg_temp.rid(2)::text
                            AND l.admin_user_id = sara AND l.tenant_id = b AND l.actor_email IS NOT NULL
                            AND l.details->>'transfer_no' = 'REP1001' AND l.details->'from' = 'null'::jsonb
                            AND (l.details->>'same_number_receipts')::int = 1 AND (l.details->>'other_shop_receipts')::int = 1),
    'the log names the staff member, the shop and the number');
  -- A super admin may, and the log keeps the old number.
  res := public.admin_topup_set_transfer_no(pg_temp.rid(2), ali, '');
  PERFORM pg_temp.check(res->>'success' = 'true', 'a super admin was refused: ' || res::text);
  PERFORM pg_temp.check(EXISTS (SELECT 1 FROM public.admin_activity_logs l
                          WHERE l.action = 'set_transfer_number' AND l.admin_user_id = ali
                            AND l.details->>'request_id' = pg_temp.rid(2)::text
                            AND l.details->>'from' = 'REP1001' AND l.details->'transfer_no' = 'null'::jsonb),
    'the cleared number is not in the log');
  PERFORM public.admin_topup_set_transfer_no(pg_temp.rid(2), sara, 'REP1001');

  -- Support cannot override. A super admin needs a reason of 3 to 300 characters.
  res := public.decide_wallet_topup_request(pg_temp.rid(2), true, sara, NULL, NULL, false, NULL, 'The bank app shows two transfers');
  PERFORM pg_temp.check(res->>'error' = 'override_needs_super_admin', 'support overriding: ' || res::text);
  -- The console's flag alone does not make a support login a super admin.
  res := public.decide_wallet_topup_request(pg_temp.rid(2), true, sara, NULL, NULL, true, NULL, 'The bank app shows two transfers');
  PERFORM pg_temp.check(res->>'error' = 'override_needs_super_admin', 'support with the flag overriding: ' || res::text);
  BEGIN
    PERFORM public.decide_wallet_topup_request(pg_temp.rid(2), true, gone, NULL, NULL, false, NULL, 'The bank app shows two transfers');
    RAISE EXCEPTION 'FAIL a removed staff member overrode';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  res := public.decide_wallet_topup_request(pg_temp.rid(2), true, ali);
  PERFORM pg_temp.check(res->>'error' = 'repeat_receipt' AND res->'can_override' = 'true'::jsonb, 'a super admin is told they may: ' || res::text);
  res := public.decide_wallet_topup_request(pg_temp.rid(2), true, ali, NULL, NULL, true, NULL, '  no ');
  PERFORM pg_temp.check(res->>'error' = 'override_reason_required', 'a reason of 2 letters: ' || res::text);
  res := public.decide_wallet_topup_request(pg_temp.rid(2), true, ali, NULL, NULL, true, NULL, repeat('x', 301));
  PERFORM pg_temp.check(res->>'error' = 'override_reason_required', 'a reason of 301 letters: ' || res::text);

  res := public.decide_wallet_topup_request(pg_temp.rid(2), true, ali, NULL, NULL, true, NULL, '  Two transfers, one number: the bank app shows both  ');
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->'overridden' = 'true'::jsonb AND (res->>'credited')::int = 12000,
    'a super admin approved it with a reason: ' || res::text);
  PERFORM pg_temp.check(pg_temp.bal(b) = bal_b + 12000, 'R2 credited once');
  SELECT * INTO n FROM public.wallet_topup_notes WHERE request_id = pg_temp.rid(2);
  PERFORM pg_temp.check(n.admin_name = 'ali@example.test' AND n.admin_user_id = ali
                        AND n.body = 'Approved although the transfer number or the file was already credited on another receipt: Two transfers, one number: the bank app shows both',
    'the reason is a team note under the staff member''s email on file: ' || to_jsonb(n)::text);
  PERFORM pg_temp.check((SELECT count(*) FROM public.wallet_topup_notes WHERE request_id = pg_temp.rid(2)) = 1, 'one note');

  -- The same file, with a browser hash that was made up: the console's hash decides.
  PERFORM pg_temp.receipt(pg_temp.rid(3), b, 5000, 'qi_card', now() - interval '100 minutes');
  UPDATE public.wallet_topup_requests SET receipt_sha256 = repeat('e', 64) WHERE id = pg_temp.rid(3);
  res := public.decide_wallet_topup_request(pg_temp.rid(3), true, sara, NULL, NULL, false, repeat('7', 64));
  PERFORM pg_temp.check(res->>'error' = 'repeat_receipt' AND res->'repeats'->0->>'id' = pg_temp.rid(1)::text
                        AND res->'repeats'->0->>'same_file' = 'true' AND res->'repeats'->0->>'same_transfer_no' = 'false',
    'R1''s file under a made-up browser hash: ' || res::text);
  -- Without the console's hash (the console before this change), the browser's counts.
  PERFORM pg_temp.receipt(pg_temp.rid(4), b, 5000, 'qi_card', now() - interval '99 minutes');
  UPDATE public.wallet_topup_requests SET receipt_sha256 = repeat('7', 64) WHERE id = pg_temp.rid(4);
  res := public.decide_wallet_topup_request(pg_temp.rid(4), true, sara);
  PERFORM pg_temp.check(res->>'error' = 'repeat_receipt' AND res->'repeats'->0->>'same_file' = 'true', 'the browser''s hash alone: ' || res::text);
  -- An approved receipt with only a browser hash (before the console kept its own) still blocks the same file.
  PERFORM pg_temp.receipt(pg_temp.rid(5), a, 5000, 'qi_card', now() - interval '98 minutes');
  UPDATE public.wallet_topup_requests SET receipt_sha256 = repeat('9', 64) WHERE id = pg_temp.rid(5);
  res := public.decide_wallet_topup_request(pg_temp.rid(5), true, sara);
  PERFORM pg_temp.check(res->>'success' = 'true' AND (SELECT file_sha256 FROM public.wallet_topup_requests WHERE id = pg_temp.rid(5)) IS NULL,
    'R5 credited with no hash from the console: ' || res::text);
  PERFORM pg_temp.receipt(pg_temp.rid(6), b, 5000, 'qi_card', now() - interval '97 minutes');
  res := public.decide_wallet_topup_request(pg_temp.rid(6), true, sara, NULL, NULL, false, repeat('9', 64));
  PERFORM pg_temp.check(res->>'error' = 'repeat_receipt' AND res->'repeats'->0->>'id' = pg_temp.rid(5)::text, 'R5''s browser hash blocks R6: ' || res::text);
  -- A hash that is not a lower-case SHA-256 is refused before anything else.
  res := public.decide_wallet_topup_request(pg_temp.rid(6), true, sara, NULL, NULL, false, 'not-a-hash');
  PERFORM pg_temp.check(res->>'error' = 'bad_file_hash', 'a bad hash: ' || res::text);
  res := public.decide_wallet_topup_request(pg_temp.rid(6), true, sara, NULL, NULL, false, repeat('A', 64));
  PERFORM pg_temp.check(res->>'error' = 'bad_file_hash', 'an upper-case hash: ' || res::text);

  -- A receipt that was only refused does not block: the shop sends the real one, with the same number.
  PERFORM pg_temp.receipt(pg_temp.rid(7), a, 8000, 'qi_card', now() - interval '96 minutes');
  PERFORM pg_temp.receipt(pg_temp.rid(8), a, 8000, 'qi_card', now() - interval '95 minutes');
  PERFORM public.admin_topup_set_transfer_no(pg_temp.rid(7), sara, 'RET7007');
  PERFORM public.admin_topup_set_transfer_no(pg_temp.rid(8), sara, 'RET7007');
  res := public.decide_wallet_topup_request(pg_temp.rid(7), false, sara, NULL, 'The picture is cut off');
  PERFORM pg_temp.check(res->>'outcome' = 'rejected', 'R7 refused: ' || res::text);
  res := public.decide_wallet_topup_request(pg_temp.rid(8), true, sara, NULL, NULL, false, repeat('8', 64));
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->'overridden' = 'false'::jsonb, 'R8 after the refused R7: ' || res::text);

  -- Two waiting receipts with one number: the first credited is not blocked; the second then is.
  PERFORM pg_temp.receipt(pg_temp.rid(9), a, 6000, 'qi_card', now() - interval '94 minutes');
  PERFORM pg_temp.receipt(pg_temp.rid(10), b, 6000, 'qi_card', now() - interval '93 minutes');
  PERFORM public.admin_topup_set_transfer_no(pg_temp.rid(9), sara, 'TWIN9009');
  PERFORM public.admin_topup_set_transfer_no(pg_temp.rid(10), sara, 'TWIN9009');
  res := public.decide_wallet_topup_request(pg_temp.rid(10), true, sara);
  PERFORM pg_temp.check(res->>'success' = 'true', 'the first of two waiting twins: ' || res::text);
  res := public.decide_wallet_topup_request(pg_temp.rid(9), true, sara);
  PERFORM pg_temp.check(res->>'error' = 'repeat_receipt' AND res->'repeats'->0->>'id' = pg_temp.rid(10)::text, 'the second twin: ' || res::text);

  -- A reason sent with nothing to override is not kept; refusing never needs one.
  PERFORM pg_temp.receipt(pg_temp.rid(11), a, 7000, 'qi_card', now() - interval '92 minutes');
  res := public.decide_wallet_topup_request(pg_temp.rid(11), true, ali, NULL, NULL, false, NULL, 'Just in case');
  PERFORM pg_temp.check(res->>'success' = 'true' AND res->'overridden' = 'false'::jsonb
                        AND NOT EXISTS (SELECT 1 FROM public.wallet_topup_notes WHERE request_id = pg_temp.rid(11)),
    'no repeat, no note: ' || res::text);
  res := public.decide_wallet_topup_request(pg_temp.rid(9), false, sara, NULL, 'This number was credited on another receipt');
  PERFORM pg_temp.check(res->>'outcome' = 'rejected', 'a repeat can always be refused: ' || res::text);
  PERFORM pg_temp.check((SELECT count(*) FROM public.wallet_topup_notes WHERE body LIKE 'Approved although%') = 1, 'only R2''s override left a note');
END $$;

-- Two staff approve receipts with one number at the same moment: the second
-- waits for the first and is then refused, not credited beside it. The two
-- receipts are set up in their own statements so the other sessions see them.
SELECT pg_temp.receipt(pg_temp.rid(21), 'f3000000-0000-4000-8000-000000000401', 9000, 'qi_card', now() - interval '60 minutes');
SELECT pg_temp.receipt(pg_temp.rid(22), 'f3000000-0000-4000-8000-000000000402', 9000, 'qi_card', now() - interval '59 minutes');
SELECT public.admin_topup_set_transfer_no(pg_temp.rid(21), 'e3000000-0000-4000-8000-000000000002', 'RACE0001');
SELECT public.admin_topup_set_transfer_no(pg_temp.rid(22), 'e3000000-0000-4000-8000-000000000002', 'RACE0001');
DO $$
DECLARE
  _conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
      current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
  _other_pid integer;
  _first jsonb;
  _second jsonb;
BEGIN
  PERFORM dblink_connect('first', _conn);
  PERFORM dblink_connect('second', _conn);
  SELECT pid INTO _other_pid FROM dblink('second', 'SELECT pg_backend_pid()') AS t(pid integer);

  PERFORM dblink_exec('first', 'BEGIN');
  SELECT r::jsonb INTO _first FROM dblink('first', format(
      'SELECT public.decide_wallet_topup_request(%L, true, ''e3000000-0000-4000-8000-000000000002'')::text', pg_temp.rid(21))) AS t(r text);
  PERFORM pg_temp.check(_first->>'success' = 'true', 'the first approval, not yet committed: ' || _first::text);
  PERFORM dblink_send_query('second', format(
      'SELECT public.decide_wallet_topup_request(%L, true, ''e3000000-0000-4000-8000-000000000001'')::text', pg_temp.rid(22)));
  PERFORM pg_temp.wait_for(_other_pid, 'the second approval of one number');
  PERFORM dblink_exec('first', 'COMMIT');
  SELECT r::jsonb INTO _second FROM dblink_get_result('second') AS t(r text);
  PERFORM * FROM dblink_get_result('second') AS t(r text);
  PERFORM pg_temp.check(_second->>'error' = 'repeat_receipt' AND _second->'repeats'->0->>'id' = pg_temp.rid(21)::text,
    'the second approval saw the first: ' || _second::text);
  PERFORM pg_temp.check((SELECT count(*) FROM public.wallet_transactions WHERE reference_id IN
      ('topup_request:' || pg_temp.rid(21), 'topup_request:' || pg_temp.rid(22))) = 1, 'one credit for the number');
  PERFORM dblink_disconnect('first');
  PERFORM dblink_disconnect('second');
END $$;

-- As the admin app calls them: with the service role's own rights.
-- The view they read is no shop's.
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.admin_money_in_day('2025-11-23'), public.admin_shops_needing_money();
ROLLBACK;
SELECT pg_temp.check(NOT has_table_privilege('anon', 'public.admin_money_in_facts', 'SELECT')
                     AND NOT has_table_privilege('authenticated', 'public.admin_money_in_facts', 'SELECT'),
  'no shop reads the money in view');

-- Close the day (20261224190300): 5 Dec 2025 in Baghdad. A receipt sent at 23:50
-- and approved the next morning is the first day's, one still waiting and one
-- refused are told apart, and an old day keeps the last seven beside it.
INSERT INTO public.wallet_topup_requests (id, tenant_id, requested_by, amount_iqd, method, receipt_path, created_at) VALUES
  ('d9000000-0000-4000-8000-000000000071', 'f3000000-0000-4000-8000-000000000402', 'e3000000-0000-4000-8000-0000000000a1', 25000, 'qi_card',
   'f3000000-0000-4000-8000-000000000402/d9000000-0000-4000-8000-000000000071.jpg', '2025-12-05 23:50+03'),
  ('d9000000-0000-4000-8000-000000000072', 'f3000000-0000-4000-8000-000000000402', 'e3000000-0000-4000-8000-0000000000a1', 9000, 'zain_cash',
   'f3000000-0000-4000-8000-000000000402/d9000000-0000-4000-8000-000000000072.jpg', '2025-12-05 12:00+03');
INSERT INTO public.wallet_topup_requests (tenant_id, requested_by, amount_iqd, method, receipt_path, created_at, decided_at, decided_by, outcome, reject_reason) VALUES
  ('f3000000-0000-4000-8000-000000000402', 'e3000000-0000-4000-8000-0000000000a1', 7000, 'qi_card',
   'f3000000-0000-4000-8000-000000000402/d9000000-0000-4000-8000-000000000073.jpg', '2025-12-05 13:00+03', '2025-12-05 14:00+03',
   'e3000000-0000-4000-8000-000000000002', 'rejected', 'Photo is unclear');
SELECT pg_temp.check((public.decide_wallet_topup_request('d9000000-0000-4000-8000-000000000071', true, 'e3000000-0000-4000-8000-000000000001'))->>'success' = 'true', 'approved the next day');
CREATE FUNCTION pg_temp.close_day(_day text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT d FROM jsonb_array_elements(public.admin_money_close(_day::date)->'days') d WHERE d->>'day' = _day $$;
SELECT pg_temp.check(pg_temp.close_day('2025-12-05')->'ours' = '{"qi": {"in_iqd": 25000, "waiting_iqd": 0, "refused_iqd": 7000}, "zain": {"in_iqd": 0, "waiting_iqd": 9000, "refused_iqd": 0}}'
    AND pg_temp.close_day('2025-12-05')->'close' = 'null', 'the day the shop sent it: ' || pg_temp.close_day('2025-12-05')::text);
-- The day's receipts one by one, in the order the shops sent them, each as its sum counts it and with its own file.
SELECT pg_temp.check((SELECT array_agg(concat_ws(' ', r->>'shop', r->>'app', r->>'state', r->>'iqd', right(r->>'receipt_path', 7)) ORDER BY n)
                        FROM jsonb_array_elements(public.admin_money_close('2025-12-05')->'receipts') WITH ORDINALITY a(r, n))
    = ARRAY['Shop B zain waiting 9000 072.jpg', 'Shop B qi refused 7000 073.jpg', 'Shop B qi in 25000 071.jpg'],
  'the receipts behind the day: ' || (public.admin_money_close('2025-12-05')->'receipts')::text);
-- Money added by hand names no app: told beside them, as the day's own page counts it. A card payment is a line of the Qi app.
SELECT pg_temp.check(pg_temp.close_day('2025-11-20')->'by_hand_iqd' =
      (SELECT s->'iqd' FROM jsonb_array_elements(public.admin_money_in_day('2025-11-20')->'by_source') s WHERE s->>'source' = 'by_hand')
    AND pg_temp.close_day('2025-12-05')->>'by_hand_iqd' = '0', 'added by hand: ' || pg_temp.close_day('2025-11-20')::text);
SELECT pg_temp.check(EXISTS (SELECT 1 FROM jsonb_array_elements(public.admin_money_close('2025-11-20')->'receipts') r
                              WHERE r @> '{"online": true, "app": "qi", "state": "in", "iqd": 15000, "shop": "Shop A", "receipt_path": null}'), 'a card payment is in the list, with no file');
SELECT pg_temp.check(jsonb_array_length(public.admin_money_close('2025-12-05')->'days') = 8
    AND jsonb_array_length(public.admin_money_close()->'days') = 7, 'the last seven days, and the day asked');

BEGIN;
SET LOCAL ROLE service_role;
SELECT public.admin_money_close_save('e3000000-0000-4000-8000-000000000002', '2025-12-05', 50000, 9000, '  Someone sent no receipt ');
COMMIT;
SELECT pg_temp.check(pg_temp.close_day('2025-12-05')->'close' @> '{"qi_iqd": 50000, "zain_iqd": 9000, "note": "Someone sent no receipt", "closed_by": "sara"}',
  'closed: ' || pg_temp.close_day('2025-12-05')::text);
SELECT public.admin_money_close_save('e3000000-0000-4000-8000-000000000001', '2025-12-05', 25000, 9000);
SELECT pg_temp.check((SELECT count(*) = 1 AND bool_and(qi_iqd = 25000 AND note IS NULL) FROM public.money_day_closes)
    AND (SELECT count(*) = 2 AND bool_or(details @> '{"day": "2025-12-05", "apps_iqd": 59000, "ours_iqd": 25000, "matches": false}')
           FROM public.admin_activity_logs WHERE action = 'money_day_closed'), 'closing again corrects it, each time in the staff log');
-- The same total with each app off by as much is no match; each app right is.
SELECT public.admin_money_close_save('e3000000-0000-4000-8000-000000000001', '2025-12-05', 0, 25000);
SELECT public.admin_money_close_save('e3000000-0000-4000-8000-000000000001', '2025-12-05', 25000, 0);
SELECT pg_temp.check((SELECT array_agg((details ->> 'matches')::boolean ORDER BY (details ->> 'matches')) = '{f,f,f,t}' AND count(*) = 4
                        FROM public.admin_activity_logs WHERE action = 'money_day_closed'), 'an app with its own difference is not covered by the other');
-- What the photo says wins over when and as what the shop sent it: paid on the
-- 4th by Zain Cash, sent after midnight as Qi. A day far off is a misread.
INSERT INTO public.wallet_topup_reads (request_id, state, model, app, paid_on) VALUES
  ('d9000000-0000-4000-8000-000000000071', 'read', 'test', 'zain_cash', '2025-12-04'),
  ('d9000000-0000-4000-8000-000000000072', 'read', 'test', 'other', '2025-05-12');
SELECT pg_temp.check(pg_temp.close_day('2025-12-04')->'ours'->'zain'->>'in_iqd' = '25000'
    AND pg_temp.close_day('2025-12-05')->'ours'->'qi'->>'in_iqd' = '0'
    AND pg_temp.close_day('2025-12-05')->'ours'->'zain'->>'waiting_iqd' = '9000', 'by the day and the app on the photo');
DELETE FROM public.wallet_topup_reads WHERE request_id IN ('d9000000-0000-4000-8000-000000000071', 'd9000000-0000-4000-8000-000000000072');
DO $$
BEGIN
  PERFORM public.admin_money_close_save('e3000000-0000-4000-8000-000000000001', current_date + 2, 0, 0);
  RAISE EXCEPTION 'FAILED: a day to come was closed';
EXCEPTION WHEN SQLSTATE 'P0001' THEN
  PERFORM pg_temp.check(SQLERRM = 'close_day_not_yet', SQLERRM);
END $$;
DO $$
BEGIN
  PERFORM public.admin_money_close_save('e3000000-0000-4000-8000-000000000003', '2025-12-05', 0, 0);
  RAISE EXCEPTION 'FAILED: a removed staff member closed a day';
EXCEPTION WHEN insufficient_privilege OR SQLSTATE 'P0001' THEN
  PERFORM pg_temp.check(SQLERRM NOT LIKE 'FAILED%', SQLERRM);
END $$;
SELECT pg_temp.check(NOT has_table_privilege('authenticated', 'public.money_day_closes', 'SELECT')
    AND NOT has_table_privilege('anon', 'public.money_day_closes', 'SELECT'), 'no shop reads the closes');
