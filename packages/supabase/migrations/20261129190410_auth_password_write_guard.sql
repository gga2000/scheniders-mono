-- APPLY RIGHT AFTER DEPLOYING sec/auth (platform AND staff console), never
-- before: the code on main sets passwords without the permission row this
-- trigger asks for, so with it in place main's /api/auth/password and the
-- staff console's password reset would be refused. Needs
-- 20261129190400_auth_step_up.sql (the auth_password_writes table) first.
--
-- Fermi: a new password is stored only when the app's server allowed it
-- (security audit 29 Nov 2026, A-03, review round).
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
-- seconds; the trigger spends one row per change. The writers:
--   /api/auth/password (lib/auth/password-write.ts), once the step-up proof
--   or the reset or invite link grant is spent;
--   the staff console's password reset (apps/admin/app/api/admin-users).
-- No other code sets a password on an existing account (checked 29 Nov
-- 2026: platform, staff console, e2e helpers, MCP tools, edge functions,
-- SQL). Creating an account with a password is an INSERT and is not affected.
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
-- to rewrite the hash and be refused here: change this trigger first.
--
-- Left open: the 60-second row is for the account, not for one request. A
-- thief's direct call that lands between the app writing the row and the
-- auth server storing the owner's own change would spend it (the owner's
-- change then fails and they try again). The app deletes the rows a change
-- did not use as soon as it has the auth server's answer.
--
-- Setting a password from the Supabase dashboard or a script with the
-- service-role key is refused too, unless it writes an auth_password_writes
-- row first.

create or replace function public.auth_users_guard_password_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    spent uuid;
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

    delete from public.auth_password_writes w
     where w.id = (
        select a.id
          from public.auth_password_writes a
         where a.user_id = new.id
           and a.expires_at > now()
         order by a.created_at
         limit 1
           for update skip locked
     )
    returning w.id into spent;

    if spent is null then
        raise exception 'A new password for this account was not allowed by the app'
            using errcode = '42501',
                  hint = 'Set passwords through the app (/api/auth/password); see 20261129190410_auth_password_write_guard.sql.';
    end if;
    return new;
end;
$$;

revoke all on function public.auth_users_guard_password_write() from public, anon, authenticated;

drop trigger if exists auth_users_guard_password_write on auth.users;
create trigger auth_users_guard_password_write
    before update of encrypted_password on auth.users
    for each row
    execute function public.auth_users_guard_password_write();
