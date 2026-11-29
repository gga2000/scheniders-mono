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
-- seconds; the BEFORE trigger spends one row per change. The writers:
--   /api/auth/password (lib/auth/password-write.ts), once the step-up proof
--   or the reset or invite link grant is spent, with the session it verified;
--   the staff console's password reset (apps/admin/app/api/admin-users), with
--   no session.
-- No other code sets a password on an existing account (checked 29 Nov
-- 2026: platform, staff console, storefront, e2e helpers, MCP tools, edge
-- functions, SQL). Creating an account with a password is an INSERT and is not
-- affected.
--
-- The row is for the account, so a thief looping PUT /auth/v1/user with
-- another session's token could take it in the moment between the app writing
-- it and the auth server storing the owner's change. The auth server stores
-- the hash and signs out every other session in one transaction
-- (internal/models/user.go UpdatePassword: UpdateOnly(encrypted_password),
-- then LogoutAllExceptMe(caller) or, for the admin API, Logout(all), both on
-- the same tx; internal/api/user.go and admin.go run it in db.Transaction;
-- the same in every release from v2.150.0 to v2.199.0, read 29 Nov 2026; the
-- live auth schema is at its 20261116120000 migration). So the spent row's
-- session is kept for the transaction, and a deferred constraint trigger
-- checks at COMMIT that it is still there: the thief's change has just
-- deleted the owner's session, so it rolls back, row and sessions with it,
-- and the owner's change (which waits on the account's row lock) then passes.
-- A row with no session (the staff reset) instead needs every session of the
-- account gone at COMMIT, which the admin API does and a thief's change does
-- not. If the auth server ever signed out the other sessions after its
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
-- row (session_id null) first.

-- The transaction setting that carries the spent row's session to the check
-- at COMMIT, one per account: '' none, '*' every session must be gone,
-- otherwise the session id that must still be there.
create or replace function public.auth_users_guard_password_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    spent uuid;
    spent_session uuid;
begin
    if new.encrypted_password is not distinct from old.encrypted_password then
        return new;
    end if;
    if coalesce(new.encrypted_password, '') = '' then
        return new;
    end if;
    if coalesce(old.encrypted_password, '') = ''
       and old.invited_at is not null
       and old.email_confirmed_at is null
       and old.phone_confirmed_at is null then
        return new;
    end if;

    -- A second writer waits for the first to commit or roll back; it never passes over a locked row.
    delete from public.auth_password_writes w
     where w.id = (
        select a.id
          from public.auth_password_writes a
         where a.user_id = new.id
           and a.expires_at > now()
         order by a.created_at
         limit 1
           for update
     )
    returning w.id, w.session_id into spent, spent_session;

    if spent is null then
        raise exception 'A new password for this account was not allowed by the app'
            using errcode = '42501',
                  hint = 'Set passwords through the app (/api/auth/password); see 20261129190410_auth_password_write_guard.sql.';
    end if;

    perform set_config(
        'fermi.password_write_' || replace(new.id::text, '-', '_'),
        coalesce(spent_session::text, '*'),
        true
    );
    return new;
end;
$$;

revoke all on function public.auth_users_guard_password_write() from public, anon, authenticated;

-- At COMMIT: the session the spent row named is still there (or, for a row
-- with no session, none is left).
create or replace function public.auth_users_check_password_write_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    asked text := current_setting('fermi.password_write_' || replace(new.id::text, '-', '_'), true);
begin
    if coalesce(asked, '') = '' then
        return null;
    end if;
    if asked = '*' then
        if exists (select 1 from auth.sessions s where s.user_id = new.id) then
            raise exception 'A password set without a session must end every session of the account'
                using errcode = '42501',
                      hint = 'See 20261129190410_auth_password_write_guard.sql.';
        end if;
        return null;
    end if;
    if not exists (select 1 from auth.sessions s where s.id = asked::uuid and s.user_id = new.id) then
        raise exception 'The session that was allowed this password ended before it was stored'
            using errcode = '42501',
                  hint = 'Another session changed the password at the same moment; see 20261129190410_auth_password_write_guard.sql.';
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
