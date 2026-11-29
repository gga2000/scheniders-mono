-- Behaviour test for the step-up migration (security audit 29 Nov 2026,
-- A-03), run against 20261129190400_auth_step_up.sql and the newest
-- definition of auth_user_has_password (run.sh). Every check raises on a
-- wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   auth_user_has_password says whether the account has a password at all
--   (none, empty or missing account: false), and only the service role may
--   call it;
--   auth_step_up_proofs is the service role's alone: RLS on, nothing for
--   anon or authenticated;
--   a password or passkey proof has a token hash, an email-link grant has
--   none; a token hash is used once; a proof cannot expire before it is made;
--   a user's proofs go with the user;
--   passkey_challenges takes 'step_up' (with a user) and still takes the
--   rows the deployed code writes;
--   auth.users takes a new password hash only with an auth_password_writes
--   row for that account from the last 60 seconds, spent by the change, also
--   when the account had no password (Google only), also when the auth
--   server's own role writes it; an unchanged hash, a cleared one, and the
--   random one stored when an invited account opens its invite pass without
--   a row; new accounts and other columns are not touched; nobody but the
--   service role reaches auth_password_writes (20261129190410).

\set ON_ERROR_STOP 1

INSERT INTO auth.users (id, encrypted_password) VALUES
  ('a0000000-0000-4000-8000-000000000001', '$2a$10$abcdefghijklmnopqrstuv'),  -- has a password
  ('a0000000-0000-4000-8000-000000000002', NULL),                             -- Google only
  ('a0000000-0000-4000-8000-000000000003', '');                               -- invited, none yet

DO $t$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000001';
    google constant uuid := 'a0000000-0000-4000-8000-000000000002';
    invited constant uuid := 'a0000000-0000-4000-8000-000000000003';
    sess constant uuid := 'c0000000-0000-4000-8000-000000000001';
    refused boolean;
    n integer;
BEGIN
    IF NOT public.auth_user_has_password(owner) THEN RAISE EXCEPTION 'owner has a password'; END IF;
    IF public.auth_user_has_password(google) THEN RAISE EXCEPTION 'a null password is no password'; END IF;
    IF public.auth_user_has_password(invited) THEN RAISE EXCEPTION 'an empty password is no password'; END IF;
    IF public.auth_user_has_password('a0000000-0000-4000-8000-0000000000ff') THEN RAISE EXCEPTION 'a missing account has no password'; END IF;

    -- Who may call it and read the table.
    IF has_function_privilege('anon', 'public.auth_user_has_password(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'anon may call auth_user_has_password'; END IF;
    IF has_function_privilege('authenticated', 'public.auth_user_has_password(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'authenticated may call auth_user_has_password'; END IF;
    IF NOT has_function_privilege('service_role', 'public.auth_user_has_password(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'service_role cannot call auth_user_has_password'; END IF;
    IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.auth_user_has_password(uuid)'::regprocedure) THEN RAISE EXCEPTION 'auth_user_has_password must be security definer'; END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.auth_step_up_proofs'::regclass) THEN RAISE EXCEPTION 'RLS is off on auth_step_up_proofs'; END IF;
    IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'auth_step_up_proofs') <> 0 THEN RAISE EXCEPTION 'auth_step_up_proofs has a policy'; END IF;
    IF has_table_privilege('anon', 'public.auth_step_up_proofs', 'SELECT')
       OR has_table_privilege('authenticated', 'public.auth_step_up_proofs', 'SELECT')
       OR has_table_privilege('authenticated', 'public.auth_step_up_proofs', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_step_up_proofs', 'UPDATE') THEN
        RAISE EXCEPTION 'a browser role can reach auth_step_up_proofs';
    END IF;
    IF NOT has_table_privilege('service_role', 'public.auth_step_up_proofs', 'INSERT') THEN RAISE EXCEPTION 'service_role cannot write proofs'; END IF;

    -- A proof the browser holds has a token; an email-link grant has none.
    INSERT INTO public.auth_step_up_proofs (user_id, session_id, method, token_hash, expires_at)
        VALUES (owner, sess, 'password', 'hash-1', now() + interval '5 minutes');
    INSERT INTO public.auth_step_up_proofs (user_id, session_id, method, expires_at)
        VALUES (owner, sess, 'recovery', now() + interval '30 minutes');
    BEGIN
        INSERT INTO public.auth_step_up_proofs (user_id, session_id, method, expires_at) VALUES (owner, sess, 'passkey', now() + interval '5 minutes');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a passkey proof without a token was taken'; END IF;
    BEGIN
        INSERT INTO public.auth_step_up_proofs (user_id, session_id, method, token_hash, expires_at) VALUES (owner, sess, 'invite', 'hash-2', now() + interval '5 minutes');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'an email-link grant with a token was taken'; END IF;
    BEGIN
        INSERT INTO public.auth_step_up_proofs (user_id, session_id, method, token_hash, expires_at) VALUES (owner, sess, 'password', 'hash-1', now() + interval '5 minutes');
        refused := false;
    EXCEPTION WHEN unique_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a token hash was taken twice'; END IF;
    BEGIN
        INSERT INTO public.auth_step_up_proofs (user_id, session_id, method, token_hash, expires_at) VALUES (owner, sess, 'password', 'hash-3', now() - interval '1 minute');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a proof that expired before it was made was taken'; END IF;
    BEGIN
        INSERT INTO public.auth_step_up_proofs (user_id, session_id, method, token_hash, expires_at) VALUES (owner, sess, 'sms', 'hash-4', now() + interval '5 minutes');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'an unknown method was taken'; END IF;

    -- Spending is one update; a second finds nothing.
    UPDATE public.auth_step_up_proofs SET used_at = now() WHERE token_hash = 'hash-1' AND used_at IS NULL AND expires_at > now();
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN RAISE EXCEPTION 'first spend changed % rows', n; END IF;
    UPDATE public.auth_step_up_proofs SET used_at = now() WHERE token_hash = 'hash-1' AND used_at IS NULL AND expires_at > now();
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 THEN RAISE EXCEPTION 'a spent proof was spent again'; END IF;

    -- passkey_challenges: 'step_up' with a user; the deployed rows still fit.
    INSERT INTO public.passkey_challenges (challenge, purpose, user_id) VALUES ('c1', 'step_up', owner);
    INSERT INTO public.passkey_challenges (challenge, purpose, user_id) VALUES ('c2', 'register', owner);
    INSERT INTO public.passkey_challenges (challenge, purpose, user_id) VALUES ('c3', 'signin', NULL);
    BEGIN
        INSERT INTO public.passkey_challenges (challenge, purpose, user_id) VALUES ('c4', 'step_up', NULL);
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a step_up challenge without a user was taken'; END IF;
    BEGIN
        INSERT INTO public.passkey_challenges (challenge, purpose, user_id) VALUES ('c5', 'other', owner);
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'an unknown challenge purpose was taken'; END IF;

    -- A user's proofs go with the user.
    DELETE FROM auth.users WHERE id = owner;
    SELECT count(*) INTO n FROM public.auth_step_up_proofs;
    IF n <> 0 THEN RAISE EXCEPTION '% proofs outlived their user', n; END IF;
END;
$t$;

INSERT INTO auth.users (id, email, encrypted_password, invited_at, email_confirmed_at) VALUES
  ('a0000000-0000-4000-8000-000000000011', 'owner@shop.iq', '$2a$10$ownerownerownerownerowO', NULL, now()),   -- has a password
  ('a0000000-0000-4000-8000-000000000012', 'google@shop.iq', NULL, NULL, now()),                             -- Google only
  ('a0000000-0000-4000-8000-000000000013', 'hire@shop.iq', NULL, now(), NULL),                               -- invited, link not opened
  ('a0000000-0000-4000-8000-000000000014', 'staff@shop.iq', NULL, now(), now());                             -- invited, joined, no password

DO $guard$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000011';
    google constant uuid := 'a0000000-0000-4000-8000-000000000012';
    hire constant uuid := 'a0000000-0000-4000-8000-000000000013';
    staff constant uuid := 'a0000000-0000-4000-8000-000000000014';
    refused boolean;
    code text;
    n integer;
    hash text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'auth_users_guard_password_write' AND tgrelid = 'auth.users'::regclass) THEN
        RAISE EXCEPTION 'the password guard trigger is missing';
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.auth_password_writes'::regclass) THEN RAISE EXCEPTION 'RLS is off on auth_password_writes'; END IF;
    IF has_table_privilege('anon', 'public.auth_password_writes', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_password_writes', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_password_writes', 'SELECT') THEN
        RAISE EXCEPTION 'a browser role can reach auth_password_writes';
    END IF;
    IF NOT has_table_privilege('service_role', 'public.auth_password_writes', 'INSERT') THEN RAISE EXCEPTION 'service_role cannot allow a password write'; END IF;
    IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.auth_users_guard_password_write()'::regprocedure) THEN RAISE EXCEPTION 'the guard must be security definer'; END IF;

    -- A thief's direct PUT /auth/v1/user: the auth server's role writes a new hash, no row.
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$thiefthiefthiefthiefthO', confirmation_token = '' WHERE id = owner;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a new password without a row was stored'; END IF;
    SELECT encrypted_password INTO hash FROM auth.users WHERE id = owner;
    IF hash <> '$2a$10$ownerownerownerownerowO' THEN RAISE EXCEPTION 'the refused change was stored'; END IF;

    -- The route: the server writes a row, then the auth server stores the change once.
    INSERT INTO public.auth_password_writes (user_id) VALUES (owner);
    SET LOCAL ROLE supabase_auth_admin;
    UPDATE auth.users SET encrypted_password = '$2a$10$newnewnewnewnewnewnewnO', confirmation_token = '' WHERE id = owner;
    RESET ROLE;
    SELECT encrypted_password INTO hash FROM auth.users WHERE id = owner;
    IF hash <> '$2a$10$newnewnewnewnewnewnewnO' THEN RAISE EXCEPTION 'the allowed change was not stored'; END IF;
    SELECT count(*) INTO n FROM public.auth_password_writes WHERE user_id = owner;
    IF n <> 0 THEN RAISE EXCEPTION 'the change did not spend its row'; END IF;
    -- The same permission does not work twice.
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$againagainagainagainagO' WHERE id = owner;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a spent permission allowed a second change'; END IF;

    -- A row that ran out, or another account's, allows nothing.
    INSERT INTO public.auth_password_writes (user_id, created_at, expires_at) VALUES (owner, now() - interval '2 minutes', now() - interval '61 seconds');
    INSERT INTO public.auth_password_writes (user_id) VALUES (google);
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$lateslatelatelatelatelO' WHERE id = owner;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'an expired or foreign row allowed a change'; END IF;
    DELETE FROM public.auth_password_writes;
    BEGIN
        INSERT INTO public.auth_password_writes (user_id, expires_at) VALUES (owner, now() + interval '10 minutes');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a permission longer than 60 seconds was taken'; END IF;

    -- A Google-only account's first password needs the row too.
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$firstfirstfirstfirstfiO' WHERE id = google;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a first password without a row was stored'; END IF;
    INSERT INTO public.auth_password_writes (user_id) VALUES (google);
    UPDATE auth.users SET encrypted_password = '$2a$10$firstfirstfirstfirstfiO' WHERE id = google;

    -- The auth server's own writes that need no row.
    SET LOCAL ROLE supabase_auth_admin;
    -- the invite link opened: a random password before the account is confirmed
    UPDATE auth.users SET encrypted_password = '$2a$10$randomrandomrandomrandO', confirmation_token = '' WHERE id = hire;
    UPDATE auth.users SET email_confirmed_at = now() WHERE id = hire;
    -- the same hash written again with other columns, and a cleared password
    UPDATE auth.users SET encrypted_password = encrypted_password, confirmation_token = 'x' WHERE id = owner;
    UPDATE auth.users SET encrypted_password = NULL WHERE id = google;
    UPDATE auth.users SET encrypted_password = '' WHERE id = google;
    -- other columns, and a new account with a password
    UPDATE auth.users SET email = 'owner2@shop.iq' WHERE id = owner;
    INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at) VALUES ('a0000000-0000-4000-8000-000000000015', 'new@shop.iq', '$2a$10$newaccountnewaccountnO', now());
    -- an invited account that already joined is not "invited" any more
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$staffstaffstaffstaffstO' WHERE id = staff;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a joined invitee got a password without a row'; END IF;

    -- None of those spent anything.
    INSERT INTO public.auth_password_writes (user_id) VALUES (owner);
    UPDATE auth.users SET encrypted_password = encrypted_password WHERE id = owner;
    SELECT count(*) INTO n FROM public.auth_password_writes WHERE user_id = owner;
    IF n <> 1 THEN RAISE EXCEPTION 'an unchanged hash spent the row'; END IF;

    -- What the auth server is told when it is refused.
    DELETE FROM public.auth_password_writes;
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$codecodecodecodecodecO' WHERE id = owner;
        code := NULL;
    EXCEPTION WHEN OTHERS THEN code := SQLSTATE;
    END;
    IF code IS DISTINCT FROM '42501' THEN RAISE EXCEPTION 'refusal code was %', code; END IF;
END;
$guard$;
