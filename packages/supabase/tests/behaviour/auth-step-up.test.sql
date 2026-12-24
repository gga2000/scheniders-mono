-- Behaviour test for the step-up migration (security audit 29 Nov 2026,
-- A-03), run against 20261129215356_auth_step_up.sql and the newest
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
--   auth.users takes a new password hash only with a live auth_password_writes
--   row for that account (refused at once without one), and at COMMIT spends
--   the row of the request that made the change, written before that
--   change's transaction began: the one whose session is still signed in,
--   or, with no session (the staff reset), the one the account's
--   app_metadata names with every session gone; also when the
--   account had no password (Google only), also when the auth server's own
--   role writes it; an unchanged hash, a cleared one, and the random one
--   stored when an invited account opens its invite pass without a row; new
--   accounts and other columns are not touched; nobody but the service role
--   reaches auth_password_writes (20261129224752).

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
INSERT INTO auth.sessions (id, user_id) VALUES
  ('b0000000-0000-4000-8000-0000000011a0', 'a0000000-0000-4000-8000-000000000011'),
  ('b0000000-0000-4000-8000-0000000012a0', 'a0000000-0000-4000-8000-000000000012');

-- The app's permission row as it is written: in a transaction of its own,
-- before the auth server opens the one that changes the password. A block
-- below is one transaction, so the row is dated a second before it began.
CREATE FUNCTION pg_temp.allow(p_user_id uuid, p_session_id uuid) RETURNS uuid LANGUAGE sql AS $$
    INSERT INTO public.auth_password_writes (user_id, session_id, created_at, expires_at)
    VALUES (p_user_id, p_session_id, now() - interval '1 second', now() + interval '59 seconds')
    RETURNING id;
$$;

DO $guard$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000011';
    owner_session constant uuid := 'b0000000-0000-4000-8000-0000000011a0';
    google constant uuid := 'a0000000-0000-4000-8000-000000000012';
    google_session constant uuid := 'b0000000-0000-4000-8000-0000000012a0';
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

    -- A thief's direct PUT /auth/v1/user: the auth server's role writes a new hash, no row: refused at once.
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

    -- The route: the server writes a row for the session it verified, then the
    -- auth server stores the change; at COMMIT (what SET CONSTRAINTS ... IMMEDIATE runs now) it spends the row.
    PERFORM pg_temp.allow(owner, owner_session);
    SET LOCAL ROLE supabase_auth_admin;
    UPDATE auth.users SET encrypted_password = '$2a$10$newnewnewnewnewnewnewnO', confirmation_token = '' WHERE id = owner;
    SET CONSTRAINTS ALL IMMEDIATE;
    SET CONSTRAINTS ALL DEFERRED;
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
    -- Two changes in one transaction on one row: the second is refused at COMMIT.
    PERFORM pg_temp.allow(owner, owner_session);
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$twicetwicetwicetwiceO1' WHERE id = owner;
        UPDATE auth.users SET encrypted_password = '$2a$10$twicetwicetwicetwiceO2' WHERE id = owner;
        SET CONSTRAINTS ALL IMMEDIATE;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    SET CONSTRAINTS ALL DEFERRED;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'one row allowed two changes'; END IF;
    DELETE FROM public.auth_password_writes;

    -- A row that ran out, or another account's, allows nothing.
    INSERT INTO public.auth_password_writes (user_id, session_id, created_at, expires_at) VALUES (owner, owner_session, now() - interval '2 minutes', now() - interval '61 seconds');
    PERFORM pg_temp.allow(google, google_session);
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

    -- A live row for a session that is not signed in passes the first check and is refused at COMMIT.
    PERFORM pg_temp.allow(owner, 'b0000000-0000-4000-8000-00000000ffff');
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$nosessionnosessionnosO' WHERE id = owner;
        SET CONSTRAINTS ALL IMMEDIATE;
        code := NULL;
    EXCEPTION WHEN OTHERS THEN code := SQLSTATE;
    END;
    SET CONSTRAINTS ALL DEFERRED;
    RESET ROLE;
    IF code IS DISTINCT FROM '42501' THEN RAISE EXCEPTION 'a row for a session not signed in: %', coalesce(code, 'stored'); END IF;
    DELETE FROM public.auth_password_writes;

    -- A row written after the changing transaction began (here: inside it) passes the first check and is refused at COMMIT.
    INSERT INTO public.auth_password_writes (user_id, session_id) VALUES (owner, owner_session);
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$insideinsideinsideinsO' WHERE id = owner;
        SET CONSTRAINTS ALL IMMEDIATE;
        code := NULL;
    EXCEPTION WHEN OTHERS THEN code := SQLSTATE;
    END;
    SET CONSTRAINTS ALL DEFERRED;
    RESET ROLE;
    IF code IS DISTINCT FROM '42501' THEN RAISE EXCEPTION 'a row written after the change began: %', coalesce(code, 'stored'); END IF;
    DELETE FROM public.auth_password_writes;

    -- A Google-only account's first password needs the row too.
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$firstfirstfirstfirstfiO' WHERE id = google;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a first password without a row was stored'; END IF;
    PERFORM pg_temp.allow(google, google_session);
    UPDATE auth.users SET encrypted_password = '$2a$10$firstfirstfirstfirstfiO' WHERE id = google;
    SET CONSTRAINTS ALL IMMEDIATE;
    SET CONSTRAINTS ALL DEFERRED;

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
    SET CONSTRAINTS ALL IMMEDIATE;
    SET CONSTRAINTS ALL DEFERRED;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a joined invitee got a password without a row'; END IF;

    -- None of those spent anything.
    PERFORM pg_temp.allow(owner, owner_session);
    UPDATE auth.users SET encrypted_password = encrypted_password WHERE id = owner;
    SET CONSTRAINTS ALL IMMEDIATE;
    SET CONSTRAINTS ALL DEFERRED;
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

-- ---------------------------------------------------------------------------
-- The permission is for the request that asked (20261129224752, review rounds 3 and 4).
-- A thief looping PUT /auth/v1/user with another session's token gets past
-- the first check in the moment between the app writing the owner's row and
-- the owner's change. The auth server stores the hash and signs out every
-- other session in one transaction, so the thief's change deletes the
-- owner's session: at COMMIT it has no row to spend and rolls back, and the
-- owner's change, waiting on the account's row, then goes through.

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_app_meta_data) VALUES
  ('a0000000-0000-4000-8000-000000000021', 'race@shop.iq', '$2a$10$raceownerraceownerracO', now(), '{}'),   -- two sessions race
  ('a0000000-0000-4000-8000-000000000022', 'reset@shop.iq', '$2a$10$staffresetstaffresetsO', now(), '{"provider": "email", "signup_wait": "t1"}'),  -- the staff console resets it
  ('a0000000-0000-4000-8000-000000000023', 'later@shop.iq', '$2a$10$laterlaterlaterlaterlO', now(), '{}'),  -- others signed out after the change
  ('a0000000-0000-4000-8000-000000000024', 'promote@shop.iq', '$2a$10$promotepromotepromotO', now(), '{}'),  -- the staff reset, while a thief signs himself out
  ('a0000000-0000-4000-8000-000000000025', 'twice@shop.iq', '$2a$10$twicetwicetwicetwicetO', now(), '{}'),  -- a row left by the owner's other session
  ('a0000000-0000-4000-8000-000000000026', 'newsess@shop.iq', '$2a$10$newsessnewsessnewsesO', now(), '{}');  -- the owner signs in again while a thief's change is open
INSERT INTO auth.sessions (id, user_id) VALUES
  ('b0000000-0000-4000-8000-0000000021a0', 'a0000000-0000-4000-8000-000000000021'),  -- the owner's
  ('b0000000-0000-4000-8000-0000000021b0', 'a0000000-0000-4000-8000-000000000021'),  -- the thief's
  ('b0000000-0000-4000-8000-0000000022a0', 'a0000000-0000-4000-8000-000000000022'),
  ('b0000000-0000-4000-8000-0000000022b0', 'a0000000-0000-4000-8000-000000000022'),  -- a thief's
  ('b0000000-0000-4000-8000-0000000023a0', 'a0000000-0000-4000-8000-000000000023'),
  ('b0000000-0000-4000-8000-0000000023b0', 'a0000000-0000-4000-8000-000000000023'),
  ('b0000000-0000-4000-8000-0000000024a0', 'a0000000-0000-4000-8000-000000000024'),  -- the owner's
  ('b0000000-0000-4000-8000-0000000024b0', 'a0000000-0000-4000-8000-000000000024'),  -- the thief's
  ('b0000000-0000-4000-8000-0000000025a0', 'a0000000-0000-4000-8000-000000000025'),  -- the session changing it
  ('b0000000-0000-4000-8000-0000000025b0', 'a0000000-0000-4000-8000-000000000025'),  -- the owner's other one
  ('b0000000-0000-4000-8000-0000000026a0', 'a0000000-0000-4000-8000-000000000026'),  -- the owner's
  ('b0000000-0000-4000-8000-0000000026b0', 'a0000000-0000-4000-8000-000000000026');  -- the thief's
-- /api/auth/password has just allowed the owner's change, for the owner's session.
INSERT INTO public.auth_password_writes (user_id, session_id) VALUES
  ('a0000000-0000-4000-8000-000000000021', 'b0000000-0000-4000-8000-0000000021a0');
-- The staff console's allowPasswordWrite, with no session, right before its admin call.
INSERT INTO public.auth_password_writes (id, user_id, session_id) VALUES
  ('c0000000-0000-4000-8000-000000000024', 'a0000000-0000-4000-8000-000000000024', NULL);

DO $shape$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
         WHERE tgname = 'auth_users_check_password_write_session' AND tgrelid = 'auth.users'::regclass
           AND tgconstraint <> 0 AND tgdeferrable AND tginitdeferred
    ) THEN
        RAISE EXCEPTION 'the session check must be a constraint trigger, deferred to COMMIT';
    END IF;
    IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.auth_users_check_password_write_session()'::regprocedure) THEN
        RAISE EXCEPTION 'the session check must be security definer';
    END IF;
    IF pg_get_functiondef('public.auth_users_check_password_write_session()'::regprocedure) ILIKE '%skip locked%' THEN
        RAISE EXCEPTION 'a second writer must wait for the first, not skip its row';
    END IF;
    IF has_function_privilege('authenticated', 'public.auth_password_write_needs_permission(text, text, timestamptz, timestamptz, timestamptz)', 'EXECUTE') THEN
        RAISE EXCEPTION 'the rule should not be callable from the browser';
    END IF;
END;
$shape$;

CREATE EXTENSION IF NOT EXISTS dblink;

CREATE FUNCTION pg_temp.wait_for(p_pid integer, p_label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE _tries integer := 0;
BEGIN
  WHILE NOT EXISTS (SELECT 1 FROM pg_locks WHERE pid = p_pid AND NOT granted) LOOP
    _tries := _tries + 1;
    IF _tries > 200 THEN RAISE EXCEPTION 'FAIL %: it never waited on the other session', p_label; END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
END $$;

-- Two database sessions, as the auth server runs two requests at once.
DO $race$
DECLARE
    _conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
        current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
    _owner_pid integer;
    _thief_commit text;
    _thief_error text;
    _owner_commit text;
    hash text;
    n integer;
BEGIN
    PERFORM dblink_connect('thief', _conn);
    PERFORM dblink_connect('owner', _conn);
    SELECT pid INTO _owner_pid FROM dblink('owner', 'SELECT pg_backend_pid()') AS t(pid integer);
    PERFORM dblink_exec('thief', 'SET ROLE supabase_auth_admin');
    PERFORM dblink_exec('owner', 'SET ROLE supabase_auth_admin');

    -- The thief's PUT /auth/v1/user lands first: the new hash (the owner's
    -- row lets it past the first check), then every session but the thief's goes.
    PERFORM dblink_exec('thief', 'BEGIN');
    PERFORM dblink_exec('thief', $q$UPDATE auth.users SET encrypted_password = '$2a$10$thiefracethiefracethiO' WHERE id = 'a0000000-0000-4000-8000-000000000021'$q$);
    PERFORM dblink_exec('thief', $q$DELETE FROM auth.sessions WHERE id <> 'b0000000-0000-4000-8000-0000000021b0' AND user_id = 'a0000000-0000-4000-8000-000000000021'$q$);

    -- The owner's change, asked by the app, arrives while that is open: it waits.
    PERFORM dblink_exec('owner', 'BEGIN');
    PERFORM dblink_send_query('owner', $q$UPDATE auth.users SET encrypted_password = '$2a$10$ownerraceownerraceownO' WHERE id = 'a0000000-0000-4000-8000-000000000021'$q$);
    PERFORM pg_temp.wait_for(_owner_pid, 'the owner''s change');

    -- The thief's COMMIT: the session the row was for is gone, so all of it rolls back.
    _thief_commit := dblink_exec('thief', 'COMMIT', false);
    _thief_error := dblink_error_message('thief');

    -- The owner's change goes through, spends the row, and signs the thief out.
    PERFORM * FROM dblink_get_result('owner') AS t(status text);
    PERFORM * FROM dblink_get_result('owner') AS t(status text);
    PERFORM dblink_exec('owner', $q$DELETE FROM auth.sessions WHERE id <> 'b0000000-0000-4000-8000-0000000021a0' AND user_id = 'a0000000-0000-4000-8000-000000000021'$q$);
    _owner_commit := dblink_exec('owner', 'COMMIT', false);
    PERFORM dblink_disconnect('thief');
    PERFORM dblink_disconnect('owner');

    IF _thief_commit IS DISTINCT FROM 'ERROR' THEN RAISE EXCEPTION 'the thief''s racing change was stored (%)', _thief_commit; END IF;
    IF _thief_error NOT ILIKE '%not the one the app allowed%' THEN RAISE EXCEPTION 'the thief was refused for another reason: %', _thief_error; END IF;
    IF _owner_commit IS DISTINCT FROM 'COMMIT' THEN RAISE EXCEPTION 'the owner''s change was refused (%)', _owner_commit; END IF;
    SELECT encrypted_password INTO hash FROM auth.users WHERE id = 'a0000000-0000-4000-8000-000000000021';
    IF hash IS DISTINCT FROM '$2a$10$ownerraceownerraceownO' THEN RAISE EXCEPTION 'the stored password is %', hash; END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.sessions WHERE id = 'b0000000-0000-4000-8000-0000000021a0') THEN
        RAISE EXCEPTION 'the owner was signed out';
    END IF;
    IF EXISTS (SELECT 1 FROM auth.sessions WHERE id = 'b0000000-0000-4000-8000-0000000021b0') THEN
        RAISE EXCEPTION 'the thief is still signed in';
    END IF;
    SELECT count(*) INTO n FROM public.auth_password_writes WHERE user_id = 'a0000000-0000-4000-8000-000000000021';
    IF n <> 0 THEN RAISE EXCEPTION 'the owner''s change did not spend the row'; END IF;
END;
$race$;

-- The staff reset's row (no session) while a thief changes the password and,
-- with his change still open (the auth server sends its emails inside the
-- transaction), signs his own session out from another connection: at
-- COMMIT no session is left, but the admin call's app_metadata does not name
-- the row, so his change rolls back. The staff reset then goes through.
DO $star$
DECLARE
    _conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
        current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
    _thief_commit text;
    _thief_error text;
    _staff_commit text;
    hash text;
    n integer;
BEGIN
    PERFORM dblink_connect('thief', _conn);
    PERFORM dblink_connect('logout', _conn);
    PERFORM dblink_connect('staff', _conn);
    PERFORM dblink_exec('thief', 'SET ROLE supabase_auth_admin');
    PERFORM dblink_exec('logout', 'SET ROLE supabase_auth_admin');
    PERFORM dblink_exec('staff', 'SET ROLE supabase_auth_admin');

    -- The thief's PUT /auth/v1/user { password } with his session T: the hash, then LogoutAllExceptMe(T).
    PERFORM dblink_exec('thief', 'BEGIN');
    PERFORM dblink_exec('thief', $q$UPDATE auth.users SET encrypted_password = '$2a$10$thiefstarthiefstarthiO' WHERE id = 'a0000000-0000-4000-8000-000000000024'$q$);
    PERFORM dblink_exec('thief', $q$DELETE FROM auth.sessions WHERE id <> 'b0000000-0000-4000-8000-0000000024b0' AND user_id = 'a0000000-0000-4000-8000-000000000024'$q$);
    -- Meanwhile his POST /auth/v1/logout with T commits on its own.
    PERFORM dblink_exec('logout', $q$DELETE FROM auth.sessions WHERE id = 'b0000000-0000-4000-8000-0000000024b0'$q$);
    _thief_commit := dblink_exec('thief', 'COMMIT', false);
    _thief_error := dblink_error_message('thief');

    -- The staff console's updateUserById({ password, app_metadata: { fermi_password_write } }):
    -- UpdatePassword (hash, then Logout of every session), then UpdateAppMetaData, one transaction.
    PERFORM dblink_exec('staff', 'BEGIN');
    PERFORM dblink_exec('staff', $q$UPDATE auth.users SET encrypted_password = '$2a$10$staffstarstaffstarstaO' WHERE id = 'a0000000-0000-4000-8000-000000000024'$q$);
    PERFORM dblink_exec('staff', $q$DELETE FROM auth.sessions WHERE user_id = 'a0000000-0000-4000-8000-000000000024'$q$);
    PERFORM dblink_exec('staff', $q$UPDATE auth.users SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}') || '{"fermi_password_write": "c0000000-0000-4000-8000-000000000024"}' WHERE id = 'a0000000-0000-4000-8000-000000000024'$q$);
    _staff_commit := dblink_exec('staff', 'COMMIT', false);
    PERFORM dblink_disconnect('thief');
    PERFORM dblink_disconnect('logout');
    PERFORM dblink_disconnect('staff');

    IF _thief_commit IS DISTINCT FROM 'ERROR' THEN RAISE EXCEPTION 'the thief took the staff reset''s row (%)', _thief_commit; END IF;
    IF _thief_error NOT ILIKE '%not the one the app allowed%' THEN RAISE EXCEPTION 'the thief was refused for another reason: %', _thief_error; END IF;
    IF _staff_commit IS DISTINCT FROM 'COMMIT' THEN RAISE EXCEPTION 'the staff reset was refused (%)', _staff_commit; END IF;
    SELECT encrypted_password INTO hash FROM auth.users WHERE id = 'a0000000-0000-4000-8000-000000000024';
    IF hash IS DISTINCT FROM '$2a$10$staffstarstaffstarstaO' THEN RAISE EXCEPTION 'the stored password is %', hash; END IF;
    SELECT count(*) INTO n FROM public.auth_password_writes WHERE user_id = 'a0000000-0000-4000-8000-000000000024';
    IF n <> 0 THEN RAISE EXCEPTION 'the staff reset did not spend its row'; END IF;
END;
$star$;

-- A row the app writes for a session that signs in while a thief's change
-- is still open (review round 4, demo 2): the thief's PUT, with the owner's
-- row letting it past the first check, signs out the owner's session R;
-- meanwhile the owner signs in on another device (session N) and the app
-- allows a change for N. N's row was written after the thief's transaction
-- began, so his change cannot spend it and rolls back; the owner's change
-- from N, in a transaction of its own, then can.
INSERT INTO public.auth_password_writes (user_id, session_id) VALUES
  ('a0000000-0000-4000-8000-000000000026', 'b0000000-0000-4000-8000-0000000026a0');

DO $newsession$
DECLARE
    _conn constant text := format('dbname=%s user=%s port=%s host=%s', current_database(), current_user,
        current_setting('port'), split_part(current_setting('unix_socket_directories'), ',', 1));
    _thief_commit text;
    _thief_error text;
    _owner_commit text;
    hash text;
BEGIN
    PERFORM dblink_connect('thief', _conn);
    PERFORM dblink_connect('signin', _conn);
    PERFORM dblink_connect('owner', _conn);
    PERFORM dblink_exec('thief', 'SET ROLE supabase_auth_admin');
    PERFORM dblink_exec('owner', 'SET ROLE supabase_auth_admin');

    -- The thief's PUT /auth/v1/user { password } with his session T: the hash, then LogoutAllExceptMe(T).
    PERFORM dblink_exec('thief', 'BEGIN');
    PERFORM dblink_exec('thief', $q$UPDATE auth.users SET encrypted_password = '$2a$10$thiefnewthiefnewthiefO' WHERE id = 'a0000000-0000-4000-8000-000000000026'$q$);
    PERFORM dblink_exec('thief', $q$DELETE FROM auth.sessions WHERE id <> 'b0000000-0000-4000-8000-0000000026b0' AND user_id = 'a0000000-0000-4000-8000-000000000026'$q$);
    -- The owner's new sign-in N (the auth server) and the app's row for N (the service role), each committed.
    PERFORM dblink_exec('signin', $q$INSERT INTO auth.sessions (id, user_id) VALUES ('b0000000-0000-4000-8000-0000000026c0', 'a0000000-0000-4000-8000-000000000026')$q$);
    PERFORM dblink_exec('signin', $q$INSERT INTO public.auth_password_writes (user_id, session_id) VALUES ('a0000000-0000-4000-8000-000000000026', 'b0000000-0000-4000-8000-0000000026c0')$q$);
    _thief_commit := dblink_exec('thief', 'COMMIT', false);
    _thief_error := dblink_error_message('thief');

    -- The owner's change from N: the hash, then every session but N goes.
    PERFORM dblink_exec('owner', 'BEGIN');
    PERFORM dblink_exec('owner', $q$UPDATE auth.users SET encrypted_password = '$2a$10$ownernewownernewownerO' WHERE id = 'a0000000-0000-4000-8000-000000000026'$q$);
    PERFORM dblink_exec('owner', $q$DELETE FROM auth.sessions WHERE id <> 'b0000000-0000-4000-8000-0000000026c0' AND user_id = 'a0000000-0000-4000-8000-000000000026'$q$);
    _owner_commit := dblink_exec('owner', 'COMMIT', false);
    PERFORM dblink_disconnect('thief');
    PERFORM dblink_disconnect('signin');
    PERFORM dblink_disconnect('owner');

    IF _thief_commit IS DISTINCT FROM 'ERROR' THEN RAISE EXCEPTION 'the thief spent the row of a session that signed in during his change (%)', _thief_commit; END IF;
    IF _thief_error NOT ILIKE '%not the one the app allowed%' THEN RAISE EXCEPTION 'the thief was refused for another reason: %', _thief_error; END IF;
    IF _owner_commit IS DISTINCT FROM 'COMMIT' THEN RAISE EXCEPTION 'the owner''s change from the new session was refused (%)', _owner_commit; END IF;
    SELECT encrypted_password INTO hash FROM auth.users WHERE id = 'a0000000-0000-4000-8000-000000000026';
    IF hash IS DISTINCT FROM '$2a$10$ownernewownernewownerO' THEN RAISE EXCEPTION 'the stored password is %', hash; END IF;
    IF EXISTS (SELECT 1 FROM public.auth_password_writes WHERE session_id = 'b0000000-0000-4000-8000-0000000026c0') THEN
        RAISE EXCEPTION 'the owner''s change did not spend the new session''s row';
    END IF;
    IF EXISTS (SELECT 1 FROM auth.sessions WHERE id = 'b0000000-0000-4000-8000-0000000026b0') THEN
        RAISE EXCEPTION 'the thief is still signed in';
    END IF;
END;
$newsession$;

DO $sessions$
DECLARE
    reset_user constant uuid := 'a0000000-0000-4000-8000-000000000022';
    later_user constant uuid := 'a0000000-0000-4000-8000-000000000023';
    twice_user constant uuid := 'a0000000-0000-4000-8000-000000000025';
    staff_row uuid;
    refused boolean;
    hash text;
    meta jsonb;
    n integer;
BEGIN
    -- The staff console's reset has no session: its row is spent only by the
    -- admin call that names it in app_metadata, with every session gone.
    staff_row := pg_temp.allow(reset_user, NULL);
    SET LOCAL ROLE supabase_auth_admin;
    -- A thief's change (he cannot send app_metadata), even with every session gone.
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$thiefstaffthiefstaffO' WHERE id = reset_user;
        DELETE FROM auth.sessions WHERE user_id = reset_user;
        IF (SELECT encrypted_password FROM auth.users WHERE id = reset_user) <> '$2a$10$thiefstaffthiefstaffO' THEN
            RAISE EXCEPTION 'the change was refused before COMMIT';
        END IF;
        SET CONSTRAINTS ALL IMMEDIATE;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    SET CONSTRAINTS ALL DEFERRED;
    IF NOT refused THEN RAISE EXCEPTION 'a thief took the staff reset''s row'; END IF;
    -- The admin call naming the row, with a session left: refused.
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$staffleftstaffleftstO' WHERE id = reset_user;
        UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || jsonb_build_object('fermi_password_write', staff_row) WHERE id = reset_user;
        SET CONSTRAINTS ALL IMMEDIATE;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    SET CONSTRAINTS ALL DEFERRED;
    IF NOT refused THEN RAISE EXCEPTION 'a staff reset that left a session was stored'; END IF;
    -- The admin call naming another row: refused.
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$staffwrongstaffwrongO' WHERE id = reset_user;
        DELETE FROM auth.sessions WHERE user_id = reset_user;
        UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"fermi_password_write": "c0000000-0000-4000-8000-0000000000ff"}' WHERE id = reset_user;
        SET CONSTRAINTS ALL IMMEDIATE;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    SET CONSTRAINTS ALL DEFERRED;
    IF NOT refused THEN RAISE EXCEPTION 'an admin call naming another row was stored'; END IF;
    -- The admin call as the staff console makes it: stored, the row spent, the other app_metadata kept.
    UPDATE auth.users SET encrypted_password = '$2a$10$staffnewstaffnewstaffO' WHERE id = reset_user;
    DELETE FROM auth.sessions WHERE user_id = reset_user;
    UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || jsonb_build_object('fermi_password_write', staff_row) WHERE id = reset_user;
    SET CONSTRAINTS ALL IMMEDIATE;
    SET CONSTRAINTS ALL DEFERRED;
    RESET ROLE;
    SELECT encrypted_password, raw_app_meta_data INTO hash, meta FROM auth.users WHERE id = reset_user;
    IF hash IS DISTINCT FROM '$2a$10$staffnewstaffnewstaffO' THEN RAISE EXCEPTION 'the staff reset was not stored'; END IF;
    IF meta ->> 'signup_wait' IS DISTINCT FROM 't1' THEN RAISE EXCEPTION 'the other app_metadata went'; END IF;
    SELECT count(*) INTO n FROM public.auth_password_writes WHERE user_id = reset_user;
    IF n <> 0 THEN RAISE EXCEPTION 'the staff reset did not spend its row'; END IF;
    -- The key left behind names a spent row: a new row with no session is not spent by it.
    PERFORM pg_temp.allow(reset_user, NULL);
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$leftoverleftoverleftO' WHERE id = reset_user;
        SET CONSTRAINTS ALL IMMEDIATE;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    SET CONSTRAINTS ALL DEFERRED;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a leftover app_metadata key allowed a change'; END IF;
    DELETE FROM public.auth_password_writes WHERE user_id = reset_user;

    -- Were the other sessions signed out after the auth server's transaction,
    -- the owner's session would still be there at COMMIT: never refused.
    PERFORM pg_temp.allow(later_user, 'b0000000-0000-4000-8000-0000000023a0');
    SET LOCAL ROLE supabase_auth_admin;
    UPDATE auth.users SET encrypted_password = '$2a$10$latenewlatenewlatenewO' WHERE id = later_user;
    SET CONSTRAINTS ALL IMMEDIATE;
    SET CONSTRAINTS ALL DEFERRED;
    RESET ROLE;

    -- The session that was allowed ended before the change committed (signed out meanwhile): refused.
    PERFORM pg_temp.allow(later_user, 'b0000000-0000-4000-8000-0000000023a0');
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        UPDATE auth.users SET encrypted_password = '$2a$10$goneigonegonegonegonO' WHERE id = later_user;
        DELETE FROM auth.sessions WHERE id = 'b0000000-0000-4000-8000-0000000023a0';
        SET CONSTRAINTS ALL IMMEDIATE;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    SET CONSTRAINTS ALL DEFERRED;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a change for a session that ended was stored'; END IF;
    SELECT encrypted_password INTO hash FROM auth.users WHERE id = later_user;
    IF hash IS DISTINCT FROM '$2a$10$latenewlatenewlatenewO' THEN RAISE EXCEPTION 'the refused change was stored'; END IF;

    -- A row left by the owner's other session (older) is not the one spent:
    -- the change from this session spends its own and goes through.
    INSERT INTO public.auth_password_writes (user_id, session_id, created_at, expires_at) VALUES (twice_user, 'b0000000-0000-4000-8000-0000000025b0', now() - interval '20 seconds', now() + interval '40 seconds');
    PERFORM pg_temp.allow(twice_user, 'b0000000-0000-4000-8000-0000000025a0');
    SET LOCAL ROLE supabase_auth_admin;
    UPDATE auth.users SET encrypted_password = '$2a$10$twicenewtwicenewtwicO' WHERE id = twice_user;
    DELETE FROM auth.sessions WHERE id <> 'b0000000-0000-4000-8000-0000000025a0' AND user_id = twice_user;
    SET CONSTRAINTS ALL IMMEDIATE;
    SET CONSTRAINTS ALL DEFERRED;
    RESET ROLE;
    SELECT encrypted_password INTO hash FROM auth.users WHERE id = twice_user;
    IF hash IS DISTINCT FROM '$2a$10$twicenewtwicenewtwicO' THEN RAISE EXCEPTION 'the owner''s change was not stored'; END IF;
    IF EXISTS (SELECT 1 FROM public.auth_password_writes WHERE session_id = 'b0000000-0000-4000-8000-0000000025a0') THEN
        RAISE EXCEPTION 'the change did not spend its own row';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.auth_password_writes WHERE session_id = 'b0000000-0000-4000-8000-0000000025b0') THEN
        RAISE EXCEPTION 'the change spent the other session''s row';
    END IF;
END;
$sessions$;

-- Who may take a team invite (security audit, 24 Dec 2026, S-1): only a login
-- whose password nobody but the mailbox's owner can know.
INSERT INTO auth.users (id, email, encrypted_password, confirmation_sent_at, email_confirmed_at, invited_at, confirmation_token, raw_app_meta_data) VALUES
  ('a0000000-0000-4000-8000-0000000000d1', 'made@example.com', 'hash', NULL, now(), NULL, NULL, '{}'),
  ('a0000000-0000-4000-8000-0000000000d2', 'google@example.com', '', NULL, now(), NULL, NULL, '{}'),
  ('a0000000-0000-4000-8000-0000000000d3', 'alone@example.com', 'hash', now(), now(), NULL, NULL, '{}'),
  ('a0000000-0000-4000-8000-0000000000d4', 'Owner@example.com', 'hash', NULL, now(), NULL, NULL, '{"mailbox_proven": "owner@example.com"}'),
  ('a0000000-0000-4000-8000-0000000000d5', 'moved@example.com', 'hash', NULL, now(), NULL, NULL, '{"mailbox_proven": "old@example.com"}'),
  ('a0000000-0000-4000-8000-0000000000d6', 'opened@example.com', 'hash', now(), now(), now(), NULL, '{}'),
  ('a0000000-0000-4000-8000-0000000000d7', 'waiting@example.com', '', NULL, NULL, now(), 'fresh-token', '{}'),
  ('a0000000-0000-4000-8000-0000000000d8', 'waiting-made@example.com', 'hash', NULL, NULL, now(), 'made-token', '{}'),
  ('a0000000-0000-4000-8000-0000000000da', 'fixed@example.com', 'hash', now(), now(), NULL, NULL, '{"signup_email_moved": true}'),
  ('a0000000-0000-4000-8000-0000000000d9', 'unopened@example.com', 'hash', now(), NULL, NULL, NULL, '{}');
DO $mailbox$
DECLARE
    got text := '';
    login uuid;
BEGIN
    -- The server calls these as the service role, which may not read auth.users.
    SET LOCAL ROLE service_role;
    FOR login IN SELECT ('a0000000-0000-4000-8000-0000000000d' || n)::uuid FROM regexp_split_to_table('123456789a', '') WITH ORDINALITY AS t(n, i) ORDER BY i LOOP
        IF public.auth_mailbox_proven(login) THEN got := got || right(login::text, 1); END IF;
    END LOOP;
    IF got IS DISTINCT FROM '2347' THEN RAISE EXCEPTION 'mailbox proven for %, expected 2347', got; END IF;
    IF public.auth_mailbox_proven('a0000000-0000-4000-8000-0000000000ff') THEN RAISE EXCEPTION 'an unknown login is proven'; END IF;
    IF NOT public.auth_invite_link_is_fresh('fresh-token') THEN RAISE EXCEPTION 'a new invite is not fresh'; END IF;
    IF public.auth_invite_link_is_fresh('made-token') OR public.auth_invite_link_is_fresh('') OR public.auth_invite_link_is_fresh('nope') THEN
        RAISE EXCEPTION 'a link to a login with a password, or no link, is fresh';
    END IF;
    RESET ROLE;
    IF has_function_privilege('authenticated', 'public.auth_mailbox_proven(uuid)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.auth_invite_link_is_fresh(text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'the browser can ask about logins';
    END IF;
END;
$mailbox$;
