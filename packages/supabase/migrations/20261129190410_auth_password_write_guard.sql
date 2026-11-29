-- APPLY RIGHT AFTER DEPLOYING sec/auth (platform AND staff console), never
-- before: the code on main sets passwords without the permission row these
-- triggers ask for, so with them in place main's /api/auth/password and the
-- staff console's password reset would be refused. Needs
-- 20261129190400_auth_step_up.sql (the auth_password_writes table) first.
--
-- EMERGENCY (every password change failing): run
--   drop trigger if exists auth_users_check_password_write_session on auth.users;
--   drop trigger if exists auth_users_guard_password_write on auth.users;
-- in the SQL editor. Passwords then save as before this file; put the
-- triggers back by running this file again once the cause is fixed.
--
-- Fermi: a new password is stored only when the app's server allowed it, for
-- the session that asked (security audit 29 Nov 2026, A-03, review rounds).
--
-- The step-up in /api/auth/password guards our route only. Whoever holds a
-- session's access token (the cookies are readable by page scripts; a relayed
-- computer sign-in hands over the whole session) can call the auth server's
-- PUT /auth/v1/user { password } directly. A session under 24 hours old is not
-- asked for a nonce even with "Secure password change" on, and the auth
-- server's own "current password" rule lets every magic-link or OTP session
-- through as a "recovery" one, which is how a computer sign-in is opened. With
-- the new password the thief then proves it is them and adds a passkey.
--
-- So the database refuses a new password hash on auth.users unless the app's
-- server wrote an auth_password_writes row for that account in the last 60
-- seconds, and at COMMIT spends the row of the request that made the change.
-- The writers:
--   /api/auth/password (lib/auth/password-write.ts), once the step-up proof
--   or the reset or invite link grant is spent, with the session it verified;
--   the staff console's password reset (apps/admin/app/api/admin-users), with
--   no session, and the row's id in the same admin call's app_metadata
--   (fermi_password_write).
-- No other code sets a password on an existing account (checked 29 Nov
-- 2026: platform, staff console, storefront, e2e helpers, MCP tools, edge
-- functions, SQL). Creating an account with a password is an INSERT and is not
-- affected.
--
-- Whose row a change may spend, checked at COMMIT by a deferred constraint
-- trigger (a BEFORE trigger only checks that a live row exists, so a change
-- with none is refused at once). Always a row written before the changing
-- transaction began (created_at < now(), now() being that transaction's
-- start): the app writes its row, in a transaction of its own, before it
-- calls the auth server, so the request's own row always is. A row the app
-- writes for a session that signs in while a thief's change is still open
-- is not, so the thief's change cannot spend it. Then:
--   a row with a session: that session is still signed in at COMMIT. The
--   auth server stores the hash and signs out every other session in one
--   transaction (internal/models/user.go UpdatePassword:
--   UpdateOnly(encrypted_password), then LogoutAllExceptMe(caller) or, for
--   the admin API, Logout(all), both on the same tx; internal/api/user.go and
--   admin.go run it in db.Transaction; the same in every release from
--   v2.150.0 to v2.199.0, read 29 Nov 2026; the live auth schema is at its
--   20261116120000 migration). So a change from any other session has just
--   deleted the session the row names, cannot spend it, and rolls back; the
--   owner's change (which waits on the account's row lock) then passes. A
--   row left by another of the owner's sessions is never the one spent.
--   a row with no session (the staff reset): the account's app_metadata
--   carries the row's id at COMMIT and no session of the account is left.
--   The admin API writes app_metadata in the same transaction as the
--   password (adminUserUpdate: UpdatePassword, then UpdateAppMetaData, which
--   merges keys); PUT /auth/v1/user refuses app_metadata from anyone but an
--   admin ("Updating app_metadata requires admin privileges"). So a thief
--   cannot spend it, even by signing their own session out meanwhile.
-- If the auth server ever signed out the other sessions after its
-- transaction instead, the owner's session would still be there at COMMIT:
-- the check could then stop less, but never refuses the owner.
--
-- Left open: a thief holding the very same session as the owner (its copied
-- cookies) can still take the row in that moment; that thief can already do
-- anything the owner's tab can. The staff reset is refused, and tried again,
-- if the account signs in somewhere at the very moment it commits.
--
-- What the auth server writes to encrypted_password, and what this lets
-- through without a row (auth server source, internal/models/user.go,
-- internal/api/{user,admin,verify,token}.go, read 29 Nov 2026):
--   unchanged value: an UPDATE that lists the column with the same hash;
--   NULL or '': it clears the password of an unconfirmed account (an OAuth
--   sign-in over an unconfirmed email sign-up) and of a deleted one;
--   the random password it stores when an invited account opens its invite
--   (signupVerify): the account has no password, was invited, and is not
--   confirmed yet, so no session for it exists yet. The invited person then
--   sets their own through /api/auth/password with the invite link's grant.
-- Sign-in writes the hash only to re-encrypt it when database encryption of
-- password hashes is on (ReEncryptPassword); a bcrypt cost rehash is only
-- saved with that write. It is off here: on 29 Nov 2026 all 29 stored hashes
-- were plain bcrypt ($2a$10$ x25, $2a$06$ x4), none encrypted, 4 accounts have
-- none. If that setting is ever switched on, every password sign-in would try
-- to rewrite the hash and be refused here: change this file first.
--
-- Setting a password from the Supabase dashboard or a script with the
-- service-role key is refused too, unless it writes an auth_password_writes
-- row (session_id null) first and passes that row's id in the same admin
-- call: updateUserById(id, { password, app_metadata: { fermi_password_write:
-- <row id> } }) (the admin API then ends every session, as it must). The
-- staff console clears the key again afterwards; a leftover one names a
-- spent row and allows nothing.

-- Whether writing new_hash over old_hash needs the app's permission. Not for
-- an unchanged value, NULL or '' (a cleared password), or the random password
-- the auth server stores when an invited account opens its invite (no
-- password yet, invited, not confirmed). Both triggers ask this.
create or replace function public.auth_password_write_needs_permission(
    old_hash text,
    new_hash text,
    invited_at timestamptz,
    email_confirmed_at timestamptz,
    phone_confirmed_at timestamptz
)
returns boolean
language sql
immutable
set search_path = ''
as $$
    select new_hash is distinct from old_hash
       and coalesce(new_hash, '') <> ''
       and not (coalesce(old_hash, '') = ''
                and invited_at is not null
                and email_confirmed_at is null
                and phone_confirmed_at is null);
$$;

revoke all on function public.auth_password_write_needs_permission(text, text, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;

-- Refuses at once a new password for an account the app allowed none for.
-- Which row the change spends is settled at COMMIT (below).
create or replace function public.auth_users_guard_password_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.auth_password_write_needs_permission(
        old.encrypted_password, new.encrypted_password, old.invited_at, old.email_confirmed_at, old.phone_confirmed_at
    ) then
        return new;
    end if;
    if not exists (
        select 1 from public.auth_password_writes a where a.user_id = new.id and a.expires_at > now()
    ) then
        raise exception 'A new password for this account was not allowed by the app'
            using errcode = '42501',
                  hint = 'Set passwords through the app (/api/auth/password); see 20261129190410_auth_password_write_guard.sql.';
    end if;
    return new;
end;
$$;

revoke all on function public.auth_users_guard_password_write() from public, anon, authenticated;

-- At COMMIT: spends the row of the request that made this change, written
-- before this transaction began (now() is its start), the one whose session
-- is still signed in, or (no session: the staff reset) the one the account's
-- app_metadata names with every session gone. None: the change was not the
-- one the app allowed, and all of it rolls back. A second writer
-- waits for the first to commit or roll back; it never passes over a locked row.
create or replace function public.auth_users_check_password_write_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    spent uuid;
    named text;
    signed_in boolean;
begin
    if not public.auth_password_write_needs_permission(
        old.encrypted_password, new.encrypted_password, old.invited_at, old.email_confirmed_at, old.phone_confirmed_at
    ) then
        return null;
    end if;
    select u.raw_app_meta_data ->> 'fermi_password_write' into named from auth.users u where u.id = new.id;
    signed_in := exists (select 1 from auth.sessions s where s.user_id = new.id);

    delete from public.auth_password_writes w
     where w.id = (
        select a.id
          from public.auth_password_writes a
         where a.user_id = new.id
           and a.created_at < now()
           and a.expires_at > now()
           and case
                 when a.session_id is not null then
                   exists (select 1 from auth.sessions s where s.id = a.session_id and s.user_id = new.id)
                 else a.id::text = named and not signed_in
               end
         order by a.created_at
         limit 1
           for update
     )
    returning w.id into spent;

    if spent is null then
        raise exception 'This password change is not the one the app allowed'
            using errcode = '42501',
                  hint = 'The permission was for a session that ended (another session changed the password meanwhile), or, for the staff reset, the admin call did not carry it or a session was left; see 20261129190410_auth_password_write_guard.sql.';
    end if;
    return null;
end;
$$;

revoke all on function public.auth_users_check_password_write_session() from public, anon, authenticated;

drop trigger if exists auth_users_guard_password_write on auth.users;
create trigger auth_users_guard_password_write
    before update of encrypted_password on auth.users
    for each row
    execute function public.auth_users_guard_password_write();

drop trigger if exists auth_users_check_password_write_session on auth.users;
create constraint trigger auth_users_check_password_write_session
    after update of encrypted_password on auth.users
    deferrable initially deferred
    for each row
    execute function public.auth_users_check_password_write_session();
