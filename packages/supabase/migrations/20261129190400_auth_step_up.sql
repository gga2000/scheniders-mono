-- Fermi: prove it is you again before adding a passkey or setting a password
-- (security audit 29 Nov 2026, A-03).
--
-- Any stolen session (a phished computer sign-in, a shared computer) could
-- add a passkey and set a new password at once, and the passkey then outlived
-- the owner's password reset. Now /api/auth/password and
-- /api/auth/passkey/register/* want a proof made moments ago on the same
-- session, and only the server makes one:
--
-- - method 'password' / 'passkey': /api/auth/step-up checked the account's
--   current password, or a passkey of the account. The browser is handed a
--   random token; only its sha256 is kept here. Good for 5 minutes, once.
-- - method 'recovery' / 'invite': /api/auth/confirm just opened a password
--   reset (or team invite) email link, which proves the inbox. Found by the
--   session the link opened, never by a token. Good for 30 minutes, once,
--   for setting the password only; a 'recovery' one also removes the
--   account's passkeys, since it is the "forgot my password" path.
--
-- The JWT cannot tell these sessions apart: every email link, computer
-- sign-in and passkey sign-in is redeemed with verifyOtp and carries the
-- same amr "otp". So the proof is this row, tied to the auth server's
-- session id (the token's session_id claim).
--
-- A proof belongs to a person (auth.users), not to a shop: like
-- user_passkeys, it has user_id and no tenant_id. Service role only: RLS on,
-- no policies, nothing granted to the browser roles.

create table public.auth_step_up_proofs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    session_id uuid not null,
    method text not null check (method in ('password', 'passkey', 'recovery', 'invite')),
    token_hash text,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    used_at timestamptz,
    -- A proof the browser holds has a token; an email link's is found by its session.
    constraint auth_step_up_proofs_token_by_method check ((method in ('password', 'passkey')) = (token_hash is not null)),
    constraint auth_step_up_proofs_expiry check (expires_at > created_at)
);

create unique index auth_step_up_proofs_token_hash_key on public.auth_step_up_proofs (token_hash) where token_hash is not null;
create index auth_step_up_proofs_session_idx on public.auth_step_up_proofs (user_id, session_id);
create index auth_step_up_proofs_expires_at_idx on public.auth_step_up_proofs (expires_at);

alter table public.auth_step_up_proofs enable row level security;

revoke all on public.auth_step_up_proofs from public, anon, authenticated;
grant all on public.auth_step_up_proofs to service_role;

-- One-time permission for the auth server to store a new password hash for
-- this account, written by the app's server just before it asks for the
-- change (/api/auth/password once its proof is spent, the staff console's
-- password reset). 20261129190410 adds the triggers on auth.users that spend
-- one per change and refuse a new password without it; until then nothing
-- reads these rows, and the writers delete what a change did not use.
-- session_id: the auth server session the change must come from, which must
-- still be there when it commits (/api/auth/password writes the session it
-- verified). Null for the staff console's reset, which must end every
-- session of the account instead.
create table public.auth_password_writes (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    session_id uuid,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default (now() + interval '60 seconds'),
    constraint auth_password_writes_window check (expires_at > created_at and expires_at <= created_at + interval '60 seconds')
);

create index auth_password_writes_user_idx on public.auth_password_writes (user_id, expires_at);

alter table public.auth_password_writes enable row level security;

revoke all on public.auth_password_writes from public, anon, authenticated;
grant all on public.auth_password_writes to service_role;

-- One-time permission to link a sign-in (Google) whose email is not the
-- account's own, written by /api/auth/link-google once the owner proved it
-- is them, just before the browser goes to Google. 10 minutes: the OAuth
-- round trip. 20261129190420 adds the trigger on auth.identities that spends
-- it and refuses such a link without it; until then nothing reads these rows.
create table public.auth_identity_links (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default (now() + interval '10 minutes'),
    constraint auth_identity_links_window check (expires_at > created_at and expires_at <= created_at + interval '10 minutes')
);

create index auth_identity_links_user_idx on public.auth_identity_links (user_id, expires_at);

alter table public.auth_identity_links enable row level security;

revoke all on public.auth_identity_links from public, anon, authenticated;
grant all on public.auth_identity_links to service_role;

-- A passkey can now also answer "prove it is you" for a signed-in user.
-- Only widens what is allowed: every row the deployed code writes still fits.
alter table public.passkey_challenges drop constraint passkey_challenges_purpose_check;
alter table public.passkey_challenges
    add constraint passkey_challenges_purpose_check check (purpose in ('register', 'signin', 'step_up'));
alter table public.passkey_challenges
    add constraint passkey_challenges_step_up_has_user check (purpose <> 'step_up' or user_id is not null);

-- Whether the account has a password at all (Google-only and invited
-- accounts may not), so the page asks for the proof the account can give.
-- Reads one flag of auth.users and never the hash itself.
create or replace function public.auth_user_has_password(p_user_id uuid)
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
           and coalesce(u.encrypted_password, '') <> ''
    );
$$;

revoke all on function public.auth_user_has_password(uuid) from public, anon, authenticated;
grant execute on function public.auth_user_has_password(uuid) to service_role;
