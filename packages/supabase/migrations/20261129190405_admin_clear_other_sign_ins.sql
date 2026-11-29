-- APPLY BEFORE DEPLOYING sec/auth (staff console): it only adds a function,
-- which the deployed code does not call yet.
--
-- Fermi: a store login promoted to the staff console keeps no way in that
-- someone else may have set up (security audit 29 Nov 2026, A-03, review
-- round 4).
--
-- The staff console's Add employee can promote an existing store login. It
-- sets a new password first (the auth server ends every session with it),
-- but the login's passkeys and any Google or phone sign-in linked to it
-- stayed: whoever added them could still open the account, now a staff one.
-- This removes them, the way a forgot-password reset removes the passkeys:
-- every passkey of the account, and every identity but its email one (the
-- account's email and its new password stay its way in). The auth server
-- has no admin endpoint to unlink an identity, hence the function; it runs
-- for the service role only (apps/admin/app/api/admin-users).
-- users.phone is left as it is: no account has one (29 Nov 2026), and
-- 20261129190420 refuses a new one.

create or replace function public.admin_clear_other_sign_ins(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    passkeys integer;
    identities integer;
begin
    delete from public.user_passkeys p where p.user_id = p_user_id;
    get diagnostics passkeys = row_count;
    delete from auth.identities i where i.user_id = p_user_id and i.provider <> 'email';
    get diagnostics identities = row_count;
    return jsonb_build_object('passkeys', passkeys, 'identities', identities);
end;
$$;

revoke all on function public.admin_clear_other_sign_ins(uuid) from public, anon, authenticated;
grant execute on function public.admin_clear_other_sign_ins(uuid) to service_role;
