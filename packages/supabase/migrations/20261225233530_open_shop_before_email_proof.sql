-- The shop opens before its owner confirms the email (Ali's vote, 25 Dec 2026).
--
-- A new owner used to wait outside until they opened the confirm mail. Now
-- the shop opens at once and a small line asks them to confirm later. Until
-- they do, nobody has proven the address: they may have mistyped it, or
-- typed someone else's. Two things follow.
--
-- 1. The auth server takes a password only on a confirmed email, and a
--    sign-in link for an unconfirmed account (how a computer code and a
--    passkey open one) erases its password (v2.200.0, the live version, tried
--    on a local copy 25 Dec 2026). So the auth server is told the email is
--    confirmed, and the truth is kept in a mark of our own:
--    app_metadata.email_unproven = true, which only the server can write.
--    While it is there the app adds no staff and changes neither the password
--    nor the email (apps/platform/lib/auth/unproven-email.ts), and
--    auth_mailbox_proven answers no.
--
-- 2. The mailed link proves the address and opens nothing. The auth server
--    signs in whoever presses it, which was harmless while nobody could enter
--    the shop before; now a mistyped address would hand a stranger a shop
--    with customers in it. So the link moves from the auth server to a table
--    here, for the address it was mailed to, and /api/auth/confirm asks this
--    table first. It holds for 7 days, on any device, however often it is
--    pressed.
--
-- Accounts without the mark are not touched: staff logins, Google sign-ups
-- and everyone who signed up before today (0 accounts carry it live, 25 Dec).
-- Safe before or after the code: without these functions a sign-up ends on
-- "check your email", as before.
-- Rollback: drop the table and the four new functions, and run
-- 20261224145548_auth_mailbox_proven.sql again.

create table public.unproven_email_links (
    -- SHA-256 of the token in the mailed link: the table keeps no working link.
    link_hash text primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    -- The address the link was mailed to, in small letters.
    email text not null,
    sent_at timestamptz not null default now(),
    constraint unproven_email_links_hash check (link_hash ~ '^[0-9a-f]{64}$')
);

create index unproven_email_links_user_idx on public.unproven_email_links (user_id);

alter table public.unproven_email_links enable row level security;

revoke all on public.unproven_email_links from public, anon, authenticated;
grant all on public.unproven_email_links to service_role;

-- Opens an account sign-up has just made (the ticket of its waiting page is on
-- it, lib/signup-wait.ts) once its confirm mail went out or could
-- not, and opens it again after each later mail: marks it, moves the mailed
-- link here, and lets the password, a passkey and a computer code in. False
-- for any other account.
create or replace function public.auth_open_unproven_account(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    account record;
begin
    select u.email, u.confirmation_token
      into account
      from auth.users u
     where u.id = p_user_id
       and u.invited_at is null
       and u.deleted_at is null
       and (u.raw_app_meta_data ->> 'email_unproven' = 'true'
            or (u.email_confirmed_at is null and u.raw_app_meta_data ? 'signup_wait'))
       for update;
    if not found then
        return false;
    end if;

    delete from public.unproven_email_links l where l.sent_at < now() - interval '7 days';
    if coalesce(account.confirmation_token, '') <> '' then
        insert into public.unproven_email_links (link_hash, user_id, email)
        values (encode(sha256(convert_to(account.confirmation_token, 'UTF8')), 'hex'), p_user_id, lower(account.email))
        on conflict (link_hash) do nothing;
    end if;
    -- The auth server would sign in whoever brings it this link.
    delete from auth.one_time_tokens t where t.user_id = p_user_id and t.token_type = 'confirmation_token';

    update auth.users u
       set email_confirmed_at = coalesce(u.email_confirmed_at, now()),
           confirmation_token = '',
           raw_app_meta_data = u.raw_app_meta_data || '{"email_unproven": true}',
           updated_at = now()
     where u.id = p_user_id;
    return true;
end;
$$;

-- The auth server mails a confirm link to an unconfirmed account only. Called
-- right before asking it for another one, with auth_open_unproven_account
-- right after. If the second call never comes, open sessions go on and a new
-- sign-in asks for the mailed link, as for any unconfirmed account.
-- p_new_address: the account moves to an address that has had no mail yet, so
-- the auth server's pause between two mails (a minute, counted per account)
-- starts over, and a typo noticed right after sign-up is mended at once.
create or replace function public.auth_close_unproven_account(p_user_id uuid, p_new_address boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    update auth.users u
       set email_confirmed_at = null,
           confirmation_sent_at = case when p_new_address then null else u.confirmation_sent_at end,
           updated_at = now()
     where u.id = p_user_id
       and u.raw_app_meta_data ->> 'email_unproven' = 'true'
       and u.invited_at is null
       and u.deleted_at is null;
    return found;
end;
$$;

-- Someone pressed a mailed link. {"link": "proven", "user_id"} when it proves
-- its account, which loses its mark; a second press answers the same.
-- {"link": "stale"} when it is older than 7 days or went to an address the
-- account has left, {"link": "unknown"} when it is not one of ours.
create or replace function public.auth_prove_email_by_link(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    link record;
    proven uuid;
begin
    select l.user_id, l.email, l.sent_at > now() - interval '7 days' as fresh
      into link
      from public.unproven_email_links l
     where l.link_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
    if not found then
        return jsonb_build_object('link', 'unknown');
    end if;

    if link.fresh then
        -- Locked, so the address cannot move between this look and the change.
        select u.id
          into proven
          from auth.users u
         where u.id = link.user_id
           and lower(u.email) = link.email
           and u.deleted_at is null
           for update;
    end if;
    if proven is null then
        return jsonb_build_object('link', 'stale');
    end if;

    update auth.users u
       set raw_app_meta_data = (u.raw_app_meta_data - 'email_unproven') || jsonb_build_object('mailbox_proven', link.email),
           email_confirmed_at = coalesce(u.email_confirmed_at, now()),
           updated_at = now()
     where u.id = proven
       and u.raw_app_meta_data ->> 'email_unproven' = 'true';
    return jsonb_build_object('link', 'proven', 'user_id', proven);
end;
$$;

-- An account with the mark was opened with its address's own Google account.
-- The mailbox is proven, but whoever signed up may be someone else, who still
-- knows the password. What the auth server does for an account it holds
-- unconfirmed, the app does here: the password goes, and with it every other
-- way in set up before this moment (open sessions, passkeys, another Google,
-- the devices order alerts ring on). Only p_session_id stays signed in. False
-- when the account carries no mark or the session is not its own.
create or replace function public.auth_claim_unproven_account(p_user_id uuid, p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    address text;
begin
    select lower(u.email)
      into address
      from auth.users u
     where u.id = p_user_id
       and u.raw_app_meta_data ->> 'email_unproven' = 'true'
       and u.deleted_at is null
       for update;
    if address is null
       or not exists (select 1 from auth.sessions s where s.id = p_session_id and s.user_id = p_user_id) then
        return false;
    end if;

    update auth.users u
       set encrypted_password = null,
           raw_app_meta_data = (u.raw_app_meta_data - 'email_unproven') || jsonb_build_object('mailbox_proven', address),
           email_confirmed_at = coalesce(u.email_confirmed_at, now()),
           updated_at = now()
     where u.id = p_user_id;
    delete from auth.identities i
     where i.user_id = p_user_id
       and i.provider <> 'email'
       and lower(i.identity_data ->> 'email') is distinct from address;
    delete from public.user_passkeys p where p.user_id = p_user_id;
    delete from public.app_devices d where d.user_id = p_user_id;
    delete from public.chat_push_subscriptions s where s.user_id = p_user_id;
    delete from auth.sessions s where s.user_id = p_user_id and s.id <> p_session_id;
    return true;
end;
$$;

-- As in 20261224145548, plus one line: an address nobody has proven yet does
-- not count, whatever the auth server says about it.
create or replace function public.auth_mailbox_proven(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
          from auth.users u
         where u.id = p_user_id
           and (coalesce(u.encrypted_password, '') = ''
                or lower(u.raw_app_meta_data ->> 'mailbox_proven') = lower(u.email)
                or (u.confirmation_sent_at is not null
                    and u.email_confirmed_at is not null
                    and u.invited_at is null
                    and u.raw_app_meta_data ->> 'signup_email_moved' is null
                    and u.raw_app_meta_data ->> 'email_unproven' is null))
    );
$$;

revoke all on function public.auth_open_unproven_account(uuid) from public, anon, authenticated;
revoke all on function public.auth_close_unproven_account(uuid, boolean) from public, anon, authenticated;
revoke all on function public.auth_prove_email_by_link(text) from public, anon, authenticated;
revoke all on function public.auth_claim_unproven_account(uuid, uuid) from public, anon, authenticated;
revoke all on function public.auth_mailbox_proven(uuid) from public, anon, authenticated;
grant execute on function public.auth_open_unproven_account(uuid) to service_role;
grant execute on function public.auth_close_unproven_account(uuid, boolean) to service_role;
grant execute on function public.auth_prove_email_by_link(text) to service_role;
grant execute on function public.auth_claim_unproven_account(uuid, uuid) to service_role;
grant execute on function public.auth_mailbox_proven(uuid) to service_role;
