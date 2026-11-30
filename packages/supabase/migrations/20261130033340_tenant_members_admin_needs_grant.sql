-- APPLY AFTER DEPLOYING r4/auth (platform), never before: the code on main
-- changes a member's role with a plain browser UPDATE of tenant_members, and
-- with this trigger in place its "make admin" would be refused. Needs
-- 20261130031221_team_admin_grants.sql first.
--
-- EMERGENCY (making someone admin fails for every shop): run
--   drop trigger if exists tenant_members_admin_needs_grant on public.tenant_members;
-- in the SQL editor. Roles then change as before this file; put the trigger
-- back by running this file again once the cause is fixed.
--
-- Fermi: a signed-in session cannot make a member a store admin on its own
-- (security review round 3, R3-01). The tenant_admin_update_members policy
-- lets any admin of a shop change another member's row, so a stolen session
-- (a phished computer sign-in) could promote the thief's own second account,
-- which then kept the shop after the owner reset the password. Now an
-- authenticated (or anon) session may set role 'admin' on a member who is
-- not admin yet only by spending a team_admin_grants row that the app's
-- server wrote moments ago for this shop, this member and this admin:
-- POST /api/team/member-role writes it once the admin has proved it is them
-- (a step-up proof or a password sign-in moments ago, lib/auth/step-up.ts),
-- then makes the change as the admin, so RLS, the tenant_members guard and
-- the bell's "who did it" (log_team_notification) are as before.
--
-- Not affected: every other change of a member (another role, the status,
-- removal), a member who is already admin, and the server's own writes with
-- the service role (accept_team_invite, /api/team/invite bringing a removed
-- member back, /api/auth/create-user, the staff console), which make their
-- own proof checks. A session with no JWT role at all is the database's own
-- (migrations, the SQL editor, cron): the browser roles always carry one, the
-- same rule as tenant_members_guard_self_change.

create or replace function public.tenant_members_admin_needs_grant()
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
    if new.role is distinct from 'admin' then
        return new;
    end if;
    if tg_op = 'UPDATE' and old.role = 'admin' then
        return new;
    end if;

    select g.id into v_grant
      from public.team_admin_grants g
     where g.tenant_id = new.tenant_id
       and g.user_id = new.user_id
       and g.granted_by = auth.uid()
       and g.expires_at > now()
     order by g.created_at
     limit 1
       for update skip locked;
    if v_grant is null then
        raise exception 'making a member a store admin needs the app to check it is you first'
            using errcode = '42501', hint = 'ADMIN_NEEDS_STEP_UP';
    end if;
    delete from public.team_admin_grants where id = v_grant;
    return new;
end;
$$;

revoke all on function public.tenant_members_admin_needs_grant() from public, anon, authenticated;

drop trigger if exists tenant_members_admin_needs_grant on public.tenant_members;
create trigger tenant_members_admin_needs_grant
    before insert or update of role on public.tenant_members
    for each row execute function public.tenant_members_admin_needs_grant();
