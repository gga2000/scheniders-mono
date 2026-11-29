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
--   rows the deployed code writes.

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
