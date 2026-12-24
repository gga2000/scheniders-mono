-- What every run starts with, on top of the live schema. Shops are not here:
-- each test signs up its own through the real signup route (lib/shop.ts).

-- Nothing may leave this machine. The container cannot look up outside names
-- (up.sh), and no push address is set either.
update chat_push_config set function_url = null, order_function_url = null, staff_function_url = null, app_function_url = null;

-- Live keeps these in the vault; a sign-up and every new phone need them.
select vault.create_secret('e2e-only-trial-pepper', 'trial_fingerprint_pepper') where not exists (select 1 from vault.secrets where name = 'trial_fingerprint_pepper');
select vault.create_secret('e2e-only-shield-pepper', 'shield_phone_pepper') where not exists (select 1 from vault.secrets where name = 'shield_phone_pepper');

-- The console refuses to be without an active super admin, and refuses to
-- delete a sign-in it cannot replace: its owner exists before anyone signs up.
-- The password is worth nothing outside this throwaway copy.
with owner as (
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                            created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'owner@fermi.test',
            extensions.crypt('Fermi-e2e-2026!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
    returning id, email
)
insert into public.admin_users (user_id, admin_role, display_name, email) select id, 'super_admin', 'Console Owner', email from owner;
