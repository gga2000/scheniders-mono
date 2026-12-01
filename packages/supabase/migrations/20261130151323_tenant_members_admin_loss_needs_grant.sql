-- APPLY AFTER DEPLOYING r5/step-up-admin-loss (platform), never before: the
-- code on main demotes an admin with a plain browser UPDATE of tenant_members
-- and removes a member with the browser's remove_team_member call, and with
-- this trigger in place both would be refused. Needs
-- 20261130031221_team_admin_grants.sql first.
--
-- EMERGENCY (removing or demoting an admin fails for every shop): run
--   drop trigger if exists tenant_members_admin_loss_needs_grant on public.tenant_members;
-- in the SQL editor. Admins then change as before this file; put the trigger
-- back by running this file again once the cause is fixed.
--
-- Fermi: a signed-in session cannot take an active admin's access away on
-- its own (security review round 4, R4-AUTH-03). The mirror of
-- 20261130033340: a stolen session (a phished computer sign-in) could remove
-- or demote the owner's other admins to lock the shop's real owners out. An
-- authenticated (or anon) session may now set an active admin's role to
-- something else, or take an active admin out of the shop (status no longer
-- active, which is what remove_team_member does), only by spending a
-- team_admin_grants row that the app's server wrote moments ago for this
-- shop, this admin and the acting admin: POST /api/team/member-role and
-- POST /api/team/remove-member write it once the acting admin has proved it
-- is them (lib/auth/step-up.ts), then make the change as that admin.
--
-- Not affected: a member who is not an active admin (a suspended admin
-- brought back with another role by accept_team_invite included), making
-- someone admin (20261130033340 asks for its own grant), and the server's own
-- writes with the service role (the staff console). A session with no JWT
-- role at all is the database's own (migrations, the SQL editor, cron).

create or replace function public.tenant_members_admin_loss_needs_grant()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_grant uuid;
begin
    if coalesce(auth.role(), '') not in ('authenticated', 'anon') then
        return new;
    end if;
    if old.role is distinct from 'admin' or old.status is distinct from 'active' then
        return new;
    end if;
    if new.role = 'admin' and new.status = 'active' then
        return new;
    end if;

    select g.id into v_grant
      from public.team_admin_grants g
     where g.tenant_id = old.tenant_id
       and g.user_id = old.user_id
       and g.granted_by = auth.uid()
       and g.expires_at > now()
     order by g.created_at
     limit 1
       for update skip locked;
    if v_grant is null then
        raise exception 'removing or demoting a store admin needs the app to check it is you first'
            using errcode = '42501', hint = 'ADMIN_NEEDS_STEP_UP';
    end if;
    delete from public.team_admin_grants where id = v_grant;
    return new;
end;
$$;

revoke all on function public.tenant_members_admin_loss_needs_grant() from public, anon, authenticated;

drop trigger if exists tenant_members_admin_loss_needs_grant on public.tenant_members;
create trigger tenant_members_admin_loss_needs_grant
    before update of role, status on public.tenant_members
    for each row execute function public.tenant_members_admin_loss_needs_grant();
