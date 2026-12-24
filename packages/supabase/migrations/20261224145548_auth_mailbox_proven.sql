-- Who may take a team invite sent to an email (security audit, 24 Dec 2026, S-1).
--
-- A shop admin can make a login for any email, already confirmed and with a
-- password the admin chose (/api/auth/create-user). When another shop later
-- invited that same email, the person's first click on the invite joined the
-- account to that shop, while the first admin still held its password. So an
-- invite is taken only by an account whose password nobody but the mailbox's
-- owner can know; any other one sets a new password first, on the invite
-- link's own page (lib/team-provisioning.ts).

-- Whether nobody but the mailbox's owner can know this account's password:
-- it has none (Google only), the owner set one through a link sent to this
-- same address (app_metadata.mailbox_proven, written by /api/auth/password),
-- or the owner signed up alone and opened the confirmation email. Not when the
-- sign-up page moved the account to another address first (lib/signup-fix.ts):
-- the link mailed to the old one may be what confirmed it.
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
                    and u.raw_app_meta_data ->> 'signup_email_moved' is null))
    );
$$;

-- Whether an invite link, not opened yet, belongs to an account with no
-- password. Asked before the link is used: opening it stores a random one.
create or replace function public.auth_invite_link_is_fresh(p_token_hash text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select p_token_hash <> '' and exists (
        select 1
          from auth.users u
         where u.confirmation_token = p_token_hash
           and u.invited_at is not null
           and coalesce(u.encrypted_password, '') = ''
    );
$$;

revoke all on function public.auth_mailbox_proven(uuid) from public, anon, authenticated;
revoke all on function public.auth_invite_link_is_fresh(text) from public, anon, authenticated;
grant execute on function public.auth_mailbox_proven(uuid) to service_role;
grant execute on function public.auth_invite_link_is_fresh(text) to service_role;
