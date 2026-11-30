-- Behaviour test for "a signed-in session cannot make a store admin on its
-- own" (security review round 3, R3-01): 20261130031221_team_admin_grants.sql,
-- 20261130033340_tenant_members_admin_needs_grant.sql and the newest
-- definition of tenant_members_admin_needs_grant (run.sh). Every check raises
-- on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   an authenticated or anon session sets role 'admin' on a member who is not
--   admin yet (UPDATE or INSERT) only by spending a live team_admin_grants
--   row for that shop, that member and that admin; the row goes with it, so
--   it works once; another admin's row, another member's, another shop's or
--   one run out does not count;
--   everything else stays as it was: another role, the status of a member
--   who is not an active admin, an UPDATE that lists role but leaves an
--   admin an admin;
--   taking an active admin's access away (a role other than admin, or a
--   status other than active: remove_team_member) is the mirror rule,
--   R4-AUTH-03: only by spending a live grant for that shop, that admin
--   and the acting admin, once; a suspended admin brought back with another
--   role is not asked;
--   the service role and a session with no JWT role (the database's own)
--   are not asked;
--   team_admin_grants is the service role's alone (RLS on, no policies,
--   nothing for anon or authenticated) and never names an admin granting
--   themselves.

\set ON_ERROR_STOP 1

INSERT INTO public.tenants (id, business_name) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Shop A'),
  ('10000000-0000-4000-8000-000000000002', 'Shop B');
INSERT INTO public.user_profiles (id, email) VALUES
  ('20000000-0000-4000-8000-000000000001', 'owner@a.iq'),
  ('20000000-0000-4000-8000-000000000002', 'sara@a.iq'),
  ('20000000-0000-4000-8000-000000000003', 'omar@a.iq'),
  ('20000000-0000-4000-8000-000000000004', 'other-admin@a.iq'),
  ('20000000-0000-4000-8000-000000000005', 'new@a.iq');
INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'admin'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 'employee'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 'viewer'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', 'admin'),
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'admin'),
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'employee');

CREATE FUNCTION pg_temp.promote(p_tenant uuid, p_user uuid) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    UPDATE public.tenant_members SET role = 'admin' WHERE tenant_id = p_tenant AND user_id = p_user;
    RETURN true;
EXCEPTION WHEN insufficient_privilege THEN
    RETURN false;
END;
$$;

CREATE FUNCTION pg_temp.demote(p_tenant uuid, p_user uuid) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    UPDATE public.tenant_members SET role = 'employee' WHERE tenant_id = p_tenant AND user_id = p_user;
    RETURN true;
EXCEPTION WHEN insufficient_privilege THEN
    RETURN false;
END;
$$;

CREATE FUNCTION pg_temp.suspend(p_tenant uuid, p_user uuid) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    UPDATE public.tenant_members SET status = 'suspended' WHERE tenant_id = p_tenant AND user_id = p_user;
    RETURN true;
EXCEPTION WHEN insufficient_privilege THEN
    RETURN false;
END;
$$;

DO $t$
DECLARE
    shop_a constant uuid := '10000000-0000-4000-8000-000000000001';
    shop_b constant uuid := '10000000-0000-4000-8000-000000000002';
    owner constant uuid := '20000000-0000-4000-8000-000000000001';
    sara constant uuid := '20000000-0000-4000-8000-000000000002';
    omar constant uuid := '20000000-0000-4000-8000-000000000003';
    other_admin constant uuid := '20000000-0000-4000-8000-000000000004';
    newbie constant uuid := '20000000-0000-4000-8000-000000000005';
    refused boolean;
    n integer;
BEGIN
    -- The owner's session, signed in in the browser.
    PERFORM set_config('test.role', 'authenticated', false);
    PERFORM set_config('test.uid', owner::text, false);

    IF pg_temp.promote(shop_a, sara) THEN RAISE EXCEPTION 'a session made an admin with no grant'; END IF;
    IF (SELECT role FROM public.tenant_members WHERE tenant_id = shop_a AND user_id = sara) <> 'employee' THEN
        RAISE EXCEPTION 'the refused promotion was stored';
    END IF;

    -- The server's grant for this shop, this member, this admin.
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_a, sara, owner);
    IF NOT pg_temp.promote(shop_a, sara) THEN RAISE EXCEPTION 'a live grant did not let the admin promote'; END IF;
    SELECT count(*) INTO n FROM public.team_admin_grants;
    IF n <> 0 THEN RAISE EXCEPTION 'the grant was not spent'; END IF;

    -- Once: back to employee takes its own grant (R4-AUTH-03), and admin again needs a new one.
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_a, sara, owner);
    UPDATE public.tenant_members SET role = 'employee' WHERE tenant_id = shop_a AND user_id = sara;
    IF pg_temp.promote(shop_a, sara) THEN RAISE EXCEPTION 'a spent grant worked twice'; END IF;

    -- Another admin's grant, another member's, another shop's, one run out.
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_a, sara, other_admin);
    IF pg_temp.promote(shop_a, sara) THEN RAISE EXCEPTION 'another admin''s grant counted'; END IF;
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_a, omar, owner);
    IF pg_temp.promote(shop_a, sara) THEN RAISE EXCEPTION 'a grant for another member counted'; END IF;
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_b, sara, owner);
    IF pg_temp.promote(shop_a, sara) THEN RAISE EXCEPTION 'a grant for another shop counted'; END IF;
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by, created_at, expires_at)
    VALUES (shop_a, sara, owner, now() - interval '2 minutes', now() - interval '1 minute');
    IF pg_temp.promote(shop_a, sara) THEN RAISE EXCEPTION 'a grant that ran out counted'; END IF;
    SELECT count(*) INTO n FROM public.team_admin_grants;
    IF n <> 4 THEN RAISE EXCEPTION 'a refused promotion spent a grant (% left)', n; END IF;
    DELETE FROM public.team_admin_grants;

    -- Every other change is as before.
    UPDATE public.tenant_members SET role = 'viewer' WHERE tenant_id = shop_a AND user_id = sara;
    UPDATE public.tenant_members SET role = 'admin' WHERE tenant_id = shop_a AND user_id = owner;
    UPDATE public.tenant_members SET joined_at = now() WHERE tenant_id = shop_a AND user_id = omar;
    UPDATE public.tenant_members SET status = 'suspended' WHERE tenant_id = shop_a AND user_id = omar;
    UPDATE public.tenant_members SET status = 'active', role = 'employee' WHERE tenant_id = shop_a AND user_id = omar;

    -- Taking an active admin's access away (R4-AUTH-03).
    IF pg_temp.demote(shop_a, other_admin) THEN RAISE EXCEPTION 'a session demoted an admin with no grant'; END IF;
    IF pg_temp.suspend(shop_a, other_admin) THEN RAISE EXCEPTION 'a session removed an admin with no grant'; END IF;
    IF (SELECT role || status::text FROM public.tenant_members WHERE tenant_id = shop_a AND user_id = other_admin) <> 'adminactive' THEN
        RAISE EXCEPTION 'a refused change was stored';
    END IF;
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_a, other_admin, owner);
    IF NOT pg_temp.demote(shop_a, other_admin) THEN RAISE EXCEPTION 'a live grant did not let the admin demote'; END IF;
    SELECT count(*) INTO n FROM public.team_admin_grants;
    IF n <> 0 THEN RAISE EXCEPTION 'the demotion did not spend its grant'; END IF;
    -- Back to admin takes the promotion grant; then removal takes its own, once.
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_a, other_admin, owner);
    IF NOT pg_temp.promote(shop_a, other_admin) THEN RAISE EXCEPTION 'could not make the admin an admin again'; END IF;
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_a, other_admin, owner);
    IF NOT pg_temp.suspend(shop_a, other_admin) THEN RAISE EXCEPTION 'a live grant did not let the admin remove'; END IF;
    -- A suspended admin is not an active admin: no grant for what follows.
    UPDATE public.tenant_members SET role = 'viewer' WHERE tenant_id = shop_a AND user_id = other_admin;
    -- Another admin's grant, another admin's, another shop's, one run out do not count for a removal.
    UPDATE public.tenant_members SET status = 'active', role = 'employee' WHERE tenant_id = shop_a AND user_id = other_admin;
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_a, owner, other_admin);
    INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_b, sara, owner);
    IF pg_temp.demote(shop_a, owner) THEN RAISE EXCEPTION 'a grant for a different admin counted'; END IF;
    DELETE FROM public.team_admin_grants;

    -- A new membership as admin from the browser, too.
    BEGIN
        INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES (shop_a, newbie, 'admin');
        refused := false;
    EXCEPTION WHEN insufficient_privilege THEN
        refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'a session added an admin with no grant'; END IF;
    INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES (shop_a, newbie, 'employee');

    -- An anon session is held to the same rule.
    PERFORM set_config('test.role', 'anon', false);
    IF pg_temp.promote(shop_a, omar) THEN RAISE EXCEPTION 'an anon session made an admin'; END IF;

    -- The server (service role) and the database itself are not asked.
    PERFORM set_config('test.role', 'service_role', false);
    PERFORM set_config('test.uid', '', false);
    IF NOT pg_temp.promote(shop_a, omar) THEN RAISE EXCEPTION 'the service role was refused'; END IF;
    PERFORM set_config('test.role', '', false);
    IF NOT pg_temp.promote(shop_b, sara) THEN RAISE EXCEPTION 'a session with no JWT role was refused'; END IF;
    INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES (shop_b, newbie, 'admin');

    -- The grants are the service role's alone.
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.team_admin_grants'::regclass) THEN RAISE EXCEPTION 'RLS is off on team_admin_grants'; END IF;
    IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'team_admin_grants') <> 0 THEN RAISE EXCEPTION 'team_admin_grants has a policy'; END IF;
    IF has_table_privilege('anon', 'public.team_admin_grants', 'SELECT')
       OR has_table_privilege('authenticated', 'public.team_admin_grants', 'SELECT')
       OR has_table_privilege('authenticated', 'public.team_admin_grants', 'INSERT')
       OR has_table_privilege('authenticated', 'public.team_admin_grants', 'DELETE') THEN
        RAISE EXCEPTION 'a browser role reaches team_admin_grants';
    END IF;
    IF NOT has_table_privilege('service_role', 'public.team_admin_grants', 'INSERT') THEN RAISE EXCEPTION 'the service role cannot write grants'; END IF;
    IF has_function_privilege('authenticated', 'public.tenant_members_admin_needs_grant()', 'EXECUTE') THEN
        RAISE EXCEPTION 'authenticated may call the trigger function';
    END IF;

    BEGIN
        INSERT INTO public.team_admin_grants (tenant_id, user_id, granted_by) VALUES (shop_a, owner, owner);
        refused := false;
    EXCEPTION WHEN check_violation THEN
        refused := true;
    END;
    IF NOT refused THEN RAISE EXCEPTION 'an admin granted themselves'; END IF;
END;
$t$;
