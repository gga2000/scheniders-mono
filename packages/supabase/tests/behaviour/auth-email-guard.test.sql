-- 20261129190420: a stolen session cannot move the account to another email.
-- Each statement below is what the auth server writes, as its own role.

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at) VALUES
  ('a0000000-0000-4000-8000-000000000031', 'owner@shop.iq', '$2a$10$ownerownerownerownerowO', now()),   -- email and password
  ('a0000000-0000-4000-8000-000000000032', 'u7701234567@staff.fermi.iq', '$2a$10$staffstaffstaffstaffstO', now()),  -- Flow A: a made-up work email
  ('a0000000-0000-4000-8000-000000000034', 'gone@shop.iq', NULL, now()),         -- to be deleted
  ('a0000000-0000-4000-8000-000000000035', NULL, NULL, NULL);                    -- an account with no email
INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, created_at) VALUES
  ('a0000000-0000-4000-8000-000000000031', 'a0000000-0000-4000-8000-000000000031', '{"sub": "a0000000-0000-4000-8000-000000000031", "email": "owner@shop.iq"}', 'email', now()),
  ('a0000000-0000-4000-8000-000000000032', 'a0000000-0000-4000-8000-000000000032', '{"sub": "a0000000-0000-4000-8000-000000000032", "email": "u7701234567@staff.fermi.iq"}', 'email', now());

DO $shape$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'auth_users_guard_email_write' AND tgrelid = 'auth.users'::regclass) THEN
        RAISE EXCEPTION 'the email guard trigger is missing';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'auth_identities_guard_link' AND tgrelid = 'auth.identities'::regclass) THEN
        RAISE EXCEPTION 'the identity guard trigger is missing';
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.auth_email_writes'::regclass)
       OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.auth_identity_links'::regclass) THEN
        RAISE EXCEPTION 'RLS is off on a permission table';
    END IF;
    IF has_table_privilege('anon', 'public.auth_email_writes', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_email_writes', 'INSERT')
       OR has_table_privilege('anon', 'public.auth_identity_links', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_identity_links', 'INSERT')
       OR has_table_privilege('authenticated', 'public.auth_identity_links', 'SELECT') THEN
        RAISE EXCEPTION 'a browser role can reach a permission table';
    END IF;
    IF NOT has_table_privilege('service_role', 'public.auth_identity_links', 'INSERT') THEN RAISE EXCEPTION 'service_role cannot allow a link'; END IF;
    IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.auth_users_guard_email_write()'::regprocedure)
       OR NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.auth_identities_guard_link()'::regprocedure) THEN
        RAISE EXCEPTION 'the guards must be security definer';
    END IF;
    IF has_function_privilege('supabase_auth_admin', 'public.auth_identities_guard_link()', 'EXECUTE') THEN
        RAISE EXCEPTION 'the auth server role should not need to execute the guard';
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
        VALUES ('google-thief', owner, '{"sub": "google-thief", "email": "Thief@Gmail.com"}', 'google');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a thief linked their own Google'; END IF;
    SELECT count(*) INTO n FROM auth.identities WHERE user_id = owner;
    IF n <> 1 THEN RAISE EXCEPTION 'the refused link was stored'; END IF;

    -- Supabase's automatic linking: a Google sign-in with the account's own verified email (any case).
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('google-owner', owner, '{"sub": "google-owner", "email": "Owner@Shop.IQ"}', 'google');
    -- A phone, with no email.
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('9647701234567', owner, '{"sub": "9647701234567", "phone": "9647701234567"}', 'phone');
    RESET ROLE;

    -- /api/auth/link-google after the owner proved it is them: one Google account with another email.
    INSERT INTO public.auth_identity_links (user_id) VALUES (staff);
    SET LOCAL ROLE supabase_auth_admin;
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('google-staff', staff, '{"sub": "google-staff", "email": "ali.personal@gmail.com"}', 'google');
    RESET ROLE;
    SELECT count(*) INTO n FROM public.auth_identity_links WHERE user_id = staff;
    IF n <> 0 THEN RAISE EXCEPTION 'the link did not spend its permission'; END IF;
    -- The same permission does not link a second one.
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('google-second', staff, '{"sub": "google-second", "email": "second@gmail.com"}', 'google');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'a spent permission linked a second account'; END IF;

    -- A permission that ran out, or another account's, links nothing.
    INSERT INTO public.auth_identity_links (user_id, created_at, expires_at) VALUES (owner, now() - interval '11 minutes', now() - interval '1 minute');
    INSERT INTO public.auth_identity_links (user_id) VALUES (staff);
    SET LOCAL ROLE supabase_auth_admin;
    BEGIN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
        VALUES ('google-late', owner, '{"sub": "google-late", "email": "late@gmail.com"}', 'google');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'an expired or foreign permission linked an account'; END IF;
    DELETE FROM public.auth_identity_links;
    BEGIN
        INSERT INTO public.auth_identity_links (user_id, expires_at) VALUES (owner, now() + interval '1 hour');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a link permission longer than 10 minutes was taken'; END IF;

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

    -- New accounts are untouched: sign-up by Google, and by email.
    SET LOCAL ROLE supabase_auth_admin;
    INSERT INTO auth.users (id, email, email_confirmed_at) VALUES ('a0000000-0000-4000-8000-000000000033', 'new.owner@gmail.com', now());
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider)
    VALUES ('google-new', 'a0000000-0000-4000-8000-000000000033', '{"sub": "google-new", "email": "new.owner@gmail.com"}', 'google');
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
    -- The auth server's soft delete rewrites the email as it sets deleted_at.
    UPDATE auth.users SET email = 'obfuscated-0b9d@deleted', deleted_at = now() WHERE id = gone;

    -- An account without an email does not get one without the app.
    BEGIN
        UPDATE auth.users SET email = 'thief@gmail.com' WHERE id = bare;
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'an account without an email was given the thief''s'; END IF;

    -- With the app's permission the change goes through once.
    INSERT INTO public.auth_email_writes (user_id) VALUES (owner);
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
        INSERT INTO public.auth_email_writes (user_id, expires_at) VALUES (owner, now() + interval '10 minutes');
        refused := false;
    EXCEPTION WHEN check_violation THEN refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'an email permission longer than 60 seconds was taken'; END IF;
END;
$emails$;
