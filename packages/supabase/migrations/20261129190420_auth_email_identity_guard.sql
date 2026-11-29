-- APPLY RIGHT AFTER DEPLOYING sec/auth (platform), never before: main's
-- /api/auth/link-google does not exist, so with this in place linking a
-- Google account whose email is not the account's own would be refused.
-- Needs 20261129190400_auth_step_up.sql (the auth_identity_links table) first.
--
-- EMERGENCY (sign-ins or linking failing on these triggers): run
--   drop trigger if exists auth_identities_guard_link on auth.identities;
--   drop trigger if exists auth_users_guard_email_write on auth.users;
-- in the SQL editor. Emails and links then save as before this file; put the
-- triggers back by running this file again once the cause is fixed.
--
-- Fermi: a stolen session cannot move the account to another email (security
-- audit 29 Nov 2026, A-03, review round 3).
--
-- With a session's access token a thief can link their own Google straight
-- on the auth server (GET /auth/v1/user/identities/authorize; the app's
-- step-up guards only its own Connect button), then DELETE the owner's email
-- identity: the auth server's UpdateUserEmailFromIdentities then moves
-- users.email to the thief's Gmail, and the owner can no longer sign in with
-- the password or ask for a reset. Two triggers close it:
--
-- 1. auth.identities, BEFORE INSERT: an identity whose email is not the
--    account's own (case-insensitive) is refused unless /api/auth/link-google
--    wrote an auth_identity_links row for the account in the last 10 minutes
--    (the owner proved it is them; the OAuth round trip). Linking a Google
--    account spends that row whatever its email.
--    Let through without a row: an identity with no email (a phone); one with
--    the account's email, which is how a new account gets its first identity
--    (sign-up by email, Google or invite; the admin API's createUser),
--    Supabase's automatic linking of a Google sign-in with the same verified
--    email, an invite accepted with Google (the auth server checks the email
--    matches) and the email identity of a first password
--    (ensureEmailIdentityForPassword).
-- 2. auth.users, BEFORE UPDATE OF email: the email may not change (beyond
--    letter case) unless the app wrote an auth_email_writes row for the
--    account in the last 60 seconds; the trigger spends one per change. A
--    first email on an account that had none counts as a change too: no
--    account lacks one (29 Nov 2026: 0 of 33) and the app never makes one
--    without, so a phone-only account cannot be handed to a thief's address.
--    Let through: the same email, and the auth server's soft delete, which
--    rewrites the email to an obfuscated one as it sets deleted_at.
--
-- Nothing in the app changes an account's email today (checked 29 Nov 2026:
-- platform including team, Flow-A and the phone sign-up's made-up emails,
-- staff console, storefront, edge functions, SQL; all of them only create
-- accounts, an INSERT). So no code writes auth_email_writes yet, and these
-- auth server flows are now refused: the email change confirmation
-- (PUT /auth/v1/user { email }, "secure email change", ConfirmEmailChange),
-- the admin API's updateUserById({ email }), a dashboard email edit, and
-- removing the identity that holds the account's email when another email
-- would take its place (DeleteIdentity -> UpdateUserEmailFromIdentities).
-- Removing any other identity still works (the new-password page offers
-- those only). Auth server flows checked (source v2.199.0, read 29 Nov 2026):
-- internal/api/identity.go (DeleteIdentity, linkIdentityToUser,
-- ensureEmailIdentityForPassword), external.go (createAccountFromExternalIdentity:
-- LinkAccount, CreateAccount, AccountExists; processInvite), verify.go
-- (signupVerify, recoverVerify, smsVerify, emailChangeVerify), admin.go
-- (adminUserCreate, adminUserUpdate, adminUserDelete), user.go (UserUpdate),
-- models/user.go (SetEmail, ConfirmEmailChange, UpdateUserEmailFromIdentities,
-- SoftDeleteUser, RemoveUnconfirmedIdentities).
--
-- Left open: the link row is for the account, not one browser, so a thief
-- finishing their own Google round trip within the owner's 10 minutes could
-- use it; the owner just proved it is them, and the new-password page lists
-- and removes linked accounts.

create table public.auth_email_writes (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default (now() + interval '60 seconds'),
    constraint auth_email_writes_window check (expires_at > created_at and expires_at <= created_at + interval '60 seconds')
);

create index auth_email_writes_user_idx on public.auth_email_writes (user_id, expires_at);

alter table public.auth_email_writes enable row level security;

revoke all on public.auth_email_writes from public, anon, authenticated;
grant all on public.auth_email_writes to service_role;

create or replace function public.auth_users_guard_email_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    spent uuid;
begin
    if lower(coalesce(new.email, '')) = lower(coalesce(old.email, '')) then
        return new;
    end if;
    if old.deleted_at is null and new.deleted_at is not null then
        return new;
    end if;

    delete from public.auth_email_writes w
     where w.id = (
        select a.id
          from public.auth_email_writes a
         where a.user_id = new.id
           and a.expires_at > now()
         order by a.created_at
         limit 1
           for update
     )
    returning w.id into spent;

    if spent is null then
        raise exception 'A new email for this account was not allowed by the app'
            using errcode = '42501',
                  hint = 'See 20261129190420_auth_email_identity_guard.sql.';
    end if;
    return new;
end;
$$;

revoke all on function public.auth_users_guard_email_write() from public, anon, authenticated;

create or replace function public.auth_identities_guard_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    -- identities.email is generated from identity_data, and is not filled in yet in a BEFORE trigger.
    identity_email text := lower(nullif(new.identity_data ->> 'email', ''));
    account_email text;
    spent uuid;
begin
    if new.provider not in ('email', 'phone') then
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
    end if;

    if identity_email is null then
        return new;
    end if;
    select lower(coalesce(u.email, '')) into account_email from auth.users u where u.id = new.user_id;
    if identity_email = account_email or spent is not null then
        return new;
    end if;

    raise exception 'A sign-in with another email was not allowed by the app for this account'
        using errcode = '42501',
              hint = 'Link Google through the app (/api/auth/link-google); see 20261129190420_auth_email_identity_guard.sql.';
end;
$$;

revoke all on function public.auth_identities_guard_link() from public, anon, authenticated;

drop trigger if exists auth_users_guard_email_write on auth.users;
create trigger auth_users_guard_email_write
    before update of email on auth.users
    for each row
    execute function public.auth_users_guard_email_write();

drop trigger if exists auth_identities_guard_link on auth.identities;
create trigger auth_identities_guard_link
    before insert on auth.identities
    for each row
    execute function public.auth_identities_guard_link();
