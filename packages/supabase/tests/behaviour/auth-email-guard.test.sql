-- 20261129224828: a stolen session cannot move the account to another email
-- or give it another phone. Each statement below is what the auth server
-- writes, as its own role.

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at) VALUES
  ('a0000000-0000-4000-8000-000000000031', 'owner@shop.iq', '$2a$10$ownerownerownerownerowO', now()),   -- email and password
  ('a0000000-0000-4000-8000-000000000032', 'u7701234567@staff.fermi.iq', '$2a$10$staffstaffstaffstaffstO', now()),  -- Flow A: a made-up work email
  ('a0000000-0000-4000-8000-000000000034', 'gone@shop.iq', NULL, now()),         -- to be deleted
  ('a0000000-0000-4000-8000-000000000035', NULL, NULL, NULL),                    -- an account with no email
  ('a0000000-0000-4000-8000-000000000037', 'quiet@shop.iq', NULL, now());        -- for the phone checks
INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, created_at) VALUES
  ('a0000000-0000-4000-8000-000000000031', 'a0000000-0000-4000-8000-000000000031', '{"sub": "a0000000-0000-4000-8000-000000000031", "email": "owner@shop.iq"}', 'email', now()),
  ('a0000000-0000-4000-8000-000000000032', 'a0000000-0000-4000-8000-000000000032', '{"sub": "a0000000-0000-4000-8000-000000000032", "email": "u7701234567@staff.fermi.iq"}', 'email', now());

DO $shape$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'auth_users_guard_contact_write' AND tgrelid = 'auth.users'::regclass) THEN
        RAISE EXCEPTION 'the email and phone guard trigger is missing';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'auth_identities_guard_link' AND tgrelid = 'auth.identities'::regclass) THEN
        RAISE EXCEPTION 'the identity guard trigger is missing';
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.auth_contact_writes'::regclass)
       OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.auth_identity_links'::regclass) THEN
        RAISE EXCEPTION 'RLS is off on a permission table';
    END IF;
    IF has_table_privilege('anon', 'public.auth_contact_writes', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_contact_writes', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_contact_writes', 'SELECT')
       OR has_table_privilege('anon', 'public.auth_identity_links', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_identity_links', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_identity_links', 'SELECT') THEN
        RAISE EXCEPTION 'a browser role can reach a permission table';
    END IF;
    IF NOT has_table_privilege('service_role', 'public.auth_identity_links', 'INSERT') THEN RAISE EXCEPTION 'service_role cannot allow a link'; END IF;
    IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.auth_users_guard_contact_write()'::regprocedure)
       OR NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.auth_identities_guard_link()'::regprocedure)
       OR NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.auth_spend_contact_write(uuid, text)'::regprocedure) THEN
        RAISE EXCEPTION 'the guards must be security definer';
    END IF;
    IF has_function_privilege('supabase_auth_admin', 'public.auth_identities_guard_link()', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.auth_spend_contact_write(uuid, text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'nobody else should execute the guards';
    END IF;
END;
$shape$;

DO $links$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000031';
    staff constant uuid := 'a0000000-0000-4000-8000-000000000032';
    refused boolean;
    code text;
    n integer;
BEGIN
    SET LOCAL ROLE supabase_auth_admin;
    -- The thief's GET /auth/v1/user/identities/authorize, then Google's callback: refused.
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('google-thief', owner, '{"sub": "google-thief", "email": "Thief@Gmail.com", "email_verified": true}', 'google');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a thief linked their own Google'; END IF;
    SELECT count(*) INTO n FROM auth.identities WHERE user_id = owner;
    IF n <> 1 THEN RAISE EXCEPTION 'the refused link was stored'; END IF;

    -- The account's own email, but not verified by the provider (or not said): refused.
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('google-unverified', owner, '{"sub": "google-unverified", "email": "owner@shop.iq", "email_verified": false}', 'google');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'an unverified Google with the account''s email was linked'; END IF;
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('google-unsaid', owner, '{"sub": "google-unsaid", "email": "owner@shop.iq"}', 'google');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a Google that did not say its email was verified was linked'; END IF;
    -- A provider identity with no email at all: refused without the app.
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('google-noemail', owner, '{"sub": "google-noemail"}', 'google');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a provider identity with no email was linked'; END IF;

    -- Supabase's automatic linking: a Google sign-in with the account's own verified email (any case).
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('google-owner', owner, '{"sub": "google-owner", "email": "Owner@Shop.IQ", "email_verified": true}', 'google');
    -- A phone, with no email.
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('9647701234567', owner, '{"sub": "9647701234567", "phone": "9647701234567"}', 'phone');
    RESET ROLE;

    -- /api/auth/link-google after the owner proved it is them: one Google account with another email.
    INSERT INTO public.auth_identity_links (user_id) VALUES (staff);
    SET LOCAL ROLE supabase_auth_admin;
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('google-staff', staff, '{"sub": "google-staff", "email": "ali.personal@gmail.com", "email_verified": true}', 'google');
    RESET ROLE;
    SELECT count(*) INTO n FROM public.auth_identity_links WHERE user_id = staff;
    IF n <> 0 THEN RAISE EXCEPTION 'the link did not spend its permission'; END IF;
    -- The same permission does not link a second one.
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('google-second', staff, '{"sub": "google-second", "email": "second@gmail.com", "email_verified": true}', 'google');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a spent permission linked a second account'; END IF;
    -- With the app's permission, a provider identity with no email links too.
    INSERT INTO public.auth_identity_links (user_id) VALUES (staff);
    SET LOCAL ROLE supabase_auth_admin;
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('google-staff-noemail', staff, '{"sub": "google-staff-noemail"}', 'google');
    RESET ROLE;

    -- A permission that ran out, or another account's, links nothing.
    INSERT INTO public.auth_identity_links (user_id, created_at, expires_at) VALUES (owner, now() - interval '6 minutes', now() - interval '1 minute');
    INSERT INTO public.auth_identity_links (user_id) VALUES (staff);
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('google-late', owner, '{"sub": "google-late", "email": "late@gmail.com", "email_verified": true}', 'google');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'an expired or foreign permission linked an account'; END IF;
    DELETE FROM public.auth_identity_links;
    BEGIN
        INSERT INTO public.auth_identity_links (user_id, expires_at) VALUES (owner, now() + interval '6 minutes');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a link permission longer than 5 minutes was taken'; END IF;

    -- An email identity with another email (the email change confirmation adds one) needs more than a link.
    INSERT INTO public.auth_identity_links (user_id) VALUES (owner);
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('owner-new-email', owner, '{"sub": "owner-new-email", "email": "new@shop.iq"}', 'email');
        code := NULL;
    EXCEPTION WHEN OTHERS THEN code := SQLSTATE;
    END;
    RESET ROLE;
    IF code IS DISTINCT FROM '42501' THEN RAISE EXCEPTION 'an email identity with another email: %', coalesce(code, 'stored'); END IF;
    DELETE FROM public.auth_identity_links;

    -- New accounts: sign-up by Google (a verified email, as Google sends) and by email.
    SET LOCAL ROLE supabase_auth_admin;
    INSERT INTO auth.users (id, email, email_confirmed_at) VALUES ('a0000000-0000-4000-8000-000000000033', 'new.owner@gmail.com', now());
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('google-new', 'a0000000-0000-4000-8000-000000000033', '{"sub": "google-new", "email": "new.owner@gmail.com", "email_verified": true}', 'google');
    INSERT INTO auth.users (id, email) VALUES ('a0000000-0000-4000-8000-000000000036', 'signup@shop.iq');
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('a0000000-0000-4000-8000-000000000036', 'a0000000-0000-4000-8000-000000000036', '{"sub": "a0000000-0000-4000-8000-000000000036", "email": "signup@shop.iq"}', 'email');
    RESET ROLE;
END;
$links$;

DO $emails$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000031';
    gone constant uuid := 'a0000000-0000-4000-8000-000000000034';
    bare constant uuid := 'a0000000-0000-4000-8000-000000000035';
    refused boolean;
    code text;
    email text;
    n integer;
BEGIN
    SET LOCAL ROLE supabase_auth_admin;
    -- The thief removes the owner's email identity: the auth server moves the
    -- account to the remaining identity's email. Refused, with the removal.
    BEGIN
        DELETE FROM auth.identities WHERE user_id = owner AND provider = 'email';
        UPDATE auth.users SET email = 'thief@gmail.com' WHERE id = owner;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'the account was moved to another email'; END IF;
    SELECT u.email INTO email FROM auth.users u WHERE u.id = owner;
    IF email <> 'owner@shop.iq' THEN RAISE EXCEPTION 'the email is now %', email; END IF;
    SELECT count(*) INTO n FROM auth.identities WHERE user_id = owner AND provider = 'email';
    IF n <> 1 THEN RAISE EXCEPTION 'the email identity went with the refused change'; END IF;

    -- The email change confirmation ("secure email change"): refused too.
    BEGIN
        UPDATE auth.users SET email = 'other@shop.iq' WHERE id = owner;
        code := NULL;
    EXCEPTION WHEN OTHERS THEN code := SQLSTATE;
    END;
    IF code IS DISTINCT FROM '42501' THEN RAISE EXCEPTION 'an email change: %', coalesce(code, 'stored'); END IF;

    -- Removing another identity (the owner removing the thief's) changes no email.
    DELETE FROM auth.identities WHERE user_id = owner AND provider = 'phone';
    -- The same address in other letters, and other columns, pass.
    UPDATE auth.users SET email = 'OWNER@shop.iq' WHERE id = owner;
    UPDATE auth.users SET email = 'owner@shop.iq', email_confirmed_at = now() WHERE id = owner;
    UPDATE auth.users SET email_confirmed_at = now() WHERE id = owner;
    -- The auth server's soft delete rewrites the email and the phone as it sets deleted_at.
    UPDATE auth.users SET email = 'obfuscated-0b9d@deleted', phone = 'obfuscated-77a1', deleted_at = now() WHERE id = gone;

    -- An account without an email does not get one without the app.
    BEGIN
        UPDATE auth.users SET email = 'thief@gmail.com' WHERE id = bare;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'an account without an email was given the thief''s'; END IF;

    -- With the app's permission the change goes through once; a phone permission is not an email one.
    INSERT INTO public.auth_contact_writes (user_id, kind) VALUES (owner, 'phone');
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        UPDATE auth.users SET email = 'moved@shop.iq' WHERE id = owner;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a phone permission changed the email'; END IF;
    DELETE FROM public.auth_contact_writes;
    INSERT INTO public.auth_contact_writes (user_id, kind) VALUES (owner, 'email');
    SET LOCAL ROLE supabase_auth_admin;
    UPDATE auth.users SET email = 'moved@shop.iq' WHERE id = owner;
    BEGIN
        UPDATE auth.users SET email = 'again@shop.iq' WHERE id = owner;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a spent email permission allowed a second change'; END IF;
    SELECT u.email INTO email FROM auth.users u WHERE u.id = owner;
    IF email <> 'moved@shop.iq' THEN RAISE EXCEPTION 'the allowed change was not stored'; END IF;
    BEGIN
        INSERT INTO public.auth_contact_writes (user_id, kind, expires_at) VALUES (owner, 'email', now() + interval '10 minutes');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a contact permission longer than 60 seconds was taken'; END IF;
    BEGIN
        INSERT INTO public.auth_contact_writes (user_id, kind) VALUES (owner, 'password');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a contact permission of another kind was taken'; END IF;
END;
$emails$;

DO $phones$
DECLARE
    quiet constant uuid := 'a0000000-0000-4000-8000-000000000037';
    refused boolean;
    phone text;
    n integer;
BEGIN
    SET LOCAL ROLE supabase_auth_admin;
    -- The thief's PUT /auth/v1/user { phone } and its code: the auth server
    -- adds the phone identity and sets users.phone in one transaction. Refused, both.
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('9647809999999', quiet, '{"sub": "9647809999999", "phone": "9647809999999"}', 'phone');
        UPDATE auth.users SET phone = '9647809999999', phone_confirmed_at = now() WHERE id = quiet;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'an account was given the thief''s phone'; END IF;
    SELECT count(*) INTO n FROM auth.identities WHERE user_id = quiet;
    IF n <> 0 THEN RAISE EXCEPTION 'the phone identity stayed with the refused change'; END IF;
    RESET ROLE;

    -- With the app's phone permission, once; then another number is refused, and clearing passes.
    INSERT INTO public.auth_contact_writes (user_id, kind) VALUES (quiet, 'phone');
    SET LOCAL ROLE supabase_auth_admin;
    UPDATE auth.users SET phone = '9647701111111' WHERE id = quiet;
    UPDATE auth.users SET phone = '9647701111111', phone_confirmed_at = now() WHERE id = quiet;
    BEGIN
        UPDATE auth.users SET phone = '9647702222222' WHERE id = quiet;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a spent phone permission allowed a second number'; END IF;
    UPDATE auth.users SET phone = NULL WHERE id = quiet;
    RESET ROLE;
    SELECT u.phone INTO phone FROM auth.users u WHERE u.id = quiet;
    IF phone IS NOT NULL THEN RAISE EXCEPTION 'the phone was not cleared'; END IF;
END;
$phones$;

-- 20261129215420: a store login promoted to staff keeps only its email way in, and no session.
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at) VALUES
  ('a0000000-0000-4000-8000-000000000041', 'promoted@shop.iq', '$2a$10$promotedpromotedpromoO', now()),
  ('a0000000-0000-4000-8000-000000000042', 'bystander@shop.iq', NULL, now());
INSERT INTO auth.identities (provider_id, user_id, identity_data, provider) VALUES
  ('a0000000-0000-4000-8000-000000000041', 'a0000000-0000-4000-8000-000000000041', '{"sub": "a0000000-0000-4000-8000-000000000041", "email": "promoted@shop.iq"}', 'email'),
  ('google-promoted', 'a0000000-0000-4000-8000-000000000041', '{"sub": "google-promoted", "email": "promoted@shop.iq", "email_verified": true}', 'google'),
  ('a0000000-0000-4000-8000-000000000042', 'a0000000-0000-4000-8000-000000000042', '{"sub": "a0000000-0000-4000-8000-000000000042", "email": "bystander@shop.iq"}', 'email'),
  ('google-bystander', 'a0000000-0000-4000-8000-000000000042', '{"sub": "google-bystander", "email": "bystander@shop.iq", "email_verified": true}', 'google');
INSERT INTO public.user_passkeys (user_id, credential_id) VALUES
  ('a0000000-0000-4000-8000-000000000041', 'cred-1'),
  ('a0000000-0000-4000-8000-000000000041', 'cred-2'),
  ('a0000000-0000-4000-8000-000000000042', 'cred-3');
-- A sign-in with the old passkey or Google in the moment after the reset's sign-out, and the bystander's own.
INSERT INTO auth.sessions (id, user_id) VALUES
  ('b0000000-0000-4000-8000-0000000041a0', 'a0000000-0000-4000-8000-000000000041'),
  ('b0000000-0000-4000-8000-0000000041b0', 'a0000000-0000-4000-8000-000000000041'),
  ('b0000000-0000-4000-8000-0000000042a0', 'a0000000-0000-4000-8000-000000000042');
INSERT INTO auth.refresh_tokens (token, user_id, session_id) VALUES
  ('rt-promoted', 'a0000000-0000-4000-8000-000000000041', 'b0000000-0000-4000-8000-0000000041a0'),
  ('rt-bystander', 'a0000000-0000-4000-8000-000000000042', 'b0000000-0000-4000-8000-0000000042a0');
INSERT INTO auth.one_time_tokens (user_id, token_hash) VALUES
  ('a0000000-0000-4000-8000-000000000041', 'link-promoted'),
  ('a0000000-0000-4000-8000-000000000042', 'link-bystander');
INSERT INTO public.admin_push_subscriptions (admin_user_id, endpoint) VALUES
  ('a0000000-0000-4000-8000-000000000041', 'https://push.example/promoted'),
  ('a0000000-0000-4000-8000-000000000042', 'https://push.example/bystander');

DO $promotion$
DECLARE
    promoted constant uuid := 'a0000000-0000-4000-8000-000000000041';
    removed jsonb;
    n integer;
BEGIN
    IF has_function_privilege('authenticated', 'public.admin_clear_other_sign_ins(uuid)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.admin_clear_other_sign_ins(uuid)', 'EXECUTE')
       OR NOT has_function_privilege('service_role', 'public.admin_clear_other_sign_ins(uuid)', 'EXECUTE') THEN
        RAISE EXCEPTION 'only the service role may clear sign-ins';
    END IF;
    SET LOCAL ROLE service_role;
    removed := public.admin_clear_other_sign_ins(promoted);
    RESET ROLE;
    IF removed IS DISTINCT FROM '{"passkeys": 2, "identities": 1, "sessions": 2}'::jsonb THEN RAISE EXCEPTION 'removed %', removed; END IF;
    SELECT count(*) INTO n FROM auth.sessions WHERE user_id = promoted;
    IF n <> 0 THEN RAISE EXCEPTION 'a session opened after the reset stayed signed in'; END IF;
    SELECT count(*) INTO n FROM auth.refresh_tokens WHERE token = 'rt-promoted';
    IF n <> 0 THEN RAISE EXCEPTION 'a refresh token outlived its session'; END IF;
    SELECT count(*) INTO n FROM auth.identities WHERE user_id = promoted AND provider = 'email';
    IF n <> 1 THEN RAISE EXCEPTION 'the email identity went'; END IF;
    SELECT count(*) INTO n FROM auth.identities WHERE user_id = promoted;
    IF n <> 1 THEN RAISE EXCEPTION 'another identity stayed'; END IF;
    SELECT count(*) INTO n FROM public.user_passkeys WHERE user_id = promoted;
    IF n <> 0 THEN RAISE EXCEPTION 'a passkey stayed'; END IF;
    -- A mailed link and a device with staff alerts go too, only theirs (20261224145058).
    IF (SELECT array_agg(token_hash) FROM auth.one_time_tokens) IS DISTINCT FROM ARRAY['link-bystander'] THEN
        RAISE EXCEPTION 'mailed links left: %', (SELECT array_agg(token_hash) FROM auth.one_time_tokens);
    END IF;
    IF (SELECT array_agg(endpoint) FROM public.admin_push_subscriptions) IS DISTINCT FROM ARRAY['https://push.example/bystander'] THEN
        RAISE EXCEPTION 'staff alert devices left: %', (SELECT array_agg(endpoint) FROM public.admin_push_subscriptions);
    END IF;
    -- Nobody else's.
    SELECT count(*) INTO n FROM auth.identities WHERE user_id = 'a0000000-0000-4000-8000-000000000042';
    IF n <> 2 THEN RAISE EXCEPTION 'another account lost an identity'; END IF;
    SELECT count(*) INTO n FROM public.user_passkeys WHERE user_id = 'a0000000-0000-4000-8000-000000000042';
    IF n <> 1 THEN RAISE EXCEPTION 'another account lost a passkey'; END IF;
    SELECT count(*) INTO n FROM auth.sessions s JOIN auth.refresh_tokens r ON r.session_id = s.id WHERE s.user_id = 'a0000000-0000-4000-8000-000000000042';
    IF n <> 1 THEN RAISE EXCEPTION 'another account was signed out'; END IF;
END;
$promotion$;
