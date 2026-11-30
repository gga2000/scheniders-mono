-- Fermi: the admins a shop's own members made admin lately, for the page
-- after a password reset (security review round 3, R3-01).
--
-- After the owner resets the password, /api/team/recent-admins lists the
-- admins added in the last 30 days, each with Remove, so a thief's admin
-- does not keep the shop. A promotion's date lives only in the bell's
-- "role changed to admin" line, which log_team_notification writes for every
-- role change. App code never selects the notifications table directly (the
-- feed goes through notification_feed, guarded by
-- apps/platform/lib/order-notifications-access.test.ts), so the route reads
-- those lines through this function: only the shop, the member and the time,
-- never the line's other fields.
--
-- Server only: the route calls it with the service role, after checking the
-- caller is an active admin of every shop it names. Nothing is granted to
-- the browser roles. Backward compatible: nothing on main calls it.

create or replace function public.team_recent_admin_promotions(p_tenant_ids uuid[], p_since timestamptz)
returns table (tenant_id uuid, user_id uuid, promoted_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
    if auth.role() is distinct from 'service_role' then
        raise exception 'team_recent_admin_promotions is for the app server only' using errcode = '42501';
    end if;

    return query
    select n.tenant_id, n.entity_id, n.created_at
    from public.notifications n
    where n.tenant_id = any (p_tenant_ids)
      and n.type = 'team.role_changed'
      and n.payload ->> 'new_role' = 'admin'
      and n.entity_id is not null
      and n.created_at >= p_since;
end;
$$;

revoke all on function public.team_recent_admin_promotions(uuid[], timestamptz) from public, anon, authenticated;
grant execute on function public.team_recent_admin_promotions(uuid[], timestamptz) to service_role;
