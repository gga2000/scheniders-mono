-- Prime self-serve link (Fermi A3, 20261116034713), with the WhatsApp code
-- proof for an existing account (D-01) and the staff approval rules (F-01),
-- 20261129211322 and 20261129224711; wrong tries counted per asking store
-- (TI-R3-03, 20261130031123); every unproven link a super admin's, decided
-- from admin_users (D-01 rest, 20261130031123 and 20261130033318).
-- AA: a store already linked to Prime account 07779703832 (shop 48522).
-- S, T, V, W, X, N: stores asking to link. U: the store admin.
-- Staff: Z (…0f) an active super admin, Y (…0e) support staff, Q (…0d) a
-- super admin whose console access was switched off.

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.raised(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE _state text;
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS _state = RETURNED_SQLSTATE;
  RETURN _state;
END $$;
-- A checked request: the Prime account and shops the server found.
CREATE FUNCTION pg_temp.request(p_tenant text, p_login text, p_shop integer, p_shops jsonb DEFAULT NULL)
RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.prime_link_requests (tenant_id, requested_by, prime_phone, prime_login_id, prime_shop_id, prime_shops, checked_at)
  VALUES (p_tenant::uuid, '70000000-0000-4000-8000-000000000001', '07701234567', p_login, p_shop, p_shops, now())
  RETURNING id;
$$;
CREATE FUNCTION pg_temp.link(p_request uuid, p_shop integer DEFAULT NULL, p_by text DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.link_prime_request(p_request, p_shop, p_by::uuid);
$$;
-- What prime_link_code_check keeps after a right code (the store proved the account).
CREATE FUNCTION pg_temp.prove(p_request uuid) RETURNS void LANGUAGE sql AS $$
  UPDATE public.prime_link_requests SET code_verified_login = prime_login_id, code_verified_at = now() WHERE id = p_request;
$$;
CREATE FUNCTION pg_temp.h(p text) RETURNS text LANGUAGE sql AS $$ SELECT repeat(p, 64) $$;
-- The server sends a code: the request names the phone, the code row keeps its hash.
CREATE FUNCTION pg_temp.send(p_request uuid, p_phone text, p_hash text, p_expires interval DEFAULT interval '10 minutes')
RETURNS void LANGUAGE sql AS $$
  UPDATE public.prime_link_requests SET code_phone = p_phone, outcome = 'needs_code' WHERE id = p_request;
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, expires_at, created_at)
  SELECT id, tenant_id, prime_login_id, p_phone, p_hash, now() + p_expires, clock_timestamp() FROM public.prime_link_requests WHERE id = p_request;
$$;
CREATE FUNCTION pg_temp.try(p_request uuid, p_tenant text, p_hash text) RETURNS text LANGUAGE sql AS $$
  SELECT public.prime_link_code_check(p_request, p_tenant::uuid, p_hash);
$$;
-- p_may_override: the console's super admin right (share an account, or link one without its code).
-- Z approves: true is a super admin's approval, false a support member's.
CREATE FUNCTION pg_temp.approve(p_request uuid, p_may_override boolean, p_reason text, p_shop integer DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.approve_prime_link_request(p_request, p_shop, '70000000-0000-4000-8000-00000000000f', p_may_override, p_reason);
$$;
-- Another staff member approves, passing whatever flag the console sent.
CREATE FUNCTION pg_temp.approve_by(p_request uuid, p_by text, p_may_override boolean, p_reason text, p_shop integer DEFAULT NULL)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.approve_prime_link_request(p_request, p_shop, p_by::uuid, p_may_override, p_reason);
$$;

INSERT INTO auth.users (id) VALUES ('70000000-0000-4000-8000-000000000001'), ('70000000-0000-4000-8000-00000000000f'),
  ('70000000-0000-4000-8000-00000000000e'), ('70000000-0000-4000-8000-00000000000d');
INSERT INTO public.admin_users (user_id, admin_role, is_active) VALUES
  ('70000000-0000-4000-8000-00000000000f', 'super_admin', true),
  ('70000000-0000-4000-8000-00000000000e', 'support_staff', true),
  ('70000000-0000-4000-8000-00000000000d', 'super_admin', false);
INSERT INTO public.tenants (id, business_name, slug) VALUES
  ('60000000-0000-4000-8000-000000000001', 'S', 's'), ('60000000-0000-4000-8000-000000000002', 'T', 't'),
  ('60000000-0000-4000-8000-000000000003', 'V', 'v'), ('60000000-0000-4000-8000-000000000004', 'W', 'w'),
  ('60000000-0000-4000-8000-000000000005', 'X', 'x'), ('60000000-0000-4000-8000-000000000006', 'N', 'n');
UPDATE public.tenants SET business_name = 'AA', slug = 'aa' WHERE id = '60000000-0000-4000-8000-0000000000aa';

-- 1. One comparable key per Prime login; the live link got its key and hash.
SELECT pg_temp.check(public.prime_merchant_key('+964 777 970 3832') = '07779703832', 'a +964 phone login becomes 07…');
SELECT pg_temp.check(public.prime_merchant_key('9647779703832') = '07779703832', 'a 964 phone login becomes 07…');
SELECT pg_temp.check(public.prime_merchant_key('7779703832') = '07779703832', 'a phone login without its 0 gets it');
SELECT pg_temp.check(public.prime_merchant_key(' AA10002000 ') = 'aa10002000', 'a named login is trimmed and lower-cased');
SELECT pg_temp.check(
  (SELECT merchant_key = '07779703832' AND merchant_key_hash = encode(sha256(convert_to('07779703832', 'UTF8')), 'hex')
   FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-0000000000aa'),
  'the existing link was given its key and hash');

-- 2. A store with one shop and an account nobody else uses links itself only
-- after a right code to the phone on the account (D-01).
DO $$
DECLARE _id uuid := pg_temp.request('60000000-0000-4000-8000-000000000001', 'Merchant_S', 5510);
        _r jsonb;
BEGIN
  _r := pg_temp.link(_id);
  PERFORM pg_temp.check(_r ->> 'error' = 'needs_code', 'knowing the phone is not enough: ' || _r::text);
  PERFORM pg_temp.check(
    NOT EXISTS (SELECT 1 FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-000000000001'),
    'S has no connection before the code');
  PERFORM pg_temp.check(pg_temp.try(_id, '60000000-0000-4000-8000-000000000001', pg_temp.h('a')) = 'expired', 'no code sent reads as expired');

  PERFORM pg_temp.send(_id, '07801112222', pg_temp.h('a'));
  PERFORM pg_temp.check(pg_temp.try(_id, '60000000-0000-4000-8000-000000000002', pg_temp.h('a')) = 'not_open', 'another store cannot use S''s request');
  PERFORM pg_temp.check(pg_temp.try(_id, '60000000-0000-4000-8000-000000000001', pg_temp.h('b')) = 'wrong', 'a wrong code is wrong');
  PERFORM pg_temp.check(
    (SELECT attempts = 1 AND verified_at IS NULL FROM public.prime_link_codes WHERE request_id = _id),
    'the wrong try is counted');
  PERFORM pg_temp.check(pg_temp.link(_id) ->> 'error' = 'needs_code', 'still no link after a wrong code');
  PERFORM pg_temp.check(pg_temp.try(_id, '60000000-0000-4000-8000-000000000001', pg_temp.h('a')) = 'ok', 'the right code passes');
  PERFORM pg_temp.check(
    (SELECT code_verified_login = 'Merchant_S' AND code_verified_at IS NOT NULL FROM public.prime_link_requests WHERE id = _id),
    'the proof is kept on the request, for the account it proved');
  PERFORM pg_temp.check(pg_temp.try(_id, '60000000-0000-4000-8000-000000000001', pg_temp.h('a')) = 'expired', 'a code proves once');

  _r := pg_temp.link(_id);
  PERFORM pg_temp.check(_r ->> 'success' = 'true', 'S links itself once proved: ' || _r::text);
  PERFORM pg_temp.check(
    (SELECT merchant_login_id = 'Merchant_S' AND merchant_key = 'merchant_s' AND shop_id = 5510 AND is_active
     FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-000000000001'),
    'S has a live connection with its key');
  PERFORM pg_temp.check(
    (SELECT linked_at IS NOT NULL AND linked_by IS NULL AND outcome IS NULL FROM public.prime_link_requests WHERE id = _id),
    'the request is closed, by the store itself');
  PERFORM pg_temp.check(
    (SELECT count(*) FROM public.notifications WHERE tenant_id = '60000000-0000-4000-8000-000000000001' AND type = 'prime.link_done') = 1,
    'S is told in its notifications');
  PERFORM pg_temp.check(pg_temp.link(_id) ->> 'error' = 'already_linked', 'a closed request is not linked twice');
  PERFORM pg_temp.check(pg_temp.try(_id, '60000000-0000-4000-8000-000000000001', pg_temp.h('a')) = 'not_open', 'a closed request takes no code');
END $$;

-- 2b. Codes: five wrong tries lock, an old code never passes, and a code for
-- another phone or account than the request names now does not count.
DO $$
DECLARE _id uuid := pg_temp.request('60000000-0000-4000-8000-000000000006', 'merchant_n', 31);
        _t text := '60000000-0000-4000-8000-000000000006';
BEGIN
  PERFORM pg_temp.send(_id, '07801112222', pg_temp.h('c'), interval '-1 second');
  PERFORM pg_temp.check(pg_temp.try(_id, _t, pg_temp.h('c')) = 'expired', 'an expired code never passes');

  PERFORM pg_temp.send(_id, '07801112222', pg_temp.h('d'));
  PERFORM pg_temp.check(pg_temp.try(_id, _t, pg_temp.h('c')) = 'wrong', 'the old code does not pass for the new one');
  PERFORM pg_temp.check(pg_temp.try(_id, _t, pg_temp.h('e')) = 'wrong', 'wrong 2');
  PERFORM pg_temp.check(pg_temp.try(_id, _t, pg_temp.h('e')) = 'wrong', 'wrong 3');
  PERFORM pg_temp.check(pg_temp.try(_id, _t, pg_temp.h('e')) = 'wrong', 'wrong 4');
  PERFORM pg_temp.check(pg_temp.try(_id, _t, pg_temp.h('e')) = 'locked', 'the fifth wrong try locks');
  PERFORM pg_temp.check(pg_temp.try(_id, _t, pg_temp.h('d')) = 'locked', 'the right code no longer passes once locked');

  PERFORM pg_temp.send(_id, '07801112222', pg_temp.h('f'));
  UPDATE public.prime_link_requests SET code_phone = '07803334444' WHERE id = _id;
  PERFORM pg_temp.check(pg_temp.try(_id, _t, pg_temp.h('f')) = 'expired', 'a code sent to another phone than the account''s now does not count');

  PERFORM pg_temp.send(_id, '07801112222', pg_temp.h('9'));
  UPDATE public.prime_link_requests SET prime_login_id = 'merchant_other' WHERE id = _id;
  PERFORM pg_temp.check(pg_temp.try(_id, _t, pg_temp.h('9')) = 'expired', 'a code for another account does not count');
  UPDATE public.prime_link_requests SET prime_login_id = 'merchant_n' WHERE id = _id;
  PERFORM pg_temp.check(
    (SELECT code_verified_login IS NULL FROM public.prime_link_requests WHERE id = _id),
    'nothing was proved');

  -- A proof for one account does not open another.
  UPDATE public.prime_link_requests SET code_verified_login = 'merchant_other' WHERE id = _id;
  PERFORM pg_temp.check(pg_temp.link(_id) ->> 'error' = 'needs_code', 'a proof of another account does not link this one');
  DELETE FROM public.prime_link_requests WHERE id = _id;
END $$;

-- 2c. Wrong tries count per asking store (TI-R3-03). Ten by one store on an
-- account, across its codes, lock that store's codes for it: its request
-- waits as code_locked (never needs_review) and no code passes for it.
-- Every other store keeps its own room, so a store typing someone else's
-- account cannot lock that account's owner out. Thirty on the account, by
-- all stores, lock its codes for every store. Each code still locks at five.
-- The queue names the stores that typed them, and only a super admin links
-- a locked request without a code, with a reason.
-- W, X, N and S each ask for merchant_q (phone 07801112222).
DO $$
DECLARE _a uuid := pg_temp.request('60000000-0000-4000-8000-000000000004', 'merchant_q', 61);
        _b uuid := pg_temp.request('60000000-0000-4000-8000-000000000005', 'MERCHANT_Q', 61);
        _n uuid := pg_temp.request('60000000-0000-4000-8000-000000000006', 'Merchant_Q', 61);
        _s uuid := pg_temp.request('60000000-0000-4000-8000-000000000001', 'merchant_Q', 61);
        _ta text := '60000000-0000-4000-8000-000000000004';
        _tb text := '60000000-0000-4000-8000-000000000005';
        _tn text := '60000000-0000-4000-8000-000000000006';
        _ts text := '60000000-0000-4000-8000-000000000001';
        _i integer;
        _r jsonb;
BEGIN
  -- W: five wrong tries lock its first code; a new code takes tries again.
  PERFORM pg_temp.send(_a, '07801112222', pg_temp.h('a'));
  FOR _i IN 1..4 LOOP PERFORM pg_temp.check(pg_temp.try(_a, _ta, pg_temp.h('b')) = 'wrong', 'W wrong ' || _i); END LOOP;
  PERFORM pg_temp.check(pg_temp.try(_a, _ta, pg_temp.h('b')) = 'locked', 'the fifth wrong try locks the code');
  PERFORM pg_temp.send(_a, '07801112222', pg_temp.h('c'));
  FOR _i IN 6..9 LOOP PERFORM pg_temp.check(pg_temp.try(_a, _ta, pg_temp.h('b')) = 'wrong', 'a new code takes tries again: ' || _i); END LOOP;
  -- X types one wrong code meanwhile.
  PERFORM pg_temp.send(_b, '07801112222', pg_temp.h('d'));
  PERFORM pg_temp.check(pg_temp.try(_b, _tb, pg_temp.h('e')) = 'wrong', 'X''s wrong try');
  PERFORM pg_temp.check(public.prime_link_code_failures(' Merchant_Q ') = 10, 'the account counts ten wrong tries in all');
  PERFORM pg_temp.check(NOT public.prime_link_code_locked_for('merchant_q', _ta::uuid), 'nine of its own do not lock W, whatever X typed');
  PERFORM pg_temp.check(pg_temp.try(_a, _ta, pg_temp.h('b')) = 'account_locked', 'W''s own tenth wrong try locks W''s codes');
  PERFORM pg_temp.check(public.prime_link_code_locked_for('MERCHANT_Q', _ta::uuid), 'W is locked out of the account');
  PERFORM pg_temp.check(
    (SELECT outcome = 'code_locked' AND code_verified_login IS NULL FROM public.prime_link_requests WHERE id = _a),
    'W waits as code_locked, unproved, not needs_review');
  PERFORM pg_temp.check(pg_temp.try(_a, _ta, pg_temp.h('c')) = 'account_locked', 'once locked, even the right code passes not for W');
  PERFORM pg_temp.check(NOT public.prime_link_code_locked_for('merchant_q', _tb::uuid), 'W''s tries do not lock X');
  PERFORM pg_temp.check(NOT public.prime_link_code_locked('merchant_q'), 'nor the account');
  PERFORM pg_temp.check(
    (SELECT outcome = 'needs_code' FROM public.prime_link_requests WHERE id = _b),
    'X still waits for its code');

  -- The queue: who typed the wrong codes counted now, and whose request they lock.
  PERFORM pg_temp.check(
    (SELECT count(*) = 2 AND sum(wrong) = 11 AND bool_and(account_locked) FROM public.prime_link_request_wrong_tries(ARRAY[_a])),
    'the queue counts eleven wrong tries on the account, and W''s request is locked');
  PERFORM pg_temp.check(
    (SELECT NOT bool_or(account_locked) FROM public.prime_link_request_wrong_tries(ARRAY[_b])),
    'X''s request is not');
  PERFORM pg_temp.check(
    (SELECT wrong = 10 AND business_name = 'W' AND slug = 'w' FROM public.prime_link_request_wrong_tries(ARRAY[_b]) WHERE tenant_id = _ta::uuid),
    'and names W, which typed ten of them');
  PERFORM pg_temp.check(
    (SELECT wrong = 1 AND business_name = 'X' FROM public.prime_link_request_wrong_tries(ARRAY[_b]) WHERE tenant_id = _tb::uuid),
    'and X, which typed one');

  -- N spends its whole room too: two stores' full room leave X all of its own.
  PERFORM pg_temp.send(_n, '07801112222', pg_temp.h('f'));
  FOR _i IN 1..5 LOOP PERFORM pg_temp.try(_n, _tn, pg_temp.h('b')); END LOOP;
  PERFORM pg_temp.send(_n, '07801112222', pg_temp.h('7'));
  FOR _i IN 1..4 LOOP PERFORM pg_temp.try(_n, _tn, pg_temp.h('b')); END LOOP;
  PERFORM pg_temp.check(pg_temp.try(_n, _tn, pg_temp.h('b')) = 'account_locked', 'N''s own tenth locks N');
  PERFORM pg_temp.check(NOT public.prime_link_code_locked_for('merchant_q', _tb::uuid), 'two stores'' full room leave X its own');

  -- S types nine: thirty on the account lock it for every store.
  PERFORM pg_temp.send(_s, '07801112222', pg_temp.h('8'));
  FOR _i IN 1..5 LOOP PERFORM pg_temp.try(_s, _ts, pg_temp.h('b')); END LOOP;
  PERFORM pg_temp.send(_s, '07801112222', pg_temp.h('9'));
  FOR _i IN 6..8 LOOP PERFORM pg_temp.check(pg_temp.try(_s, _ts, pg_temp.h('b')) = 'wrong', 'S wrong ' || _i); END LOOP;
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_q') = 29, 'twenty-nine on the account');
  PERFORM pg_temp.check(NOT public.prime_link_code_locked('merchant_q'), 'do not lock the account');
  PERFORM pg_temp.check(pg_temp.try(_s, _ts, pg_temp.h('b')) = 'account_locked', 'the thirtieth on the account locks S, with nine of its own');
  PERFORM pg_temp.check(public.prime_link_code_locked('merchant_q'), 'thirty lock the account for every store');
  PERFORM pg_temp.check(pg_temp.try(_b, _tb, pg_temp.h('d')) = 'account_locked', 'then even X''s right code does not pass');
  PERFORM pg_temp.check(
    (SELECT outcome = 'code_locked' AND code_verified_login IS NULL FROM public.prime_link_requests WHERE id = _b),
    'X waits as code_locked too');
  PERFORM pg_temp.check(pg_temp.link(_b) ->> 'error' = 'needs_code', 'and X cannot link by itself');
  PERFORM pg_temp.check(
    (SELECT count(*) = 4 AND sum(wrong) = 30 AND bool_and(account_locked) FROM public.prime_link_request_wrong_tries(ARRAY[_b])),
    'the queue shows thirty, by four stores, locking X''s request');

  -- Support cannot approve a locked request, whatever its outcome or the flag the console sends.
  _r := pg_temp.approve(_a, false, 'The shop says the account is theirs');
  PERFORM pg_temp.check(_r ->> 'error' = 'code_locked' AND (_r ->> 'wrong_tries')::int = 30, 'support cannot link a locked account: ' || _r::text);
  _r := pg_temp.approve_by(_a, '70000000-0000-4000-8000-00000000000e', true, 'The shop says the account is theirs');
  PERFORM pg_temp.check(_r ->> 'error' = 'code_locked', 'nor support staff sending the super admin flag: ' || _r::text);
  _r := pg_temp.approve_by(_a, '70000000-0000-4000-8000-00000000000d', true, 'The shop says the account is theirs');
  PERFORM pg_temp.check(_r ->> 'error' = 'code_locked', 'nor a super admin whose access was switched off: ' || _r::text);
  UPDATE public.prime_link_requests SET outcome = 'needs_review' WHERE id = _b;
  _r := pg_temp.approve(_b, false, 'No code can reach it');
  PERFORM pg_temp.check(_r ->> 'error' = 'code_locked', 'not even when the request says needs_review: ' || _r::text);
  _r := pg_temp.approve(_a, true, NULL);
  PERFORM pg_temp.check(_r ->> 'error' = 'reason_required', 'a super admin writes why: ' || _r::text);
  PERFORM pg_temp.check(
    NOT EXISTS (SELECT 1 FROM public.prime_connections WHERE tenant_id = _ta::uuid),
    'W has no connection yet');
  _r := pg_temp.approve(_a, true, 'Phoned 07801112222: the owner runs shop W');
  PERFORM pg_temp.check(
    _r ->> 'success' = 'true' AND _r ->> 'proven' = 'false' AND _r ->> 'code_locked' = 'true' AND (_r ->> 'wrong_tries')::int = 30,
    'a super admin with a reason links it: ' || _r::text);
  PERFORM pg_temp.check(
    (SELECT merchant_key = 'merchant_q' FROM public.prime_connections WHERE tenant_id = _ta::uuid)
    AND (SELECT approval_reason = 'Phoned 07801112222: the owner runs shop W' FROM public.prime_link_requests WHERE id = _a),
    'W is linked, and the reason kept');
END $$;

-- 2d. A day later those tries no longer count: X's right code proves the
-- account again.
DO $$
DECLARE _b uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000005' AND linked_at IS NULL);
        _tb text := '60000000-0000-4000-8000-000000000005';
BEGIN
  PERFORM pg_temp.send(_b, '07801112222', pg_temp.h('f'));
  PERFORM pg_temp.check(pg_temp.try(_b, _tb, pg_temp.h('f')) = 'account_locked', 'within the day X''s right code does not pass');
  UPDATE public.prime_link_codes
  SET created_at = created_at - interval '25 hours', expires_at = expires_at - interval '25 hours'
  WHERE public.prime_merchant_key(prime_login_id) = 'merchant_q';
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_q') = 0, 'tries on codes over a day old do not count');
  PERFORM pg_temp.check(NOT public.prime_link_code_locked('merchant_q'), 'the account is no longer locked');
  PERFORM pg_temp.check(NOT public.prime_link_code_locked_for('merchant_q', '60000000-0000-4000-8000-000000000006'), 'nor is N');
  PERFORM pg_temp.check(NOT EXISTS (SELECT 1 FROM public.prime_link_request_wrong_tries(ARRAY[_b])), 'the queue shows no wrong tries');
  PERFORM pg_temp.send(_b, '07801112222', pg_temp.h('f'));
  PERFORM pg_temp.check(pg_temp.try(_b, _tb, pg_temp.h('f')) = 'ok', 'a day later X''s right code proves the account again');
  PERFORM pg_temp.check(
    (SELECT code_verified_login = 'MERCHANT_Q' FROM public.prime_link_requests WHERE id = _b),
    'the proof is kept on X''s request');
  DELETE FROM public.prime_link_requests WHERE linked_at IS NULL AND tenant_id IN (
    '60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-000000000006');
END $$;

-- 2e. Only wrong tries on codes made after the account's last right code count.
DO $$
DECLARE _id uuid := pg_temp.request('60000000-0000-4000-8000-000000000006', 'merchant_r', 71);
        _t uuid := '60000000-0000-4000-8000-000000000006';
BEGIN
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, attempts, created_at, expires_at)
  VALUES (_id, _t, 'merchant_r', '07801112222', pg_temp.h('a'), 5, now() - interval '3 hours', now() - interval '170 minutes'),
         (_id, _t, 'merchant_r', '07801112222', pg_temp.h('b'), 5, now() - interval '150 minutes', now() - interval '140 minutes');
  PERFORM pg_temp.check(public.prime_link_code_locked_for('merchant_r', _t), 'ten wrong tries by N within the day lock N');
  PERFORM pg_temp.check(NOT public.prime_link_code_locked('merchant_r'), 'and not the account for other stores');
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, attempts, created_at, expires_at, verified_at)
  VALUES (_id, _t, 'Merchant_R', '07801112222', pg_temp.h('c'), 2, now() - interval '2 hours', now() - interval '110 minutes', now() - interval '115 minutes');
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_r') = 0, 'the owner''s right code starts the count again');
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, attempts, created_at, expires_at)
  VALUES (_id, _t, 'merchant_r', '07801112222', pg_temp.h('d'), 3, now() - interval '1 hour', now() - interval '50 minutes');
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_r') = 3, 'tries after it count');
  DELETE FROM public.prime_link_requests WHERE id = _id;
END $$;

-- 2f. The owner's right code closes the codes it resets, in every store: a
-- code made before it, to the same phone or for the very same login, takes
-- no try after it (such a try would never be counted). A code on a login
-- that only shares the key, to another phone, stays open and counts.
-- X owns merchant_z (phone 07801112222). N typed Merchant_Z, to the same
-- phone; W typed merchant_z exactly, on a phone Prime had before; S typed
-- MERCHANT_Z, another account on another phone.
DO $$
BEGIN
  PERFORM pg_temp.send(pg_temp.request('60000000-0000-4000-8000-000000000006', 'Merchant_Z', 81), '07801112222', pg_temp.h('1'));
  PERFORM pg_temp.send(pg_temp.request('60000000-0000-4000-8000-000000000004', 'merchant_z', 81), '07805556666', pg_temp.h('2'));
  PERFORM pg_temp.send(pg_temp.request('60000000-0000-4000-8000-000000000001', 'MERCHANT_Z', 82), '07803334444', pg_temp.h('3'));
  PERFORM pg_temp.send(pg_temp.request('60000000-0000-4000-8000-000000000005', 'merchant_z', 81), '07801112222', pg_temp.h('4'));
END $$;
DO $$
DECLARE _x uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000005' AND linked_at IS NULL);
BEGIN
  PERFORM pg_temp.check(pg_temp.try(_x, '60000000-0000-4000-8000-000000000005', pg_temp.h('4')) = 'ok', 'the owner''s right code passes');
  PERFORM pg_temp.check(
    (SELECT bool_and(c.expires_at <= now() AND c.verified_at IS NULL) AND count(*) = 2
     FROM public.prime_link_codes c JOIN public.prime_link_requests r ON r.id = c.request_id
     WHERE r.linked_at IS NULL AND r.tenant_id IN ('60000000-0000-4000-8000-000000000006', '60000000-0000-4000-8000-000000000004')),
    'it closes the open codes to the same phone (N) and for the very same login (W)');
  PERFORM pg_temp.check(
    (SELECT c.expires_at > now() FROM public.prime_link_codes c JOIN public.prime_link_requests r ON r.id = c.request_id
     WHERE r.linked_at IS NULL AND r.tenant_id = '60000000-0000-4000-8000-000000000001'),
    'and leaves S''s code, on another account and phone, open');
END $$;
DO $$
DECLARE _n uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000006' AND linked_at IS NULL);
        _w uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000004' AND linked_at IS NULL);
        _s uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000001' AND linked_at IS NULL);
BEGIN
  PERFORM pg_temp.check(pg_temp.try(_n, '60000000-0000-4000-8000-000000000006', pg_temp.h('5')) = 'expired', 'N''s older code takes no try after the owner''s right code');
  PERFORM pg_temp.check(pg_temp.try(_w, '60000000-0000-4000-8000-000000000004', pg_temp.h('5')) = 'expired', 'nor does W''s');
  PERFORM pg_temp.check(
    (SELECT sum(attempts) = 0 FROM public.prime_link_codes WHERE request_id IN (_n, _w)),
    'no try landed on a closed code');
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_z') = 0, 'no try was left uncounted');
  PERFORM pg_temp.check(pg_temp.try(_s, '60000000-0000-4000-8000-000000000001', pg_temp.h('5')) = 'wrong', 'S''s open code still takes tries');
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_z') = 1, 'and they count');
  DELETE FROM public.prime_link_requests WHERE linked_at IS NULL AND tenant_id IN (
    '60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000004',
    '60000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-000000000006');
END $$;

-- 2g. A right code starts the count again only for codes to its phone, or
-- for its very same login. A store that proves its own account under a login
-- that only shares the key (MERCHANT_Y, on its own phone) does not wipe the
-- tries another store typed on merchant_y.
-- N types merchant_y (phone 07801112222); S proves MERCHANT_Y (07803334444).
DO $$
DECLARE _n uuid := pg_temp.request('60000000-0000-4000-8000-000000000006', 'merchant_y', 91);
        _t uuid := '60000000-0000-4000-8000-000000000006';
BEGIN
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, attempts, created_at, expires_at)
  VALUES (_n, _t, 'merchant_y', '07801112222', pg_temp.h('a'), 5, now() - interval '2 hours', now() - interval '110 minutes'),
         (_n, _t, 'merchant_y', '07801112222', pg_temp.h('b'), 4, now() - interval '90 minutes', now() - interval '80 minutes');
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_y') = 9, 'N typed nine wrong codes on merchant_y');
  PERFORM pg_temp.send(pg_temp.request('60000000-0000-4000-8000-000000000001', 'MERCHANT_Y', 92), '07803334444', pg_temp.h('3'));
END $$;
DO $$
DECLARE _s uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000001' AND linked_at IS NULL);
BEGIN
  PERFORM pg_temp.check(pg_temp.try(_s, '60000000-0000-4000-8000-000000000001', pg_temp.h('3')) = 'ok', 'S proves its own account, on its own phone');
END $$;
DO $$
DECLARE _n uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000006' AND linked_at IS NULL);
BEGIN
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_y') = 9, 'a right code on another phone and login leaves merchant_y''s count alone');
  PERFORM pg_temp.send(_n, '07801112222', pg_temp.h('c'));
  PERFORM pg_temp.check(pg_temp.try(_n, '60000000-0000-4000-8000-000000000006', pg_temp.h('d')) = 'account_locked', 'so N''s tenth wrong try locks N out of the account');
END $$;
DO $$
DECLARE _n uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000006' AND linked_at IS NULL);
        _t uuid := '60000000-0000-4000-8000-000000000006';
BEGIN
  -- A right code to merchant_y's phone (here under another spelling of the
  -- login) closes the open codes it resets, as prime_link_code_check does,
  -- and starts the count again.
  UPDATE public.prime_link_codes SET expires_at = now()
  WHERE verified_at IS NULL AND expires_at > now() AND public.prime_merchant_key(prime_login_id) = 'merchant_y'
    AND (phone = '07801112222' OR prime_login_id = 'Merchant_Y');
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, created_at, expires_at, verified_at)
  VALUES (_n, _t, 'Merchant_Y', '07801112222', pg_temp.h('e'), now() - interval '1 minute', now() + interval '9 minutes', now());
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_y') = 0, 'a right code to the same phone starts the count again');
END $$;
DO $$
DECLARE _n uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000006' AND linked_at IS NULL);
        _t uuid := '60000000-0000-4000-8000-000000000006';
BEGIN
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, attempts, created_at, expires_at)
  VALUES (_n, _t, 'merchant_y', '07801112222', pg_temp.h('f'), 3, now(), now() + interval '10 minutes');
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_y') = 3, 'tries after it count');
  -- That code expires; then two right codes.
  UPDATE public.prime_link_codes SET expires_at = clock_timestamp() WHERE request_id = _n AND code_hash = pg_temp.h('f');
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, created_at, expires_at, verified_at)
  VALUES (_n, _t, 'MERCHANT_Y', '07803334444', pg_temp.h('6'), now(), now() + interval '10 minutes', clock_timestamp());
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_y') = 3, 'another right code for MERCHANT_Y, on its phone, does not reset them');
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, created_at, expires_at, verified_at)
  VALUES (_n, _t, 'merchant_y', '07805556666', pg_temp.h('7'), now(), now() + interval '10 minutes', clock_timestamp());
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_y') = 0, 'a right code for the very same login, on its new phone, does');
  DELETE FROM public.prime_link_requests WHERE linked_at IS NULL AND tenant_id IN (
    '60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000006');
END $$;

-- 2h. A check that began before the owner's right code, and waited for the
-- account while it passed, finds the code it closed closed: open means
-- expires_at after clock_timestamp(), not after the transaction's start.
-- And a code still open after a right code (one sent while it was being
-- checked) keeps its tries counted.
-- N types merchant_u (phone 07801112222); X is its owner.
DO $$
BEGIN
  PERFORM pg_temp.send(pg_temp.request('60000000-0000-4000-8000-000000000006', 'merchant_u', 95), '07801112222', pg_temp.h('a'));
  PERFORM pg_temp.request('60000000-0000-4000-8000-000000000005', 'merchant_u', 95);
END $$;
DO $$
DECLARE _n uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000006' AND linked_at IS NULL);
        _x uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000005' AND linked_at IS NULL);
        _at timestamptz;
BEGIN
  -- This block's now() is its start. After it, as another session would
  -- while this one waits for the account, X's right code to the same phone
  -- passes and closes N's code.
  _at := clock_timestamp();
  UPDATE public.prime_link_codes SET expires_at = _at WHERE request_id = _n;
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, created_at, expires_at, verified_at)
  VALUES (_x, '60000000-0000-4000-8000-000000000005', 'merchant_u', '07801112222', pg_temp.h('b'), _at - interval '1 minute', _at + interval '9 minutes', _at);
  PERFORM pg_temp.check(pg_temp.try(_n, '60000000-0000-4000-8000-000000000006', pg_temp.h('c')) = 'expired', 'a check that began before the right code finds the closed code closed');
  PERFORM pg_temp.check((SELECT attempts = 0 FROM public.prime_link_codes WHERE request_id = _n), 'no try landed on it, to be wiped uncounted');
END $$;
DO $$
DECLARE _n uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000006' AND linked_at IS NULL);
        _x uuid := (SELECT id FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000005' AND linked_at IS NULL);
BEGIN
  -- A code made before a right code to the same phone, but still open after it.
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, attempts, created_at, expires_at)
  VALUES (_n, '60000000-0000-4000-8000-000000000006', 'merchant_u', '07801112222', pg_temp.h('d'), 2, now() - interval '1 minute', now() + interval '9 minutes');
  INSERT INTO public.prime_link_codes (request_id, tenant_id, prime_login_id, phone, code_hash, created_at, expires_at, verified_at)
  VALUES (_x, '60000000-0000-4000-8000-000000000005', 'merchant_u', '07801112222', pg_temp.h('e'), now(), now() + interval '10 minutes', clock_timestamp());
  PERFORM pg_temp.check(public.prime_link_code_failures('merchant_u') = 2, 'its tries still count: only codes that can take no more tries are wiped');
  DELETE FROM public.prime_link_requests WHERE linked_at IS NULL AND tenant_id IN (
    '60000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-000000000006');
END $$;

-- 3. An account another store uses waits for our team, even proved; only a
-- super admin with a reason shares it (F-01).
DO $$
DECLARE _id uuid := pg_temp.request('60000000-0000-4000-8000-000000000002', '+9647779703832', 48522);
        _r jsonb;
BEGIN
  PERFORM pg_temp.prove(_id);
  _r := pg_temp.link(_id);
  PERFORM pg_temp.check(_r ->> 'error' = 'shared_account', 'T cannot take AA''s account by itself: ' || _r::text);
  PERFORM pg_temp.check(
    NOT EXISTS (SELECT 1 FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-000000000002'),
    'T has no connection');
  PERFORM pg_temp.check(
    (SELECT outcome = 'shared_account' AND linked_at IS NULL FROM public.prime_link_requests WHERE id = _id),
    'T''s request waits for our team');
  PERFORM pg_temp.check(
    (SELECT count(*) = 1 AND bool_and(tenant_id = '60000000-0000-4000-8000-0000000000aa' AND how = 'linked' AND business_name = 'AA')
     FROM public.prime_link_request_holders(ARRAY[_id])),
    'the queue names AA as the store on that account');

  _r := pg_temp.approve(_id, false, 'checked with Prime');
  PERFORM pg_temp.check(_r ->> 'error' = 'shared_account', 'staff who may not share cannot approve it: ' || _r::text);
  _r := pg_temp.approve_by(_id, '70000000-0000-4000-8000-00000000000e', true, 'AA and T are the same owner');
  PERFORM pg_temp.check(_r ->> 'error' = 'shared_account', 'support staff sending the super admin flag cannot share: ' || _r::text);
  _r := pg_temp.approve_by(_id, '70000000-0000-4000-8000-00000000000d', true, 'AA and T are the same owner');
  PERFORM pg_temp.check(_r ->> 'error' = 'shared_account', 'nor a super admin whose access was switched off: ' || _r::text);
  _r := pg_temp.approve(_id, true, '   ');
  PERFORM pg_temp.check(_r ->> 'error' = 'reason_required', 'sharing needs a written reason: ' || _r::text);
  PERFORM pg_temp.check(
    NOT EXISTS (SELECT 1 FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-000000000002'),
    'still no connection for T');
  _r := pg_temp.approve(_id, true, 'AA and T are the same owner, Prime confirmed');
  PERFORM pg_temp.check(_r ->> 'success' = 'true' AND _r ->> 'shared' = 'true', 'a super admin with a reason shares it: ' || _r::text);
  PERFORM pg_temp.check(
    (SELECT linked_by = '70000000-0000-4000-8000-00000000000f' AND approval_reason = 'AA and T are the same owner, Prime confirmed'
     FROM public.prime_link_requests WHERE id = _id),
    'the approval names who approved and why');
  PERFORM pg_temp.check(
    (SELECT merchant_key = '07779703832' FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-000000000002'),
    'T shares the account once approved');
END $$;

-- 4. Several shops: the store picks one Prime listed, and nothing else.
DO $$
DECLARE _id uuid := pg_temp.request('60000000-0000-4000-8000-000000000003', 'merchant_v', NULL,
          '[{"id": 11, "name": "Main"}, {"id": 12, "name": "Second"}]');
BEGIN
  PERFORM pg_temp.check(pg_temp.link(_id, 12) ->> 'error' = 'needs_code', 'picking a shop does not skip the code');
  PERFORM pg_temp.prove(_id);
  PERFORM pg_temp.check(pg_temp.link(_id) ->> 'error' = 'no_shop', 'no shop picked yet');
  PERFORM pg_temp.check(pg_temp.link(_id, 13) ->> 'error' = 'unknown_shop', 'a shop Prime did not list is refused');
  PERFORM pg_temp.check(pg_temp.link(_id, 12) ->> 'success' = 'true', 'a listed shop links');
  PERFORM pg_temp.check(
    (SELECT shop_id = 12 FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-000000000003'),
    'V ships from the shop it picked');
END $$;

-- 5. Two stores asking for the same account: an ask without a code holds
-- nothing, so the store that proves it links; the other then waits for us.
DO $$
DECLARE _w uuid := pg_temp.request('60000000-0000-4000-8000-000000000004', 'merchant_w', 21);
        _x uuid := pg_temp.request('60000000-0000-4000-8000-000000000005', 'MERCHANT_W', 21);
BEGIN
  PERFORM pg_temp.check(NOT public.prime_account_taken('60000000-0000-4000-8000-000000000004', 'merchant_w'), 'X''s ask without a code holds nothing');
  PERFORM pg_temp.check(
    (SELECT how = 'asked' AND tenant_id = '60000000-0000-4000-8000-000000000005' FROM public.prime_link_request_holders(ARRAY[_w])),
    'the queue still shows X asked, without a code');
  PERFORM pg_temp.prove(_x);
  PERFORM pg_temp.check(public.prime_account_taken('60000000-0000-4000-8000-000000000004', 'merchant_w'), 'X''s proved ask holds it');
  PERFORM pg_temp.check(
    (SELECT how = 'holds' FROM public.prime_link_request_holders(ARRAY[_w])),
    'the queue shows X holds it');
  PERFORM pg_temp.prove(_w);
  PERFORM pg_temp.check(pg_temp.link(_w) ->> 'error' = 'shared_account', 'W waits: X proved the same account');
  PERFORM pg_temp.check(pg_temp.link(_x) ->> 'error' = 'shared_account', 'X waits too: W proved it as well');
END $$;

-- 6. A request the server has not matched to a Prime account cannot link.
DO $$
DECLARE _id uuid;
BEGIN
  DELETE FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000004';
  _id := pg_temp.request('60000000-0000-4000-8000-000000000004', NULL, NULL);
  PERFORM pg_temp.check(pg_temp.link(_id) ->> 'error' = 'not_resolved', 'an unmatched request does not link');
  PERFORM pg_temp.check(pg_temp.approve(_id, true, 'x') ->> 'error' = 'not_resolved', 'staff cannot approve an unmatched request');
END $$;

-- 6b. An account no code could reach (codes off, or no mobile on it) is a
-- super admin's to link, after phoning its owner, with a reason of ten
-- characters or more (D-01 rest). The right is read from admin_users, and
-- the flag the console sends alone does not give it.
DO $$
DECLARE _id uuid;
        _r jsonb;
BEGIN
  DELETE FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000004';
  _id := pg_temp.request('60000000-0000-4000-8000-000000000004', 'merchant_w2', 41);
  UPDATE public.prime_link_requests SET outcome = 'needs_review' WHERE id = _id;
  _r := pg_temp.approve(_id, false, 'Called Prime: the account is this shop''s');
  PERFORM pg_temp.check(_r ->> 'error' = 'super_admin_required', 'support staff cannot link an unproven account, even with a reason: ' || _r::text);
  _r := pg_temp.approve_by(_id, '70000000-0000-4000-8000-00000000000e', true, 'Called Prime: the account is this shop''s');
  PERFORM pg_temp.check(_r ->> 'error' = 'super_admin_required', 'support staff sending the super admin flag are still support staff: ' || _r::text);
  _r := pg_temp.approve_by(_id, '70000000-0000-4000-8000-00000000000d', true, 'Called Prime: the account is this shop''s');
  PERFORM pg_temp.check(_r ->> 'error' = 'super_admin_required', 'a super admin whose access was switched off is refused: ' || _r::text);
  _r := pg_temp.approve_by(_id, gen_random_uuid()::text, true, 'Called Prime: the account is this shop''s');
  PERFORM pg_temp.check(_r ->> 'error' = 'super_admin_required', 'someone not on the staff list is refused: ' || _r::text);
  PERFORM pg_temp.check(
    (SELECT linked_at IS NULL AND approval_reason IS NULL FROM public.prime_link_requests WHERE id = _id),
    'nothing was linked or kept');
  _r := pg_temp.approve(_id, true, NULL);
  PERFORM pg_temp.check(_r ->> 'error' = 'reason_required', 'no code, no reason: refused: ' || _r::text);
  _r := pg_temp.approve(_id, true, repeat('x', 501));
  PERFORM pg_temp.check(_r ->> 'error' = 'reason_too_long', 'a reason over 500 letters is refused');
  _r := pg_temp.approve(_id, true, '  checked  ');
  PERFORM pg_temp.check(_r ->> 'error' = 'reason_too_short' AND (_r ->> 'reason_min')::int = 10, 'a reason under ten letters is refused: ' || _r::text);
  _r := pg_temp.approve(_id, true, 'Phoned the owner: runs W');
  PERFORM pg_temp.check(_r ->> 'success' = 'true' AND _r ->> 'proven' = 'false', 'a super admin with a reason links it: ' || _r::text);
  PERFORM pg_temp.check(
    (SELECT linked_by = '70000000-0000-4000-8000-00000000000f' AND approval_reason = 'Phoned the owner: runs W'
     FROM public.prime_link_requests WHERE id = _id),
    'the approval names who approved and why');
  PERFORM pg_temp.check(
    pg_temp.raised($q$SELECT public.approve_prime_link_request(gen_random_uuid(), NULL, NULL, true, 'x')$q$) = '22023',
    'an approval names who approves');
END $$;

-- 6b2. An account a code can still reach waits for its owner's code: only a
-- super admin links it without the code, and with a reason.
DO $$
DECLARE _id uuid;
        _r jsonb;
BEGIN
  -- V's earlier request is closed (section 4), so V may ask again.
  _id := pg_temp.request('60000000-0000-4000-8000-000000000003', 'merchant_v2', 42);
  PERFORM pg_temp.send(_id, '07801112222', pg_temp.h('a'));
  _r := pg_temp.approve(_id, false, 'The shop says it is theirs');
  PERFORM pg_temp.check(_r ->> 'error' = 'needs_code', 'support staff cannot skip a code the owner can still get: ' || _r::text);
  _r := pg_temp.approve_by(_id, '70000000-0000-4000-8000-00000000000e', true, 'The shop says it is theirs');
  PERFORM pg_temp.check(_r ->> 'error' = 'needs_code', 'not even sending the super admin flag: ' || _r::text);
  _r := pg_temp.approve(_id, true, 'Owner ok');
  PERFORM pg_temp.check(_r ->> 'error' = 'reason_too_short', 'a super admin skipping the code writes ten letters or more: ' || _r::text);
  _r := pg_temp.approve(_id, true, NULL);
  PERFORM pg_temp.check(_r ->> 'error' = 'reason_required', 'a super admin skipping the code writes why: ' || _r::text);
  _r := pg_temp.approve(_id, true, 'Owner on the phone with us, code not arriving');
  PERFORM pg_temp.check(_r ->> 'success' = 'true' AND _r ->> 'proven' = 'false', 'a super admin with a reason links it: ' || _r::text);
END $$;

-- 6b3. A link the store proved, on an account nobody else holds, is any
-- staff member's: support staff link it (picking the shop), with no reason.
-- V's earlier requests are closed (sections 4 and 6b2).
DO $$
DECLARE _id uuid;
        _r jsonb;
BEGIN
  _id := pg_temp.request('60000000-0000-4000-8000-000000000003', 'merchant_v3', NULL, '[{"id": 11, "name": "Main"}, {"id": 12, "name": "Second"}]');
  UPDATE public.prime_link_requests SET outcome = 'choose_shop' WHERE id = _id;
  _r := pg_temp.approve_by(_id, '70000000-0000-4000-8000-00000000000e', false, NULL, 12);
  PERFORM pg_temp.check(_r ->> 'error' = 'needs_code', 'unproved, support staff cannot link it: ' || _r::text);
  PERFORM pg_temp.prove(_id);
  _r := pg_temp.approve_by(_id, '70000000-0000-4000-8000-00000000000e', false, NULL, 12);
  PERFORM pg_temp.check(_r ->> 'success' = 'true' AND _r ->> 'proven' = 'true', 'proved, support staff link it: ' || _r::text);
  PERFORM pg_temp.check(
    (SELECT shop_id = 12 AND merchant_key = 'merchant_v3' FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-000000000003'),
    'V ships from the shop staff picked');
END $$;

-- 6c. A new account links only once our create call went out (C-03), and
-- only the account under the login we created (D-01).
DO $$
DECLARE _id uuid;
BEGIN
  DELETE FROM public.prime_link_requests WHERE tenant_id = '60000000-0000-4000-8000-000000000006';
  INSERT INTO public.prime_link_requests (tenant_id, requested_by, prime_phone, kind, new_name, new_state, new_login_id, new_shop_name,
                                          approved_at, prime_login_id, prime_shop_id, checked_at)
  VALUES ('60000000-0000-4000-8000-000000000006', '70000000-0000-4000-8000-000000000001', '07701234567', 'new', 'N', 'BGD', 'n_shop', 'N',
          now(), 'n_shop', 51, now())
  RETURNING id INTO _id;
  PERFORM pg_temp.check(pg_temp.link(_id) ->> 'error' = 'not_created', 'a login listed before our create is not linked');
  PERFORM pg_temp.check(pg_temp.approve(_id, true, 'x') ->> 'error' = 'not_existing', 'a new account is not approved this way');
  -- Prime lists our new merchant late, and the check found another account by its phone.
  UPDATE public.prime_link_requests SET create_sent_at = now(), prime_login_id = '07801112222' WHERE id = _id;
  PERFORM pg_temp.check(pg_temp.link(_id) ->> 'error' = 'not_created', 'an account found by phone is not the one we created');
  PERFORM pg_temp.check(
    NOT EXISTS (SELECT 1 FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-000000000006'),
    'N is not linked to someone else''s account');
  UPDATE public.prime_link_requests SET prime_login_id = 'N_Shop' WHERE id = _id;
  PERFORM pg_temp.check(public.prime_account_taken('60000000-0000-4000-8000-000000000004', 'n_shop'), 'the account we made for N is N''s');
  PERFORM pg_temp.check(pg_temp.link(_id) ->> 'success' = 'true', 'the account we created links, no code needed');
END $$;

-- 7. Linking the same account again keeps its payment history; another account starts afresh.
DO $$
DECLARE _id uuid;
BEGIN
  _id := pg_temp.request('60000000-0000-4000-8000-0000000000aa', '07779703832', 68950);
  PERFORM pg_temp.check(pg_temp.link(_id, NULL, '70000000-0000-4000-8000-00000000000f') ->> 'success' = 'true', 'AA moves to its other shop');
  PERFORM pg_temp.check(
    (SELECT shop_id = 68950 AND last_payment_id = 9001 FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-0000000000aa'),
    'same account: payment history kept');
  _id := pg_temp.request('60000000-0000-4000-8000-0000000000aa', 'merchant_new', 77);
  PERFORM pg_temp.check(pg_temp.link(_id, NULL, '70000000-0000-4000-8000-00000000000f') ->> 'success' = 'true', 'AA moves to another account');
  PERFORM pg_temp.check(
    (SELECT last_payment_id IS NULL AND merchant_key = 'merchant_new' FROM public.prime_connections WHERE tenant_id = '60000000-0000-4000-8000-0000000000aa'),
    'another account: payment history starts afresh, key follows the login');
END $$;

-- 8. Only the server links and checks codes; a store reads only the outcome,
-- never the phone the code goes to or the codes, and cannot write requests.
SELECT set_config('test.role', 'authenticated', false);
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.link_prime_request(gen_random_uuid(), NULL, NULL)$$) = '42501',
  'a signed-in user cannot call link_prime_request');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.prime_link_code_check(gen_random_uuid(), gen_random_uuid(), 'x')$$) = '42501',
  'a signed-in user cannot call prime_link_code_check');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.approve_prime_link_request(gen_random_uuid(), NULL, gen_random_uuid(), true, 'x')$$) = '42501',
  'a signed-in user cannot call approve_prime_link_request');
-- A call with no role at all (no request claims) is not the server either.
SELECT set_config('test.role', 'none', false);
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.link_prime_request(gen_random_uuid(), NULL, NULL)$$) = '42501',
  'link_prime_request refuses a caller with no role');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.prime_link_code_check(gen_random_uuid(), gen_random_uuid(), 'x')$$) = '42501',
  'prime_link_code_check refuses a caller with no role');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.approve_prime_link_request(gen_random_uuid(), NULL, gen_random_uuid(), true, 'x')$$) = '42501',
  'approve_prime_link_request refuses a caller with no role');
SELECT set_config('test.role', '', false);
SET ROLE authenticated;
SELECT pg_temp.check(
  pg_temp.raised($$SELECT outcome, checked_at, prime_phone FROM public.prime_link_requests$$) IS NULL,
  'a store reads its request''s outcome');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT prime_login_id FROM public.prime_link_requests$$) = '42501',
  'a store cannot read the Prime login found');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT prime_shops FROM public.prime_link_requests$$) = '42501',
  'a store cannot read the Prime shops found');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT code_phone FROM public.prime_link_requests$$) = '42501',
  'a store cannot read the phone its code goes to');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT code_verified_login, approval_reason FROM public.prime_link_requests$$) = '42501',
  'a store cannot read the proof or the staff reason');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT code_hash FROM public.prime_link_codes$$) = '42501',
  'a store cannot read the codes');
SELECT pg_temp.check(
  pg_temp.raised($$INSERT INTO public.prime_link_requests (tenant_id, prime_phone) VALUES ('60000000-0000-4000-8000-000000000004', '07701234567')$$) = '42501',
  'a store cannot write a request itself');
SELECT pg_temp.check(
  pg_temp.raised($$UPDATE public.prime_link_requests SET code_verified_login = 'x'$$) = '42501',
  'a store cannot mark its own request proved');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.link_prime_request(gen_random_uuid(), NULL, NULL)$$) = '42501',
  'link_prime_request is not executable by authenticated');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.prime_link_code_check(gen_random_uuid(), gen_random_uuid(), 'x')$$) = '42501',
  'prime_link_code_check is not executable by authenticated');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT * FROM public.prime_link_request_holders(ARRAY[gen_random_uuid()])$$) = '42501',
  'prime_link_request_holders is not executable by authenticated');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT * FROM public.prime_link_request_wrong_tries(ARRAY[gen_random_uuid()])$$) = '42501',
  'prime_link_request_wrong_tries is not executable by authenticated');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT * FROM public.prime_link_code_wrong_tries('x')$$) = '42501',
  'prime_link_code_wrong_tries is not executable by authenticated');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.prime_link_code_failures('x')$$) = '42501',
  'prime_link_code_failures is not executable by authenticated');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.prime_link_code_locked('x')$$) = '42501',
  'prime_link_code_locked is not executable by authenticated');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.prime_link_code_locked_for('x', gen_random_uuid())$$) = '42501',
  'prime_link_code_locked_for is not executable by authenticated');
SELECT pg_temp.check(
  pg_temp.raised($$SELECT public.approve_prime_link_request(gen_random_uuid(), NULL, gen_random_uuid(), true, 'x')$$) = '42501',
  'approve_prime_link_request is not executable by authenticated');
RESET ROLE;

-- 9. prime_account_taken: what the server asks before showing a store an account's shops.
SELECT pg_temp.check(public.prime_account_taken('60000000-0000-4000-8000-000000000004', '+964 777 970 3832'), 'AA''s account is taken for anyone else');
SELECT pg_temp.check(NOT public.prime_account_taken('60000000-0000-4000-8000-000000000001', 'merchant_s'), 'S''s own account is not taken for S');
SELECT pg_temp.check(public.prime_account_taken('60000000-0000-4000-8000-000000000001', 'merchant_w'), 'an account another store proved is taken');
SELECT pg_temp.check(NOT public.prime_account_taken('60000000-0000-4000-8000-000000000001', 'nobody'), 'an unknown account is free');
