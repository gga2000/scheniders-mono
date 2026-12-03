-- Fermi: a new merchant fixes a mistyped email on the sign-up page
-- (/api/auth/signup/fix). The account already exists, unconfirmed, so the
-- app moves it to the right address with the admin API. That API has no
-- duplicate check of its own on an update (adminUserUpdate, auth server
-- source read 3 Dec 2026): a taken address fails as a bare database error.
-- This answers the question first, so the merchant is told the address
-- already has an account.
--
-- Server only: it says whether any account holds an address, which nobody
-- outside the service role may ask.

create or replace function public.auth_email_in_use(p_email text, p_except_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
          from auth.users u
         where lower(u.email) = lower(btrim(p_email))
           and u.id <> p_except_user_id
    );
$$;

revoke all on function public.auth_email_in_use(text, uuid) from public, anon, authenticated;
grant execute on function public.auth_email_in_use(text, uuid) to service_role;
