-- Fermi: making a member a store admin needs the app's server (security
-- review round 3, R3-01). Table only; the rule that reads it is
-- 20261130100399, applied after the deploy.
--
-- A stolen session (a phished computer sign-in) could promote a member, or
-- the thief's own second account, to admin: the browser changed the role with
-- a plain UPDATE of tenant_members, allowed by the tenant_admin_update_members
-- policy to any admin of the shop. That admin then kept the shop after the
-- owner reset the password and signed out everywhere. Now the role goes
-- through POST /api/team/member-role, which asks the admin to prove it is
-- them (a step-up proof, lib/auth/step-up.ts) before it makes anyone admin,
-- and then writes one row here: this shop, this member, this admin, for 60
-- seconds. The role change itself still runs as the admin (so RLS, the
-- tenant_members guard and the bell's "who did it" stay as they are), and
-- 20261130100399 lets an authenticated session set role 'admin' only by
-- spending such a row.
--
-- Backward compatible: nothing reads the table until 20261130100399, and the
-- code on main never writes it. Service role only: RLS on, no policies,
-- nothing granted to the browser roles.

create table if not exists public.team_admin_grants (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenants (id) on delete cascade,
    -- The member being made admin.
    user_id uuid not null references public.user_profiles (id) on delete cascade,
    -- The admin whose proof was spent; only their own session can use the row.
    granted_by uuid not null references public.user_profiles (id) on delete cascade,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default now() + interval '60 seconds',
    constraint team_admin_grants_expiry check (expires_at > created_at),
    constraint team_admin_grants_not_self check (user_id <> granted_by)
);

create index if not exists team_admin_grants_lookup_idx on public.team_admin_grants (tenant_id, user_id, granted_by);
create index if not exists team_admin_grants_expires_at_idx on public.team_admin_grants (expires_at);
create index if not exists team_admin_grants_user_id_idx on public.team_admin_grants (user_id);
create index if not exists team_admin_grants_granted_by_idx on public.team_admin_grants (granted_by);

alter table public.team_admin_grants enable row level security;

revoke all on public.team_admin_grants from public, anon, authenticated;
grant all on public.team_admin_grants to service_role;
