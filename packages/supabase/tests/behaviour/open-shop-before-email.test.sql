-- 20261225134500: a new shop opens before its owner confirms the email. The
-- app calls every function here as the service role, which may not read
-- auth.users itself.

INSERT INTO auth.users (id, email, encrypted_password, confirmation_token, confirmation_sent_at, email_confirmed_at, invited_at, deleted_at, raw_app_meta_data) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'New@Shop.iq',      'hash', 'link-one',   now(), NULL,  NULL,  NULL,  '{"provider": "email", "signup_wait": "t1"}'),   -- just signed up
  ('a0000000-0000-4000-8000-000000000002', 'nomail@shop.iq',   'hash', '',           NULL,  NULL,  NULL,  NULL,  '{"signup_wait": "t2"}'),                        -- the mail could not go out
  ('a0000000-0000-4000-8000-000000000003', 'other@shop.iq',    'hash', 'link-old',   now(), NULL,  NULL,  NULL,  '{"provider": "email"}'),                        -- not made by our sign-up
  ('a0000000-0000-4000-8000-000000000004', 'hire@shop.iq',     'hash', 'link-hire',  now(), NULL,  now(), NULL,  '{"signup_wait": "t4"}'),                        -- an invited login
  ('a0000000-0000-4000-8000-000000000005', 'gone@shop.iq',     'hash', 'link-gone',  now(), NULL,  NULL,  now(), '{"signup_wait": "t5"}'),                        -- deleted
  ('a0000000-0000-4000-8000-000000000006', 'typo@gmial.com',   'hash', 'link-typo',  now(), NULL,  NULL,  NULL,  '{"signup_wait": "t6"}'),                        -- mistyped, fixed below
  ('a0000000-0000-4000-8000-000000000007', 'taken@gmail.com',  'hash', 'link-seven', now(), NULL,  NULL,  NULL,  '{"provider": "email", "signup_wait": "t7"}'),   -- someone else's address
  ('a0000000-0000-4000-8000-000000000008', 'proven@shop.iq',   'hash', '',           now(), now(), NULL,  NULL,  '{"provider": "email", "signup_wait": "t8"}');   -- confirmed long ago, its ticket never cleared
INSERT INTO auth.one_time_tokens (user_id, token_type, token_hash, relates_to)
SELECT id, 'confirmation_token', confirmation_token, lower(email) FROM auth.users WHERE confirmation_token <> '';
INSERT INTO auth.one_time_tokens (user_id, token_type, token_hash, relates_to) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'recovery_token', 'reset-one', 'new@shop.iq');

-- What the auth server does when it mails a confirm link.
CREATE FUNCTION pg_temp.mailed(p_user_id uuid, p_token text) RETURNS void LANGUAGE sql AS $mailed$
    UPDATE auth.users SET confirmation_token = p_token, confirmation_sent_at = now() WHERE id = p_user_id;
    INSERT INTO auth.one_time_tokens (user_id, token_type, token_hash, relates_to)
    SELECT id, 'confirmation_token', p_token, lower(email) FROM auth.users WHERE id = p_user_id
    ON CONFLICT (user_id, token_type) DO UPDATE SET token_hash = excluded.token_hash, relates_to = excluded.relates_to;
$mailed$;

DO $rights$
DECLARE
    fn text;
BEGIN
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.unproven_email_links'::regclass) THEN RAISE EXCEPTION 'RLS is off on the mailed links'; END IF;
    IF has_table_privilege('anon', 'public.unproven_email_links', 'SELECT')
       OR has_table_privilege('authenticated', 'public.unproven_email_links', 'SELECT')
       OR has_table_privilege('authenticated', 'public.unproven_email_links', 'INSERT') THEN
        RAISE EXCEPTION 'a browser can reach the mailed links';
    END IF;
    FOREACH fn IN ARRAY ARRAY['auth_open_unproven_account(uuid)', 'auth_close_unproven_account(uuid, boolean)', 'auth_prove_email_by_link(text)', 'auth_claim_unproven_account(uuid, uuid)', 'auth_mailbox_proven(uuid)'] LOOP
        IF has_function_privilege('anon', 'public.' || fn, 'EXECUTE') OR has_function_privilege('authenticated', 'public.' || fn, 'EXECUTE') THEN
            RAISE EXCEPTION 'a browser can call %', fn;
        END IF;
    END LOOP;
END;
$rights$;

-- The door opens for what sign-up has just made and nothing else, which then
-- carries the mark. The mailed link moves here as a hash, and the auth server,
-- which would sign in whoever brings it, forgets it.
DO $door$
DECLARE
    opened text := '';
    n integer;
BEGIN
    SET LOCAL ROLE service_role;
    FOR n IN 1..8 LOOP
        IF public.auth_open_unproven_account(('a0000000-0000-4000-8000-00000000000' || n)::uuid) THEN opened := opened || n; END IF;
    END LOOP;
    IF opened <> '1267' THEN RAISE EXCEPTION 'opened %, expected 1267', opened; END IF;
    -- Asked twice, the same.
    IF NOT public.auth_open_unproven_account('a0000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'an open door is not found'; END IF;
    RESET ROLE;

    IF EXISTS (SELECT 1 FROM auth.users WHERE id IN ('a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000005') AND email_confirmed_at IS NOT NULL) THEN
        RAISE EXCEPTION 'an account sign-up did not make was confirmed';
    END IF;
    IF (SELECT string_agg(right(id::text, 1), '' ORDER BY id) FROM auth.users WHERE raw_app_meta_data ->> 'email_unproven' = 'true' AND email_confirmed_at IS NOT NULL) <> '1267' THEN
        RAISE EXCEPTION 'the four opened accounts, and no other, must be open and carry the mark';
    END IF;
    IF (SELECT raw_app_meta_data FROM auth.users WHERE id = 'a0000000-0000-4000-8000-000000000001') <> '{"provider": "email", "signup_wait": "t1", "email_unproven": true}' THEN
        RAISE EXCEPTION 'opening an account lost something it carried';
    END IF;
    IF (SELECT string_agg(token_hash, ',' ORDER BY token_hash) FROM auth.one_time_tokens) <> 'link-gone,link-hire,link-old,reset-one' THEN
        RAISE EXCEPTION 'the auth server still opens a kept link, or lost another';
    END IF;
    IF EXISTS (SELECT 1 FROM auth.users WHERE raw_app_meta_data ->> 'email_unproven' = 'true' AND confirmation_token IS DISTINCT FROM '') THEN
        RAISE EXCEPTION 'an opened account still holds its confirm link';
    END IF;
    IF (SELECT string_agg(email, ',' ORDER BY email) FROM public.unproven_email_links) <> 'new@shop.iq,taken@gmail.com,typo@gmial.com' THEN
        RAISE EXCEPTION 'the kept links are not the three that were mailed';
    END IF;
    IF EXISTS (SELECT 1 FROM public.unproven_email_links WHERE link_hash LIKE '%link%') THEN RAISE EXCEPTION 'a working link is kept'; END IF;
END;
$door$;

-- An open account proves nothing about its mailbox until the link is pressed.
DO $link$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000001';
BEGIN
    SET LOCAL ROLE service_role;
    IF public.auth_mailbox_proven(owner) THEN RAISE EXCEPTION 'an unproven address counts as proven'; END IF;
    IF NOT public.auth_mailbox_proven('a0000000-0000-4000-8000-000000000008') THEN RAISE EXCEPTION 'an address confirmed long ago stopped counting'; END IF;
    IF public.auth_prove_email_by_link('link-two') <> '{"link": "unknown"}' OR public.auth_prove_email_by_link('') <> '{"link": "unknown"}' OR public.auth_prove_email_by_link('link-old') <> '{"link": "unknown"}' THEN
        RAISE EXCEPTION 'a link we did not keep is known';
    END IF;
    IF public.auth_prove_email_by_link('link-one') <> jsonb_build_object('link', 'proven', 'user_id', owner) THEN RAISE EXCEPTION 'the mailed link did not prove its account'; END IF;
    IF NOT public.auth_mailbox_proven(owner) THEN RAISE EXCEPTION 'the proven address does not count'; END IF;
    -- On the phone, then again on the computer.
    IF public.auth_prove_email_by_link('link-one') <> jsonb_build_object('link', 'proven', 'user_id', owner) THEN RAISE EXCEPTION 'a second press is refused'; END IF;
    -- The door has nothing left to do for it.
    IF public.auth_open_unproven_account(owner) OR public.auth_close_unproven_account(owner, false) THEN RAISE EXCEPTION 'a proven account is still handled as unproven'; END IF;
    RESET ROLE;
    IF (SELECT raw_app_meta_data FROM auth.users WHERE id = owner) <> '{"provider": "email", "signup_wait": "t1", "mailbox_proven": "new@shop.iq"}' THEN RAISE EXCEPTION 'the mark was not cleared cleanly'; END IF;
    IF (SELECT encrypted_password FROM auth.users WHERE id = owner) <> 'hash' THEN RAISE EXCEPTION 'the password changed'; END IF;
END;
$link$;

-- "Send it again": closed for the auth server, mailed, open again. Both links work.
DO $again$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000002';
BEGIN
    SET LOCAL ROLE service_role;
    IF NOT public.auth_close_unproven_account(owner, false) THEN RAISE EXCEPTION 'the account could not be closed'; END IF;
    RESET ROLE;
    IF (SELECT email_confirmed_at FROM auth.users WHERE id = owner) IS NOT NULL THEN RAISE EXCEPTION 'the auth server would mail nothing'; END IF;
    PERFORM pg_temp.mailed(owner, 'link-two-a');
    SET LOCAL ROLE service_role;
    PERFORM public.auth_open_unproven_account(owner);
    PERFORM public.auth_close_unproven_account(owner, false);
    RESET ROLE;
    IF (SELECT confirmation_sent_at FROM auth.users WHERE id = owner) IS NULL THEN RAISE EXCEPTION 'one address can be mailed again without a pause'; END IF;
    PERFORM pg_temp.mailed(owner, 'link-two-b');
    SET LOCAL ROLE service_role;
    PERFORM public.auth_open_unproven_account(owner);
    IF public.auth_prove_email_by_link('link-two-a') ->> 'user_id' IS DISTINCT FROM owner::text THEN RAISE EXCEPTION 'the first of two mails stopped working'; END IF;
    IF public.auth_prove_email_by_link('link-two-b') ->> 'user_id' IS DISTINCT FROM owner::text THEN RAISE EXCEPTION 'the second of two mails does not work'; END IF;
    IF public.auth_close_unproven_account('a0000000-0000-4000-8000-000000000003', true) OR public.auth_close_unproven_account('a0000000-0000-4000-8000-000000000008', true) THEN
        RAISE EXCEPTION 'an account without the mark was closed';
    END IF;
    RESET ROLE;
END;
$again$;

-- The link pressed while the account is closed (or after a step in between
-- was lost) opens it for good.
DO $closed$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000006';
BEGIN
    -- The owner fixes a mistyped address: the new one is mailed without the
    -- pause, and the link mailed to the old one is dead.
    SET LOCAL ROLE service_role;
    PERFORM public.auth_close_unproven_account(owner, true);
    RESET ROLE;
    IF (SELECT confirmation_sent_at FROM auth.users WHERE id = owner) IS NOT NULL THEN RAISE EXCEPTION 'the fixed address waits for the pause of the old one'; END IF;
    UPDATE auth.users SET email = 'typo@gmail.com' WHERE id = owner;
    PERFORM pg_temp.mailed(owner, 'link-right');
    SET LOCAL ROLE service_role;
    PERFORM public.auth_open_unproven_account(owner);
    IF public.auth_prove_email_by_link('link-typo') <> '{"link": "stale"}' THEN RAISE EXCEPTION 'a link mailed to the mistyped address works'; END IF;
    PERFORM public.auth_close_unproven_account(owner, false);
    IF public.auth_prove_email_by_link('link-right') ->> 'user_id' IS DISTINCT FROM owner::text THEN RAISE EXCEPTION 'the new link does not work'; END IF;
    IF NOT public.auth_mailbox_proven(owner) THEN RAISE EXCEPTION 'the fixed address does not count'; END IF;
    RESET ROLE;
    IF (SELECT email_confirmed_at FROM auth.users WHERE id = owner) IS NULL THEN RAISE EXCEPTION 'a proven account stayed closed'; END IF;
END;
$closed$;

-- A link older than 7 days proves nothing, and leaves with the next mail.
DO $old$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000007';
BEGIN
    UPDATE public.unproven_email_links SET sent_at = now() - interval '8 days' WHERE user_id = owner;
    SET LOCAL ROLE service_role;
    IF public.auth_prove_email_by_link('link-seven') <> '{"link": "stale"}' THEN RAISE EXCEPTION 'a link from last week still works'; END IF;
    RESET ROLE;
    PERFORM pg_temp.mailed(owner, 'link-seven-b');
    SET LOCAL ROLE service_role;
    PERFORM public.auth_open_unproven_account(owner);
    RESET ROLE;
    IF (SELECT count(*) FROM public.unproven_email_links WHERE user_id = owner) <> 1 THEN RAISE EXCEPTION 'old links are not swept'; END IF;
END;
$old$;

-- The address's own Google opens an unproven account: whoever signed up loses every way in.
INSERT INTO auth.sessions (id, user_id) VALUES
  ('b0000000-0000-4000-8000-000000000071', 'a0000000-0000-4000-8000-000000000007'),   -- who signed up
  ('b0000000-0000-4000-8000-000000000072', 'a0000000-0000-4000-8000-000000000007'),   -- the Google sign-in
  ('b0000000-0000-4000-8000-000000000081', 'a0000000-0000-4000-8000-000000000008');
INSERT INTO auth.identities (provider_id, user_id, identity_data, provider) VALUES
  ('a7', 'a0000000-0000-4000-8000-000000000007', '{"email": "taken@gmail.com"}', 'email'),
  ('g7', 'a0000000-0000-4000-8000-000000000007', '{"email": "Taken@Gmail.com", "email_verified": true}', 'google'),
  ('thief', 'a0000000-0000-4000-8000-000000000007', '{"email": "thief@gmail.com", "email_verified": true}', 'google');
INSERT INTO public.user_passkeys (user_id) VALUES ('a0000000-0000-4000-8000-000000000007'), ('a0000000-0000-4000-8000-000000000008');
INSERT INTO public.app_devices (user_id) VALUES ('a0000000-0000-4000-8000-000000000007'), ('a0000000-0000-4000-8000-000000000008');
INSERT INTO public.chat_push_subscriptions (user_id) VALUES ('a0000000-0000-4000-8000-000000000007'), ('a0000000-0000-4000-8000-000000000008');

DO $google$
DECLARE
    owner constant uuid := 'a0000000-0000-4000-8000-000000000007';
    settled constant uuid := 'a0000000-0000-4000-8000-000000000008';
BEGIN
    SET LOCAL ROLE service_role;
    -- Not with a session of someone else, and not for an account that is already proven.
    IF public.auth_claim_unproven_account(owner, 'b0000000-0000-4000-8000-000000000081')
       OR public.auth_claim_unproven_account(settled, 'b0000000-0000-4000-8000-000000000081') THEN
        RAISE EXCEPTION 'an account was claimed that should not be';
    END IF;
    IF NOT public.auth_claim_unproven_account(owner, 'b0000000-0000-4000-8000-000000000072') THEN RAISE EXCEPTION 'the claim was refused'; END IF;
    IF NOT public.auth_mailbox_proven(owner) THEN RAISE EXCEPTION 'the claimed account is not proven'; END IF;
    RESET ROLE;
    IF (SELECT encrypted_password FROM auth.users WHERE id = owner) IS NOT NULL THEN RAISE EXCEPTION 'the old password still opens the account'; END IF;
    IF (SELECT raw_app_meta_data ? 'email_unproven' FROM auth.users WHERE id = owner) THEN RAISE EXCEPTION 'the mark stayed'; END IF;
    IF (SELECT array_agg(id::text) FROM auth.sessions WHERE user_id = owner) <> ARRAY['b0000000-0000-4000-8000-000000000072'] THEN RAISE EXCEPTION 'another device stayed signed in'; END IF;
    IF (SELECT string_agg(provider_id, ',' ORDER BY provider_id) FROM auth.identities WHERE user_id = owner) <> 'a7,g7' THEN RAISE EXCEPTION 'the other Google stayed, or the right one went'; END IF;
    IF EXISTS (SELECT 1 FROM public.user_passkeys WHERE user_id = owner)
       OR EXISTS (SELECT 1 FROM public.app_devices WHERE user_id = owner)
       OR EXISTS (SELECT 1 FROM public.chat_push_subscriptions WHERE user_id = owner) THEN
        RAISE EXCEPTION 'a passkey or an alert device stayed';
    END IF;
    -- Nobody else lost anything.
    IF (SELECT encrypted_password FROM auth.users WHERE id = settled) <> 'hash'
       OR (SELECT count(*) FROM auth.sessions WHERE user_id = settled) <> 1
       OR (SELECT count(*) FROM public.user_passkeys WHERE user_id = settled) <> 1
       OR (SELECT count(*) FROM public.app_devices WHERE user_id = settled) <> 1 THEN
        RAISE EXCEPTION 'the claim reached another account';
    END IF;
END;
$google$;
