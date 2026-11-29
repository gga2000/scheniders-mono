-- APPLY RIGHT AFTER DEPLOYING sec/auth (platform), never before: main's
-- /api/auth/link-google does not exist, so with this in place linking a
-- Google account whose email is not the account's own would be refused.
-- Needs 20261129190400_auth_step_up.sql (the auth_identity_links table) first.
--
-- EMERGENCY (sign-ins or linking failing on these triggers): run
--   drop trigger if exists auth_identities_guard_link on auth.identities;
--   drop trigger if exists auth_users_guard_contact_write on auth.users;
-- in the SQL editor. Emails, phones and links then save as before this file;
-- put the triggers back by running this file again once the cause is fixed.
--
-- Fermi: a stolen session cannot move the account to another email or give
-- it another phone (security audit 29 Nov 2026, A-03, review rounds 3 and 4).
--
-- With a session's access token a thief can link their own Google straight
-- on the auth server (GET /auth/v1/user/identities/authorize; the app's
-- step-up guards only its own Connect button), then DELETE the owner's email
-- identity: the auth server's UpdateUserEmailFromIdentities then moves
-- users.email to the thief's Gmail, and the owner can no longer sign in with
-- the password or ask for a reset. The same token can ask for a phone change
-- (PUT /auth/v1/user { phone }) to the thief's number. Two triggers close it:
--
-- 1. auth.identities, BEFORE INSERT:
--    - provider email or phone (the auth server's own): one with an email
--      that is not the account's own (case-insensitive) is refused, whatever
--      the app allowed; one with no email (a phone) passes. The account's
--      email identity (sign-up, invite, the admin API's createUser, the email
--      identity of a first password: ensureEmailIdentityForPassword) has the
--      account's email.
--    - any other provider (Google): it spends an auth_identity_links row that
--      /api/auth/link-google wrote for the account in the last 5 minutes (the
--      owner proved it is them; the OAuth round trip). Without one it passes
--      only with the account's own email AND email_verified true from the
--      provider: Supabase's automatic linking of a Google sign-in (it links
--      verified emails only), a new account's sign-up with Google, and an
--      invite accepted with Google (the auth server checks the email
--      matches). On 29 Nov 2026 all 5 Google identities were verified. A
--      provider identity with no email, or an unverified one, needs the row,
--      also on a new account: only Google is switched on, and it always
--      sends a verified email.
-- 2. auth.users, BEFORE UPDATE OF email, phone: either may not change (the
--    email beyond letter case; the phone to another non-empty number)
--    unless the app wrote an auth_contact_writes row of that kind for the
--    account in the last 60 seconds; the trigger spends one per change. A
--    first email or phone on an account that had none counts as a change
--    too: no account lacks an email and none has a phone (29 Nov 2026: 0 of
--    33 without an email, 0 with a phone; the phone sign-up keeps its number
--    in the app, never in users.phone), and the app never sets either.
--    Let through: the same value, a cleared phone (one way in fewer), and
--    the auth server's soft delete, which rewrites both as it sets
--    deleted_at. A phone change also adds or updates the phone identity in
--    the same transaction (smsVerify), so refusing it refuses that too.
--
-- Nothing in the app changes an account's email or phone today (checked 29
-- Nov 2026: platform including team, Flow-A and the phone sign-up's made-up
-- emails, staff console, storefront, edge functions, SQL; all of them only
-- create accounts, an INSERT). So no code writes auth_contact_writes yet,
-- and these auth server flows are now refused: the email change confirmation
-- (PUT /auth/v1/user { email }, "secure email change", ConfirmEmailChange),
-- the phone change (PUT /auth/v1/user { phone }, then its code), the admin
-- API's updateUserById({ email }) or ({ phone }), a dashboard email or phone
-- edit, and removing the identity that holds the account's email when
-- another email would take its place (DeleteIdentity ->
-- UpdateUserEmailFromIdentities). Removing any other identity still works
-- (the new-password page offers those only). Auth server flows checked
-- (source v2.199.0, read 29 Nov 2026): internal/api/identity.go
-- (DeleteIdentity, linkIdentityToUser, ensureEmailIdentityForPassword),
-- external.go (createAccountFromExternalIdentity: LinkAccount, CreateAccount,
-- AccountExists; processInvite), verify.go (signupVerify, recoverVerify,
-- smsVerify, emailChangeVerify), admin.go (adminUserCreate, adminUserUpdate,
-- adminUserDelete), user.go (UserUpdate), models/user.go (SetEmail, SetPhone,
-- ConfirmEmailChange, UpdateUserEmailFromIdentities, SoftDeleteUser,
-- RemoveUnconfirmedIdentities).
--
-- Left open: the link row is for the account, not one browser, so a thief
-- finishing their own Google round trip within the owner's 5 minutes could
-- use it; the owner just proved it is them, and the new-password page lists
-- and removes linked accounts.

create table public.auth_contact_writes (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    kind text not null,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default (now() + interval '60 seconds'),
    constraint auth_contact_writes_kind check (kind in ('email', 'phone')),
    constraint auth_contact_writes_window check (expires_at > created_at and expires_at <= created_at + interval '60 seconds')
);

create index auth_contact_writes_user_idx on public.auth_contact_writes (user_id, kind, expires_at);

alter table public.auth_contact_writes enable row level security;

revoke all on public.auth_contact_writes from public, anon, authenticated;
grant all on public.auth_contact_writes to service_role;

-- Spends one live auth_contact_writes row of that kind for the account, or
-- refuses the change. A second writer waits for the first; it never passes
-- over a locked row.
create or replace function public.auth_spend_contact_write(p_user_id uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    spent uuid;
begin
    delete from public.auth_contact_writes w
     where w.id = (
        select a.id
          from public.auth_contact_writes a
         where a.user_id = p_user_id
           and a.kind = p_kind
           and a.expires_at > now()
         order by a.created_at
         limit 1
           for update
     )
    returning w.id into spent;

    if spent is null then
        raise exception 'A new % for this account was not allowed by the app', p_kind
            using errcode = '42501',
                  hint = 'See 20261129190420_auth_email_identity_guard.sql.';
    end if;
end;
$$;

revoke all on function public.auth_spend_contact_write(uuid, text) from public, anon, authenticated;

create or replace function public.auth_users_guard_contact_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if old.deleted_at is null and new.deleted_at is not null then
        return new;
    end if;
    if lower(coalesce(new.email, '')) <> lower(coalesce(old.email, '')) then
        perform public.auth_spend_contact_write(new.id, 'email');
    end if;
    if coalesce(new.phone, '') <> coalesce(old.phone, '') and coalesce(new.phone, '') <> '' then
        perform public.auth_spend_contact_write(new.id, 'phone');
    end if;
    return new;
end;
$$;

revoke all on function public.auth_users_guard_contact_write() from public, anon, authenticated;

create or replace function public.auth_identities_guard_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    -- identities.email is generated from identity_data, and is not filled in yet in a BEFORE trigger.
    identity_email text := lower(nullif(new.identity_data ->> 'email', ''));
    verified boolean := lower(coalesce(new.identity_data ->> 'email_verified', '')) = 'true';
    account_email text;
    spent uuid;
begin
    select lower(coalesce(u.email, '')) into account_email from auth.users u where u.id = new.user_id;

    if new.provider in ('email', 'phone') then
        if identity_email is null or identity_email = account_email then
            return new;
        end if;
        raise exception 'An identity with another email was not allowed by the app for this account'
            using errcode = '42501',
                  hint = 'See 20261129190420_auth_email_identity_guard.sql.';
    end if;

    delete from public.auth_identity_links l
     where l.id = (
        select a.id
          from public.auth_identity_links a
         where a.user_id = new.user_id
           and a.expires_at > now()
         order by a.created_at
         limit 1
           for update
     )
    returning l.id into spent;
    if spent is not null then
        return new;
    end if;
    if identity_email is not null and identity_email = account_email and verified then
        return new;
    end if;

    raise exception 'A sign-in with another or an unverified email was not allowed by the app for this account'
        using errcode = '42501',
              hint = 'Link Google through the app (/api/auth/link-google); see 20261129190420_auth_email_identity_guard.sql.';
end;
$$;

revoke all on function public.auth_identities_guard_link() from public, anon, authenticated;

drop trigger if exists auth_users_guard_contact_write on auth.users;
create trigger auth_users_guard_contact_write
    before update of email, phone on auth.users
    for each row
    execute function public.auth_users_guard_contact_write();

drop trigger if exists auth_identities_guard_link on auth.identities;
create trigger auth_identities_guard_link
    before insert on auth.identities
    for each row
    execute function public.auth_identities_guard_link();
