-- Security week (29 Nov), B-03: one form of the service-role check everywhere.
--
-- 48 functions refused a caller with
--     coalesce(auth.role(), 'service_role') <> 'service_role'
-- A session with no JWT at all has no role (auth.role() is NULL), and the
-- coalesce turned that NULL into 'service_role', so such a session passed as
-- our server. PostgREST always sets a role, so this was not reachable through
-- the API, but a direct database connection by any other login role passed.
-- The newer functions use auth.role() IS DISTINCT FROM 'service_role', which
-- refuses it. Now every function does. get_abandoned_cart_recovery also had
-- the same gap the other way round (coalesce(...) = 'service_role' to show
-- money): it now needs the service role too.
--
-- These functions now need a service-role claim. A caller with no JWT (the
-- SQL editor, psql, a pg_cron job) is refused with 42501. A runbook that
-- calls one from the SQL editor must set the claim first, in the same
-- transaction:
--     SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
-- Checked live (29 Nov) before the change: no pg_cron job and no trigger
-- reaches any of these 48 functions. The seed script
-- (packages/supabase/seed-automation.sql, not scheduled in production) sets
-- the claim itself before it charges a wallet. Two are trigger functions:
--   activity_logs_stamp_time  a row written with no JWT now gets the server
--                             time too (as every API write already did);
--   tenants_is_demo_guard     a session with no JWT can no longer mark the
--                             demo store (the console does it as the service
--                             role).
--
-- How: the repo text is the source of truth. Each function is stated in full
-- below (CREATE OR REPLACE), so the newest definition in the migrations is
-- the strict one and a later migration that copies a body from the repo
-- copies the strict check. Each body is the live one (pg_get_functiondef on
-- 29 Nov) with only that condition replaced; six of them (get_abandoned_cart_
-- recovery, get_order_duplicate_flags, merge_orders_atomic, process_return,
-- search_orders_v2, undo_return) had drifted from their newest repo copy, so
-- their live text is what is stated here. Before anything changes, the first
-- block checks each function's whole definition, md5(pg_get_functiondef):
-- body, arguments and defaults, SECURITY DEFINER or INVOKER, search_path,
-- volatility, STRICT and COST. It must be the definition this file was written
-- from, or already the one it writes, and the grants must be the ones live had
-- (29 Nov). If any differs, it raises and, as the migration runs as one
-- transaction, nothing changes; a function changed or re-granted since is
-- never overwritten blind. CREATE OR REPLACE keeps each owner and comment;
-- the grants are stated again as live has them.
--
-- A database built from scratch from these migrations (a branch, a local
-- reset) stops at that first block: its six drifted functions are their
-- older repo text, not live's, and its grants may differ. That is the safe
-- way to fail; such a database needs those functions loaded from live (or
-- the values in the block changed) before this file runs.
--
-- Not changed here:
--   create_storefront_order, link_prime_request  other security-week
--       packages rebuild these functions with the strict check
--       (20261129190300 and 20261129190200, both applied before this file),
--       so the closing check below covers them too.
--   create_order_atomic, mask_order_margin  use "= 'service_role'" to mean
--       "our server", and the promote-abandoned-carts pg_cron job (no JWT)
--       relies on it. Changing them needs that job to run as the service role
--       first (see the security-week report).
--
-- apps/admin/lib/migration-service-role-check.test.ts fails if a migration
-- from this one on brings the old form back.

DO $before$
DECLARE
    _want record;
    _def text;
    _acl text;
    _wrong text[] := '{}';
BEGIN
    FOR _want IN
        SELECT * FROM (VALUES
        ('public.accept_team_invite(uuid,uuid,text,text)', '06011ff912e070fdccf0e34034410622', '77e6dbd9b54f28973c764a9fa4741e04', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.activity_logs_stamp_time()', '0e130414aeb144e3a97eba53c1c12d37', 'c1c490ddec074f6e4a4d49e034761688', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_add_lock_orders(uuid,integer,text,uuid,text,boolean)', '226f21e1bbde79f2213acfa8ae72fa74', 'd7d26758d9e333208506dc39f9b1bbe3', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_add_lock_orders_once(uuid,uuid,integer,text,uuid,text,boolean)', 'cfc91a7aafa84e5b3ef67fc2af8a1a8f', '9be3f952e8c00e5b41424f2703190356', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_build_prospect_store(uuid,text,text,jsonb,uuid,text,text,text,uuid,text)', '55916e0c296ab92eb17a23618b53bf6e', 'ec8a84234dfd8d723bbb5330c2ae3133', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_change_leads(uuid[],lead_status,boolean,uuid,boolean,uuid,text,boolean)', '4fcc66f655d600645aa5b460e12f8f6d', '44e32339ff67019c844a88a7b4d926bd', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_convert_trial(uuid,integer,text,uuid,text)', '488d17a0f6d2434c5d84d24ac6b337d5', '9ba479f8ed04f4fce2254c66572eabb1', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_convert_trial_once(uuid,uuid,integer,text,uuid,text)', 'd94f9c6b2c9751c321993a58c470d5b4', 'ce8649f34aab34cca2a6b3f07b8959a3', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_custom_whatsapp_template_step(uuid,text,uuid,text,text)', '97b47d33748b21a5d10c62a122ba1bd4', '28203ffbcc88994fd973573986637fe8', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_edit_lead(uuid,jsonb,uuid,text,jsonb)', '7ecd7c65293b04acea765116665fdc47', 'a3abfdae33c25759511b386290efd972', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_extend_subscription(uuid,integer,text,uuid,text)', '6b654519ed342bb81370b640a821e129', 'f805183752464fbef2dbf8911246ca9f', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_extend_subscription_once(uuid,uuid,integer,text,uuid,text)', 'bdc517c0549977b8b0731782623a229c', 'e09e001719f62bf3708fd928adfd7edb', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_extend_trial(uuid,integer,text,uuid,text,text)', '62401d9c371c7d1df6205d18f23f3d5c', '2698dfcf67c5b5856ba049b0a9da48be', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_extend_trial_once(uuid,uuid,integer,text,uuid,text,text)', '5b681632977e5b861f1d44d9796ebe50', '0449209382475954c30fb8c9001d2da8', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_force_unlock(uuid,integer,text,uuid,text)', 'aab319d49f5bb83c6a70b6fa297ea6ab', '05367131d96e3fe4d7ac387ee2c98764', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_force_unlock_once(uuid,uuid,integer,text,uuid,text)', '975a4c2a281c40e22c0bc1d159767e20', '4bfe087359cf752a8a7a90d8112f254e', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_money_check(timestamp with time zone)', '9836d37d07954944d816cb236803ce2b', '1890299462ddcd82e3573af8a9f9e6f9', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_save_lead(uuid,lead_status,boolean,uuid,jsonb,jsonb,uuid,text)', '51b42d357f89c1d7a6c1a74ed3244fe8', '8bdb558ef85da8f4c7daf776c3506e35', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_topup_queue()', '043ddb4ccf555000faeaf12122cdaf26', '5bdf68e002a2fde545ee5ead007d3c16', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_topup_wallet(uuid,numeric,text,uuid,text,text)', '7ced63c935b7147f74c59502a27ec2af', '4bee942593f2af1d3071618c459d4500', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_trial_check_decide(uuid,text,text,integer,uuid,text)', '0a057ef18ba2d2df1de03347e1e5e45e', 'a4144f41d01bd938a7e3c546ebb0f269', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_trial_check_decide_once(uuid,uuid,text,text,integer,uuid,text,timestamp with time zone)', '2602b5e1971afc55dd0b89e2e3aee7e7', '41a758a999e3ae8f90cb527e4fdd42d7', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_whatsapp_pause(uuid,boolean,uuid)', 'c671377b7d269aca8e083da86ecdbaec', 'd4024bf5e75d0667118c5fb238eaf4db', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_whatsapp_report(date)', '6f431d70bfd40e5ddf2373740c9fb791', 'fe2ab014d33c7311dd7cddc08e29b16e', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.charge_wallet_atomic(uuid,numeric,text,text)', '54e856d4ecedb489047a6520b696e127', '837679640199a903da5ffc06ff0578b1', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.close_unopened_qi_payment(uuid,text)', '6d968a158552c91494f7006b19c28400', 'adf87120f276026c35bd70b5f0028b91', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.create_after_sale_order(uuid,uuid,text,jsonb,jsonb,integer,boolean,text,text,text,uuid)', '6725c1ca08bd54ad02ebf2d327f6797d', '4d603c67b9603008635e7e491dee9833', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.decide_wallet_topup_request(uuid,boolean,uuid,integer,text,boolean)', '70dda00a13713403566e22b10661aa08', '4cda4617fe3c9a53eef8f348f924d8c4', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.get_customer_order_counts(uuid,text[])', '5e2db70d6185ec9409d872599adb9706', 'a53e20ee49d1c6f4c997f5f92b3db55c', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.get_order_duplicate_flags(uuid,uuid[])', 'a73d3572404646b0b7b967eded5ebe7a', '1b86a41ab0f2988e42182acf61150c89', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.get_orders_aggregates(uuid,date,date,text,text,text,text,boolean,text)', '697bce6455197ee210c7542a2c7cace6', '8d366c56f215c0a1d0f3ecfdc74afa4e', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.merge_orders_atomic(uuid,uuid,uuid,text)', '591145a1ceb76e73ea7efffc705c3b3a', '958caa262f5568a14596a46a8a5664fa', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.process_return(uuid,uuid,text,text,text,jsonb)', 'd4ce9c1a0b8c5783bac69d4df0368ee3', 'b90424bab607f0e19d6a9b84630fcbbd', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.receive_after_sale_item(uuid,uuid,text,text,text)', '179e2eb54b462aa2f838d87772078f1e', '24c6ba7cf2e94fafa88d5c4ff4b91658', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.renew_subscription_atomic(uuid,timestamp with time zone)', 'af99546f26b71964c7bab818724ee65d', '99c3a51576c6f3b4a5ba3b4da2c723af', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.search_orders_v2(uuid,text,integer)', '66755ffedf05993179579d8e8b8168d6', 'b948a8194fd788c48af5e74ddc166eaf', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.send_renewal_reminders()', 'e81267850bbc56cfa530fd8d5b1a82bf', '82e7ecec6b3a94655799dcdd06371f39', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.settle_qi_payment(uuid,text,text,numeric,numeric,boolean,text,jsonb)', '5fe979ee7c9b269221114b07fcd03c0e', 'efd2c33dbfa6bdb2b59f89fe16f02425', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.split_order_atomic(uuid,jsonb,jsonb,uuid)', '8f419c28411c5b738e812eda8870d18d', 'ab004ca2336f40ce0bbd73999c40528b', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.start_qi_auto_refill(uuid)', 'ea73fccadd83cbaced3e903d6e178b14', 'f1690af9bca2ceb1d18a3ab5041327c4', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.team_seats(uuid)', 'c610680bbdf520e0c07b5fe97faaa9f0', '6d9ff53d221e028dcf20afaa44218682', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.tenants_is_demo_guard()', '0030d86979770d979c5fc0e7e5e0a04a', 'f67345079adfa2082f28f5c43adfc461', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.undo_return(uuid,uuid)', 'b39469a2f9e1b144350e63cf049d7d44', '6c856f966ab853e458fc99a26857f392', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.unmerge_orders_atomic(uuid,uuid)', '31a197074c4c26e56e4bda7380f61938', 'a9f2bd8863b316ab85ba3ac9403f7057', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.unsplit_order_atomic(uuid,uuid)', '87bc990d221eae6b150d5772005a2bfb', '23810b2ebaa60d3cdc7bfe2d2939446d', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}'),
        ('public.whatsapp_send_check(uuid,boolean)', 'f9f144fc568e8a75e12c5f75ac35d4ca', '305e3d4afd33bb8fcfffde63ea4ea678', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.whatsapp_watch()', 'd331fa623f09131c41f7ea78bbde3e93', '185ce73467a4388acdcb84ab20ba152a', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.get_abandoned_cart_recovery(uuid,integer)', 'd4b7845e8c35b6da57b04dbd4dd97c8f', 'c9ac8b8c8afc2599c1db59904d98a79d', '{authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres}')
        ) AS w(fn, live_md5, strict_md5, acl)
    LOOP
        SELECT md5(pg_get_functiondef(p.oid)),
               (SELECT array_agg(a::text ORDER BY a::text COLLATE "C") FROM unnest(p.proacl) a)::text
          INTO _def, _acl
          FROM pg_proc p WHERE p.oid = to_regprocedure(_want.fn);
        IF _def IS NULL OR _def NOT IN (_want.live_md5, _want.strict_md5) OR _acl IS DISTINCT FROM _want.acl THEN
            _wrong := _wrong || format('%s (definition %s, grants %s)', _want.fn, coalesce(_def, 'missing'), coalesce(_acl, 'default'));
        END IF;
    END LOOP;
    IF cardinality(_wrong) > 0 THEN
        RAISE EXCEPTION 'B-03: % function(s) do not match what this migration was written from, so nothing was changed: %',
            cardinality(_wrong), array_to_string(_wrong, ', ');
    END IF;
END;
$before$;

CREATE OR REPLACE FUNCTION public.accept_team_invite(_invite_id uuid, _user_id uuid, _email text, _display_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _invite public.team_invites%ROWTYPE;
    _role text;
    _member_status text;
    _email_clean text := lower(nullif(btrim(_email), ''));
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'accept_team_invite is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _invite_id IS NULL OR _user_id IS NULL THEN
        RAISE EXCEPTION 'invite and user are required' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _invite FROM public.team_invites WHERE id = _invite_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _invite.status = 'accepted' AND _invite.accepted_user_id = _user_id THEN
        RETURN jsonb_build_object('success', true, 'tenant_id', _invite.tenant_id, 'already_member', true);
    END IF;
    IF _invite.status <> 'pending' THEN
        RETURN jsonb_build_object('success', false, 'error', CASE _invite.status WHEN 'accepted' THEN 'used' ELSE 'revoked' END);
    END IF;
    IF _invite.expires_at <= now() THEN
        RETURN jsonb_build_object('success', false, 'error', 'expired');
    END IF;

    _role := CASE WHEN _invite.role IN ('admin', 'employee', 'viewer') THEN _invite.role ELSE 'employee' END;

    -- The profile first: the membership's foreign key points at it.
    IF NOT EXISTS (SELECT 1 FROM public.user_profiles WHERE id = _user_id) THEN
        IF _email_clean IS NULL THEN
            RAISE EXCEPTION 'a new person needs an email for their profile' USING ERRCODE = '22023';
        END IF;
        INSERT INTO public.user_profiles (id, email, display_name, role, is_active, current_tenant_id)
        VALUES (_user_id, _email_clean,
                coalesce(nullif(btrim(_display_name), ''), _invite.display_name, split_part(_email_clean, '@', 1)),
                _role, true, _invite.tenant_id);
    ELSE
        UPDATE public.user_profiles SET current_tenant_id = _invite.tenant_id WHERE id = _user_id;
    END IF;

    -- Accepted before the membership is written, so the seat guard does not
    -- count this invite and the new member twice.
    UPDATE public.team_invites
       SET status = 'accepted', accepted_user_id = _user_id, accepted_at = now(), updated_at = now()
     WHERE id = _invite_id;

    SELECT status::text INTO _member_status
      FROM public.tenant_members
     WHERE tenant_id = _invite.tenant_id AND user_id = _user_id
       FOR UPDATE;
    IF NOT FOUND THEN
        INSERT INTO public.tenant_members (tenant_id, user_id, role, status, joined_at, invited_by, invited_at)
        VALUES (_invite.tenant_id, _user_id, _role, 'active', now(), _invite.invited_by, _invite.created_at);
    ELSIF _member_status <> 'active' THEN
        UPDATE public.tenant_members
           SET status = 'active', role = _role, joined_at = now()
         WHERE tenant_id = _invite.tenant_id AND user_id = _user_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _invite.tenant_id,
        'already_member', coalesce(_member_status = 'active', false));
END;
$function$;
REVOKE ALL ON FUNCTION public.accept_team_invite(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_team_invite(uuid,uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.activity_logs_stamp_time()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        NEW.created_at := now();
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.activity_logs_stamp_time() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activity_logs_stamp_time() TO service_role;

CREATE OR REPLACE FUNCTION public.admin_add_lock_orders(_tenant_id uuid, _orders integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _may_grant_unpaid boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _since timestamptz;
    _lock_reason text;
    _found boolean;
    _lock_since timestamptz;
    _left integer;
    _before integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_add_lock_orders is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _orders IS NULL OR _orders < 1 OR _orders > 1000 THEN
        RAISE EXCEPTION 'orders must be a whole number between 1 and 1000' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    -- The tenant row is what take_lock_order_slot locks, so a checkout taking
    -- a slot and this grant never interleave.
    SELECT t.lock_since, t.lock_orders_left INTO _lock_since, _left
      FROM public.tenants t WHERE t.id = _tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    SELECT l.since, l.reason, true INTO _since, _lock_reason, _found FROM public.tenant_billing_lock(_tenant_id) l;
    IF _found IS NOT TRUE THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_locked');
    END IF;
    -- Room at the end of a trial is support's to give; an unpaid month is not.
    IF _lock_reason = 'unpaid' AND _may_grant_unpaid IS NOT TRUE THEN
        RETURN jsonb_build_object('success', false, 'error', 'unpaid_lock');
    END IF;

    -- The counter belongs to this lock period, or starts at the allowance
    -- (take_lock_order_slot's rule).
    IF _lock_since IS DISTINCT FROM _since OR _left IS NULL THEN
        SELECT coalesce(pl.lock_order_allowance, 0) INTO _left
          FROM public.tenants t
          LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
         WHERE t.id = _tenant_id;
    END IF;
    _before := _left;
    _left := _left + _orders;

    UPDATE public.tenants
       SET lock_since = _since, lock_orders_left = _left
     WHERE id = _tenant_id;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         nullif(btrim(_actor_email), ''),
         CASE WHEN _admin_user_id IS NULL AND nullif(btrim(_actor_email), '') IS NULL THEN 'system' END,
         _tenant_id,
         'add_lock_orders',
         jsonb_build_object(
             'orders', _orders,
             'reason', _why,
             'lock_reason', _lock_reason,
             'lock_since', _since,
             'orders_left_before', _before,
             'orders_left', _left
         ));

    RETURN jsonb_build_object('success', true, 'tenant_id', _tenant_id, 'orders_left', _left);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_add_lock_orders(uuid,integer,text,uuid,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_lock_orders(uuid,integer,text,uuid,text,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_add_lock_orders_once(_request_id uuid, _tenant_id uuid, _orders integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _may_grant_unpaid boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _answer jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_add_lock_orders_once is service-role only' USING ERRCODE = '42501';
    END IF;
    _answer := public.staff_action_seen(_request_id, _tenant_id, 'add_lock_orders');
    IF _answer IS NOT NULL THEN
        RETURN _answer;
    END IF;
    RETURN public.staff_action_keep(
        _request_id, _tenant_id, 'add_lock_orders',
        public.admin_add_lock_orders(_tenant_id, _orders, _reason, _admin_user_id, _actor_email, _may_grant_unpaid)
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_add_lock_orders_once(uuid,uuid,integer,text,uuid,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_lock_orders_once(uuid,uuid,integer,text,uuid,text,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_build_prospect_store(_lead_id uuid, _template text, _primary_color text DEFAULT NULL::text, _products jsonb DEFAULT '[]'::jsonb, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _business_name text DEFAULT NULL::text, _address text DEFAULT NULL::text, _industry_id uuid DEFAULT NULL::uuid, _description text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _now constant timestamptz := now();
    _lead public.leads%ROWTYPE;
    _template_name text := btrim(coalesce(_template, ''));
    _items jsonb := coalesce(_products, '[]'::jsonb);
    _name text;
    _about text := nullif(btrim(coalesce(_description, '')), '');
    _slug_base text;
    _slug text;
    _tenant_id uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_build_prospect_store is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _lead_id IS NULL
       OR _template_name = ''
       OR (_primary_color IS NOT NULL AND _primary_color !~ '^#[0-9a-fA-F]{6}$')
       OR jsonb_typeof(_items) <> 'array'
       OR jsonb_array_length(_items) > 10
       OR length(_business_name) > 200
       OR length(_address) > 60
       OR length(_about) > 2000
       OR (_industry_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.industries WHERE id = _industry_id)) THEN
        RETURN jsonb_build_object('success', false, 'error', 'bad_input');
    END IF;

    -- The lock makes a build single-shot: a second build or a convert of the
    -- same lead waits here, then reads the row this one wrote.
    SELECT * INTO _lead FROM public.leads WHERE id = _lead_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    -- A converted lead already has its shop (convert_lead_atomic).
    IF _lead.converted_tenant_id IS NOT NULL OR _lead.status = 'converted' THEN
        RETURN jsonb_build_object('success', false, 'error', 'converted');
    END IF;
    -- One shop per lead (tenants_prospect_lead_id_key).
    IF _lead.prospect_tenant_id IS NOT NULL
       OR EXISTS (SELECT 1 FROM public.tenants WHERE prospect_lead_id = _lead.id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'store_exists');
    END IF;

    _name := coalesce(nullif(btrim(coalesce(_business_name, '')), ''), _lead.merchant_name);

    _slug_base := public.store_address_base(coalesce(nullif(btrim(coalesce(_address, '')), ''), _name));
    _slug := _slug_base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

    INSERT INTO public.tenants (
        business_name, slug, plan, status, trial_ends_at, is_prospect,
        prospect_lead_id, contact_phone, address, city, branding, settings, metadata
    ) VALUES (
        _name,
        _slug,
        'starter',
        'trial',
        _now + interval '30 days',
        true,
        _lead.id,
        coalesce(nullif(_lead.page_phone, ''), nullif(_lead.phone_numbers -> 0 ->> 'number', '')),
        _lead.address,
        _lead.city,
        jsonb_build_object('logo_url', null,
                           'primary_color', coalesce(_primary_color, '#3b82f6'),
                           'secondary_color', '#8b5cf6'),
        jsonb_build_object('timezone', 'Asia/Baghdad', 'language', 'ar', 'currency', 'IQD'),
        jsonb_build_object('template', _template_name, 'created_from_lead', true)
            || jsonb_strip_nulls(jsonb_build_object('industry_id', _industry_id, 'description', _about))
    )
    RETURNING id INTO _tenant_id;

    INSERT INTO public.products (tenant_id, name, price, description, image_url, status, display_order)
    SELECT _tenant_id,
           btrim(e.item ->> 'name'),
           coalesce((e.item ->> 'price')::numeric, 0),
           e.item ->> 'description',
           e.item ->> 'image_url',
           'active',
           (e.n - 1)::integer
    FROM jsonb_array_elements(_items) WITH ORDINALITY AS e(item, n);

    INSERT INTO public.wallet (tenant_id, balance_iqd, threshold_iqd)
    VALUES (_tenant_id, 0, 5000);

    UPDATE public.leads
       SET prospect_tenant_id = _tenant_id,
           store_built_at = _now,
           status = 'store_built'
     WHERE id = _lead.id;

    INSERT INTO public.lead_activities (lead_id, activity_type, title, metadata, created_by)
    VALUES (
        _lead.id,
        'store_created',
        'Prospect store created: ' || _slug,
        jsonb_build_object('tenant_id', _tenant_id, 'slug', _slug, 'template', _template_name),
        _admin_user_id
    );

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES (
        _admin_user_id,
        _actor_email,
        CASE WHEN _admin_user_id IS NULL AND _actor_email IS NULL THEN 'system' END,
        _tenant_id,
        'build_store_for_lead',
        jsonb_build_object('lead_id', _lead.id, 'slug', _slug)
    );

    RETURN jsonb_build_object('success', true, 'tenant_id', _tenant_id, 'slug', _slug);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_build_prospect_store(uuid,text,text,jsonb,uuid,text,text,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_build_prospect_store(uuid,text,text,jsonb,uuid,text,text,text,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_change_leads(_lead_ids uuid[], _status lead_status DEFAULT NULL::lead_status, _set_owner boolean DEFAULT false, _owner uuid DEFAULT NULL::uuid, _take_owned boolean DEFAULT true, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _bulk boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _lead record;
    _found integer := 0;
    _owned integer;
    _status_changed integer := 0;
    _moved integer := 0;
    _new_status public.lead_status;
    _new_owner uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_change_leads is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _status IS NULL AND NOT _set_owner THEN
        RETURN jsonb_build_object('success', false, 'error', 'nothing_to_change');
    END IF;
    IF coalesce(cardinality(_lead_ids), 0) = 0 OR cardinality(_lead_ids) > 100 THEN
        RETURN jsonb_build_object('success', false, 'error', 'lead_count');
    END IF;
    IF _status = 'converted' THEN
        RETURN jsonb_build_object('success', false, 'error', 'use_convert');
    END IF;

    -- Lock every lead first, in one order, so two staff on the same leads
    -- wait for each other instead of reading the same "before".
    PERFORM 1 FROM public.leads WHERE id = ANY(_lead_ids) ORDER BY id FOR UPDATE;

    -- A new owner must be active staff. Only a lead that really changes owner
    -- is checked: the lead form sends the stored owner back with every save,
    -- and that owner may have left since.
    IF _set_owner AND _owner IS NOT NULL
       AND EXISTS (SELECT 1 FROM public.leads
                   WHERE id = ANY(_lead_ids) AND assigned_to IS DISTINCT FROM _owner)
       AND NOT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = _owner AND is_active) THEN
        RETURN jsonb_build_object('success', false, 'error', 'owner_not_staff');
    END IF;

    IF _set_owner AND NOT _take_owned THEN
        SELECT count(*) INTO _owned FROM public.leads
        WHERE id = ANY(_lead_ids) AND assigned_to IS NOT NULL AND assigned_to IS DISTINCT FROM _owner;
        IF _owned > 0 THEN
            RETURN jsonb_build_object('success', false, 'error', 'owned_by_others', 'count', _owned);
        END IF;
    END IF;

    FOR _lead IN
        SELECT l.id, l.merchant_name, l.status, l.assigned_to
        FROM public.leads l
        WHERE l.id = ANY(_lead_ids)
        ORDER BY l.id
    LOOP
        _found := _found + 1;
        _new_status := coalesce(_status, _lead.status);
        _new_owner := CASE WHEN _set_owner THEN _owner ELSE _lead.assigned_to END;
        CONTINUE WHEN _new_status = _lead.status AND _new_owner IS NOT DISTINCT FROM _lead.assigned_to;

        UPDATE public.leads SET
            status = _new_status,
            last_contacted_at = CASE
                WHEN _new_status = 'contacted' AND _lead.status <> 'contacted' THEN now()
                ELSE last_contacted_at END,
            assigned_to = _new_owner,
            assigned_at = CASE
                WHEN _new_owner IS NOT DISTINCT FROM _lead.assigned_to THEN assigned_at
                WHEN _new_owner IS NULL THEN NULL
                ELSE now() END
        WHERE id = _lead.id;

        IF _new_status <> _lead.status THEN
            _status_changed := _status_changed + 1;
            INSERT INTO public.lead_activities (lead_id, activity_type, title, metadata, created_by)
            VALUES (
                _lead.id, 'status_change',
                format('Status changed from %s to %s', _lead.status, _new_status),
                jsonb_build_object('from', _lead.status, 'to', _new_status),
                _admin_user_id
            );
        END IF;

        IF _new_owner IS DISTINCT FROM _lead.assigned_to THEN
            _moved := _moved + 1;
            INSERT INTO public.lead_activities (lead_id, activity_type, title, metadata, created_by)
            VALUES (
                _lead.id, 'assignment_change',
                format('Owner changed from %s to %s',
                    coalesce((SELECT coalesce(nullif(trim(p.display_name), ''), p.email)
                              FROM public.user_profiles p WHERE p.id = _lead.assigned_to), 'no one'),
                    coalesce((SELECT coalesce(nullif(trim(p.display_name), ''), p.email)
                              FROM public.user_profiles p WHERE p.id = _new_owner), 'no one')),
                jsonb_build_object('from', _lead.assigned_to, 'to', _new_owner),
                _admin_user_id
            );
            INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
            VALUES (
                _admin_user_id, _actor_email, 'reassign_lead',
                jsonb_build_object('lead_id', _lead.id, 'merchant_name', _lead.merchant_name,
                                   'from', _lead.assigned_to, 'to', _new_owner)
            );
        END IF;
    END LOOP;

    -- The bulk bar's status press: one staff log row saying how many leads
    -- really moved to which status, in this transaction. (An owner change
    -- already writes a reassign_lead row per lead above; the lead form's
    -- status change has its history line and no staff log row.)
    IF _bulk AND _status IS NOT NULL AND _status_changed > 0 THEN
        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
        VALUES (
            _admin_user_id, _actor_email, 'bulk_leads',
            jsonb_build_object('action', 'change_status', 'status', _status, 'changed', _status_changed)
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'found', _found,
        'status_changed', _status_changed,
        'moved', _moved
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_change_leads(uuid[],lead_status,boolean,uuid,boolean,uuid,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_change_leads(uuid[],lead_status,boolean,uuid,boolean,uuid,text,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_convert_trial(_tenant_id uuid, _days integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _sub_id uuid;
    _sub_status public.subscription_status;
    _renewal_was_off boolean := false;
    _end timestamptz;
    _new_end timestamptz;
    _shop_status public.tenant_status;
    _plan public.plan_tier;
    _is_demo boolean;
    _is_prospect boolean;
    _email text := nullif(btrim(_actor_email), '');
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_convert_trial is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 365 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 365' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));
    SELECT s.id, s.status, s.current_period_end, NOT s.auto_renew INTO _sub_id, _sub_status, _end, _renewal_was_off
      FROM public.subscriptions s
     WHERE s.tenant_id = _tenant_id
       FOR UPDATE;
    SELECT t.status, t.plan, t.is_demo, t.is_prospect INTO _shop_status, _plan, _is_demo, _is_prospect
      FROM public.tenants t
     WHERE t.id = _tenant_id
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    -- Every check comes before the first write: a refusal changes nothing.
    IF _is_demo THEN
        RETURN jsonb_build_object('success', false, 'error', 'demo_store');
    END IF;
    -- A lead's pre-built store is converted with the lead (convert_lead_atomic),
    -- which refuses a store that is no longer on its prospect trial.
    IF _is_prospect THEN
        RETURN jsonb_build_object('success', false, 'error', 'prospect_store');
    END IF;
    IF _shop_status = 'limited' THEN
        RETURN jsonb_build_object('success', false, 'error', 'paused');
    END IF;
    IF _shop_status <> 'trial' THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_trial', 'status', _shop_status);
    END IF;

    _new_end := now() + make_interval(days => _days);

    UPDATE public.tenants SET status = 'active', updated_at = now() WHERE id = _tenant_id;

    IF _sub_id IS NULL THEN
        INSERT INTO public.subscriptions
            (tenant_id, plan, status, current_period_start, current_period_end, auto_renew)
        VALUES
            (_tenant_id, _plan, 'active', now(), _new_end, true);
    ELSE
        UPDATE public.subscriptions
           SET plan = _plan, status = 'active', current_period_start = now(),
               current_period_end = _new_end, auto_renew = true, updated_at = now()
         WHERE id = _sub_id;
    END IF;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         CASE WHEN _admin_user_id IS NULL AND _email IS NULL THEN 'system' END,
         _tenant_id,
         'convert_trial',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'plan', _plan,
             'previous_subscription_status', _sub_status,
             'previous_period_end', _end,
             'current_period_end', _new_end
         )
         -- Free time is paid time: renewal comes on with it. When staff had
         -- turned it off, the row says so, as pay_billing_lock's does.
         || CASE WHEN _renewal_was_off THEN jsonb_build_object('auto_renew_turned_on', true) ELSE '{}'::jsonb END);

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _tenant_id,
        'status', 'active',
        'current_period_end', _new_end);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_convert_trial(uuid,integer,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_convert_trial(uuid,integer,text,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_convert_trial_once(_request_id uuid, _tenant_id uuid, _days integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _answer jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_convert_trial_once is service-role only' USING ERRCODE = '42501';
    END IF;
    _answer := public.staff_action_seen(_request_id, _tenant_id, 'convert_trial');
    IF _answer IS NOT NULL THEN
        RETURN _answer;
    END IF;
    RETURN public.staff_action_keep(
        _request_id, _tenant_id, 'convert_trial',
        public.admin_convert_trial(_tenant_id, _days, _reason, _admin_user_id, _actor_email)
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_convert_trial_once(uuid,uuid,integer,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_convert_trial_once(uuid,uuid,integer,text,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_custom_whatsapp_template_step(p_id uuid, p_step text, p_admin_id uuid, p_category text DEFAULT NULL::text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row public.whatsapp_custom_templates;
    _reason text := nullif(btrim(coalesce(p_reason, '')), '');
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_custom_whatsapp_template_step is service-role only' USING ERRCODE = '42501';
    END IF;
    IF p_admin_id IS NULL THEN
        RAISE EXCEPTION 'a staff member is required' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _row FROM public.whatsapp_custom_templates WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'no such custom message' USING ERRCODE = 'P0002';
    END IF;

    IF p_step = 'at_meta' AND _row.status = 'review' THEN
        UPDATE public.whatsapp_custom_templates
           SET status = 'at_meta', sent_to_meta_at = now(), sent_to_meta_by = p_admin_id
         WHERE id = p_id;

    ELSIF p_step = 'live' AND _row.status = 'at_meta' THEN
        IF p_category IS NULL OR p_category NOT IN ('utility', 'marketing') THEN
            RAISE EXCEPTION 'the category Meta approved it under is required' USING ERRCODE = '22023';
        END IF;
        UPDATE public.whatsapp_custom_templates
           SET status = 'replaced', in_use = false
         WHERE tenant_id = _row.tenant_id AND purpose = _row.purpose AND status = 'live';
        UPDATE public.whatsapp_custom_templates
           SET status = 'live', category = p_category, in_use = true,
               decided_at = now(), decided_by = p_admin_id
         WHERE id = p_id;
        INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
        VALUES (_row.tenant_id, 'whatsapp.custom_live', 'finance', 'tenant', NULL,
                jsonb_build_object('purpose', _row.purpose, 'category', p_category),
                'normal', 'whatsapp.custom:' || _row.id::text);

    ELSIF (p_step = 'rejected' AND _row.status = 'at_meta')
       OR (p_step = 'declined' AND _row.status = 'review') THEN
        IF _reason IS NULL THEN
            RAISE EXCEPTION 'a reason is required' USING ERRCODE = '22023';
        END IF;
        UPDATE public.whatsapp_custom_templates
           SET status = p_step, reason = left(_reason, 500), decided_at = now(), decided_by = p_admin_id
         WHERE id = p_id;
        PERFORM public.refund_custom_whatsapp_template(p_id);
        INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
        VALUES (_row.tenant_id, 'whatsapp.custom_rejected', 'finance', 'tenant', NULL,
                jsonb_build_object('purpose', _row.purpose, 'reason', left(_reason, 500),
                                   'amount', _row.price_iqd, 'by', CASE p_step WHEN 'rejected' THEN 'meta' ELSE 'fermi' END),
                'high', 'whatsapp.custom:' || _row.id::text);

    ELSE
        RAISE EXCEPTION 'custom message is %, cannot be marked %', _row.status, p_step USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _row FROM public.whatsapp_custom_templates WHERE id = p_id;
    RETURN public.custom_whatsapp_template_json(_row);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_custom_whatsapp_template_step(uuid,text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_custom_whatsapp_template_step(uuid,text,uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_edit_lead(_lead_id uuid, _changes jsonb, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _was jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    -- The lead form's fields (apps/admin lib/lead-update.ts, less status and owner).
    _editable CONSTANT text[] := ARRAY[
        'merchant_name', 'industry_id', 'industry_detail', 'platform', 'platform_url', 'handle',
        'follower_count', 'post_count', 'management_name', 'management_info', 'page_phone',
        'phone_numbers', 'contact_via_dm', 'website_url', 'email', 'avg_view_count',
        'avg_like_count', 'avg_comments_count', 'avg_order_count', 'address', 'city',
        'governorate_code', 'is_online_only', 'branches', 'priority', 'tags',
        'source_campaign', 'source_medium', 'is_draft'
    ];
    -- Saved whole: a save that changes one sends it as the form opened it.
    _lists CONSTANT text[] := ARRAY['phone_numbers', 'tags', 'branches'];
    _bad text;
    _old public.leads;
    _new public.leads;
    _changed text[];
    _stale text[];
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_edit_lead is service-role only' USING ERRCODE = '42501';
    END IF;
    IF jsonb_typeof(_changes) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'admin_edit_lead takes an object of fields' USING ERRCODE = '22023';
    END IF;
    SELECT k INTO _bad FROM jsonb_object_keys(_changes) AS k WHERE k <> ALL (_editable) LIMIT 1;
    IF _bad IS NOT NULL THEN
        RAISE EXCEPTION 'admin_edit_lead cannot change %', _bad USING ERRCODE = '22023';
    END IF;
    IF _was IS NOT NULL AND jsonb_typeof(_was) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'admin_edit_lead takes the lists as they opened as an object' USING ERRCODE = '22023';
    END IF;
    SELECT k INTO _bad FROM jsonb_object_keys(coalesce(_was, '{}'::jsonb)) AS k WHERE k <> ALL (_lists) LIMIT 1;
    IF _bad IS NOT NULL THEN
        RAISE EXCEPTION 'admin_edit_lead compares only %, not %', array_to_string(_lists, ', '), _bad USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _old FROM public.leads WHERE id = _lead_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('found', false, 'changed', '[]'::jsonb);
    END IF;

    -- A list that is not as the form opened it was changed by a colleague
    -- meanwhile: saving this one whole would undo their change, so nothing
    -- is saved. No list (null) reads as an empty one.
    SELECT coalesce(array_agg(k ORDER BY k), '{}') INTO _stale
    FROM jsonb_object_keys(coalesce(_was, '{}'::jsonb)) AS k
    WHERE coalesce(nullif(to_jsonb(_old) -> k, 'null'::jsonb), '[]'::jsonb)
          IS DISTINCT FROM coalesce(nullif(_was -> k, 'null'::jsonb), '[]'::jsonb);
    IF cardinality(_stale) > 0 THEN
        RETURN jsonb_build_object('found', true, 'changed', '[]'::jsonb, 'stale', to_jsonb(_stale));
    END IF;

    _new := jsonb_populate_record(_old, _changes);
    SELECT coalesce(array_agg(k ORDER BY k), '{}') INTO _changed
    FROM jsonb_object_keys(_changes) AS k
    WHERE to_jsonb(_old) -> k IS DISTINCT FROM to_jsonb(_new) -> k;

    IF cardinality(_changed) > 0 THEN
        UPDATE public.leads SET
            merchant_name = _new.merchant_name,
            industry_id = _new.industry_id,
            industry_detail = _new.industry_detail,
            platform = _new.platform,
            platform_url = _new.platform_url,
            handle = _new.handle,
            follower_count = _new.follower_count,
            post_count = _new.post_count,
            management_name = _new.management_name,
            management_info = _new.management_info,
            page_phone = _new.page_phone,
            phone_numbers = _new.phone_numbers,
            contact_via_dm = _new.contact_via_dm,
            website_url = _new.website_url,
            email = _new.email,
            avg_view_count = _new.avg_view_count,
            avg_like_count = _new.avg_like_count,
            avg_comments_count = _new.avg_comments_count,
            avg_order_count = _new.avg_order_count,
            address = _new.address,
            city = _new.city,
            governorate_code = _new.governorate_code,
            is_online_only = _new.is_online_only,
            branches = _new.branches,
            priority = _new.priority,
            tags = _new.tags,
            source_campaign = _new.source_campaign,
            source_medium = _new.source_medium,
            is_draft = _new.is_draft
        WHERE id = _lead_id;

        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
        VALUES (
            _admin_user_id, _actor_email, 'edit_lead',
            jsonb_build_object('lead_id', _lead_id, 'merchant_name', _new.merchant_name, 'fields', to_jsonb(_changed))
            || CASE WHEN 'merchant_name' = ANY (_changed)
                    THEN jsonb_build_object('was', _old.merchant_name) ELSE '{}'::jsonb END
        );
    END IF;

    RETURN jsonb_build_object('found', true, 'changed', to_jsonb(_changed));
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_edit_lead(uuid,jsonb,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_edit_lead(uuid,jsonb,uuid,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_extend_subscription(_tenant_id uuid, _days integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _sub_id uuid;
    _sub_status public.subscription_status;
    _end timestamptz;
    _new_end timestamptz;
    _new_sub_status public.subscription_status;
    _shop_status public.tenant_status;
    _is_demo boolean;
    _email text := nullif(btrim(_actor_email), '');
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_extend_subscription is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 365 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 365' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    -- Lock order as renewal, the billing lock, change_plan and admin_update_shop.
    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));
    SELECT s.id, s.status, s.current_period_end INTO _sub_id, _sub_status, _end
      FROM public.subscriptions s
     WHERE s.tenant_id = _tenant_id
     ORDER BY s.created_at DESC
     LIMIT 1
       FOR UPDATE;
    SELECT t.status, t.is_demo INTO _shop_status, _is_demo
      FROM public.tenants t
     WHERE t.id = _tenant_id
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    -- Every check comes before the first write: a refusal changes nothing.
    IF _sub_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_subscription');
    END IF;
    IF _is_demo THEN
        RETURN jsonb_build_object('success', false, 'error', 'demo_store');
    END IF;
    IF _shop_status = 'limited' THEN
        RETURN jsonb_build_object('success', false, 'error', 'paused');
    END IF;
    IF _shop_status = 'trial' OR _sub_status = 'trialing' THEN
        RETURN jsonb_build_object('success', false, 'error', 'still_trial');
    END IF;
    IF _shop_status <> 'active' THEN
        -- Suspended or cancelled: bring the shop back first, as its own logged step.
        RETURN jsonb_build_object('success', false, 'error', 'not_active', 'status', _shop_status);
    END IF;

    _new_end := greatest(coalesce(_end, now()), now()) + make_interval(days => _days);
    -- Paid through the new end; a cancelled renewal stays cancelled.
    _new_sub_status := CASE WHEN _sub_status IN ('past_due', 'incomplete') THEN 'active' ELSE _sub_status END;

    UPDATE public.subscriptions
       SET current_period_end = _new_end, status = _new_sub_status, updated_at = now()
     WHERE id = _sub_id;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         _email,
         CASE WHEN _admin_user_id IS NULL AND _email IS NULL THEN 'system' END,
         _tenant_id,
         'extend_subscription',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'previous_period_end', _end,
             'current_period_end', _new_end,
             'subscription_status', _new_sub_status,
             'previous_subscription_status', _sub_status
         ));

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _tenant_id,
        'current_period_end', _new_end,
        'status', _new_sub_status);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_extend_subscription(uuid,integer,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_subscription(uuid,integer,text,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_extend_subscription_once(_request_id uuid, _tenant_id uuid, _days integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _answer jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_extend_subscription_once is service-role only' USING ERRCODE = '42501';
    END IF;
    _answer := public.staff_action_seen(_request_id, _tenant_id, 'extend_subscription');
    IF _answer IS NOT NULL THEN
        RETURN _answer;
    END IF;
    RETURN public.staff_action_keep(
        _request_id, _tenant_id, 'extend_subscription',
        public.admin_extend_subscription(_tenant_id, _days, _reason, _admin_user_id, _actor_email)
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_extend_subscription_once(uuid,uuid,integer,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_subscription_once(uuid,uuid,integer,text,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_extend_trial(_tenant_id uuid, _days integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _source text DEFAULT 'single'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _status text;
    _old_end timestamptz;
    _new_end timestamptz;
    _was_locked boolean;
    _subs integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_extend_trial is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 90 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 90' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));

    -- Subscription rows first, tenant row second (renew_subscription_core's
    -- order). past_due is what the hourly job leaves on a trial that ended
    -- unpaid; it is revived below, for a shop still on trial only.
    PERFORM 1
       FROM public.subscriptions
      WHERE tenant_id = _tenant_id
        AND status IN ('trialing', 'past_due')
      ORDER BY id
        FOR UPDATE;

    SELECT status::text, trial_ends_at
      INTO _status, _old_end
      FROM public.tenants
     WHERE id = _tenant_id
       FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    -- Only a shop still on trial: moving a paused, suspended or paid shop's
    -- date would be a way around that state.
    IF _status <> 'trial' THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_trial');
    END IF;

    _was_locked := EXISTS (SELECT 1 FROM public.tenant_billing_lock(_tenant_id));
    _new_end := greatest(coalesce(_old_end, now()), now()) + make_interval(days => _days);

    UPDATE public.tenants
       SET trial_ends_at = _new_end
     WHERE id = _tenant_id;

    UPDATE public.subscriptions
       SET status = 'trialing',
           current_period_end = _new_end,
           updated_at = now()
     WHERE tenant_id = _tenant_id
       AND status IN ('trialing', 'past_due');
    GET DIAGNOSTICS _subs = ROW_COUNT;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         nullif(btrim(_actor_email), ''),
         CASE WHEN _admin_user_id IS NULL AND nullif(btrim(_actor_email), '') IS NULL THEN 'system' END,
         _tenant_id,
         'extend_trial',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'was_locked', _was_locked,
             'previous_trial_ends_at', _old_end,
             'new_trial_ends_at', _new_end,
             'subscriptions_moved', _subs,
             'source', coalesce(nullif(btrim(_source), ''), 'single')
         ));

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _tenant_id,
        'trial_ends_at', _new_end,
        'was_locked', _was_locked,
        'subscriptions_moved', _subs
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_extend_trial(uuid,integer,text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_trial(uuid,integer,text,uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_extend_trial_once(_request_id uuid, _tenant_id uuid, _days integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _source text DEFAULT 'single'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _answer jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_extend_trial_once is service-role only' USING ERRCODE = '42501';
    END IF;
    _answer := public.staff_action_seen(_request_id, _tenant_id, 'extend_trial');
    IF _answer IS NOT NULL THEN
        RETURN _answer;
    END IF;
    RETURN public.staff_action_keep(
        _request_id, _tenant_id, 'extend_trial',
        public.admin_extend_trial(_tenant_id, _days, _reason, _admin_user_id, _actor_email, _source)
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_extend_trial_once(uuid,uuid,integer,text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_trial_once(uuid,uuid,integer,text,uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_force_unlock(_tenant_id uuid, _days integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _lock text;
    _sub_id uuid;
    _tenant public.tenants%ROWTYPE;
    _now timestamptz := now();
    _end timestamptz;
    _utc timestamp := now() AT TIME ZONE 'UTC';
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_force_unlock is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _days IS NULL OR _days < 1 OR _days > 90 THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 90' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);
    _end := _now + make_interval(days => _days);

    PERFORM pg_advisory_xact_lock(hashtext('trial_cap:' || _tenant_id::text));

    SELECT id INTO _sub_id FROM public.subscriptions
     WHERE tenant_id = _tenant_id ORDER BY created_at DESC LIMIT 1
       FOR UPDATE;

    SELECT * INTO _tenant FROM public.tenants WHERE id = _tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    SELECT l.reason INTO _lock FROM public.tenant_billing_lock(_tenant_id) l;
    IF _lock IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_locked');
    END IF;

    -- The lock sees through a pause (tenant_billing_lock), but unlocking must
    -- not end one: staff lift the pause first, on its own button.
    IF _tenant.status = 'limited' THEN
        RETURN jsonb_build_object('success', false, 'error', 'paused');
    END IF;

    IF _sub_id IS NULL THEN
        INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_start, current_period_end)
        VALUES (_tenant_id, _tenant.plan, 'active', _now, _end)
        RETURNING id INTO _sub_id;
    ELSE
        UPDATE public.subscriptions
           SET status = 'active', current_period_start = _now,
               current_period_end = _end, updated_at = _now
         WHERE id = _sub_id;
    END IF;

    -- A locked shop that is not paused is trial or active (tenant_billing_lock),
    -- so this never lifts a pause or a suspension.
    UPDATE public.tenants SET status = 'active' WHERE id = _tenant_id;

    -- A new paid period starts the month's usage, as renewal does.
    INSERT INTO public.usage_tracking (tenant_id, year, month, orders_count, orders_charged, last_updated_at)
    VALUES (_tenant_id, extract(year FROM _utc)::int, extract(month FROM _utc)::int, 0, 0, _now)
    ON CONFLICT (tenant_id, year, month) DO UPDATE
        SET orders_count = 0, orders_charged = 0, last_updated_at = _now;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         nullif(btrim(_actor_email), ''),
         CASE WHEN _admin_user_id IS NULL AND nullif(btrim(_actor_email), '') IS NULL THEN 'system' END,
         _tenant_id,
         'force_unlock',
         jsonb_build_object(
             'days', _days,
             'reason', _why,
             'lock_reason', _lock,
             'previous_status', _tenant.status,
             'period_end', _end
         ));

    RETURN jsonb_build_object('success', true, 'tenant_id', _tenant_id, 'period_end', _end, 'lock_reason', _lock);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_force_unlock(uuid,integer,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_force_unlock(uuid,integer,text,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_force_unlock_once(_request_id uuid, _tenant_id uuid, _days integer, _reason text, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _answer jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_force_unlock_once is service-role only' USING ERRCODE = '42501';
    END IF;
    _answer := public.staff_action_seen(_request_id, _tenant_id, 'force_unlock');
    IF _answer IS NOT NULL THEN
        RETURN _answer;
    END IF;
    RETURN public.staff_action_keep(
        _request_id, _tenant_id, 'force_unlock',
        public.admin_force_unlock(_tenant_id, _days, _reason, _admin_user_id, _actor_email)
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_force_unlock_once(uuid,uuid,integer,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_force_unlock_once(uuid,uuid,integer,text,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_money_check(_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET statement_timeout TO '60s'
AS $function$
DECLARE
    _rules_from constant timestamptz := '2026-11-16 05:00:00+00';
    _from timestamptz := greatest(coalesce(_since, now() - interval '45 days'), '2026-11-16 05:00:00+00'::timestamptz);
    _issues jsonb;
    _shops integer;
    _orders integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_money_check is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT count(*) INTO _shops FROM public.tenants t WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false);

    WITH shops AS (
        SELECT t.id, t.display_id, t.business_name, t.plan,
               public.tenant_effective_status(t.status, t.restrictions)::text AS status,
               pl.order_price_iqd AS order_price, pl.trial_whatsapp_cap AS trial_cap
          FROM public.tenants t
          LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
         WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
    ),
    recent_orders AS (
        SELECT s.id AS tenant_id, s.plan, s.status AS shop_status, s.order_price,
               x.o AS orow, (x.o).id AS id, (x.o).order_id AS order_no, (x.o).status AS status,
               (x.o).updated_at AS updated_at
          FROM shops s
         CROSS JOIN LATERAL (
                SELECT o FROM public.orders o
                 WHERE o.tenant_id = s.id
                   AND o.updated_at >= _from
                   AND o.created_at >= _rules_from
         ) x
    ),
    fee_rows AS (
        SELECT w.tenant_id,
               split_part(substring(w.reference_id FROM 11), '#', 1) AS order_ref,
               count(*) FILTER (WHERE w.type = 'charge') AS charged,
               count(*) FILTER (WHERE w.type = 'refund') AS given_back,
               (array_agg(-w.amount_iqd ORDER BY w.created_at DESC) FILTER (WHERE w.type = 'charge'))[1] AS last_fee,
               max(w.created_at) FILTER (WHERE w.type = 'charge') AS last_fee_at
          FROM public.wallet_transactions w
          JOIN shops s ON s.id = w.tenant_id
         WHERE w.reference_id LIKE 'delivered:%'
           AND w.type IN ('charge', 'refund')
           AND w.created_at >= _rules_from
         GROUP BY 1, 2
    ),
    fees AS (
        SELECT r.*, coalesce(f.charged, 0) - coalesce(f.given_back, 0) AS held, f.last_fee, f.last_fee_at,
               r.status IN ('delivered', 'completed') AS delivered,
               (    r.status IN ('delivered', 'completed')
                AND NOT coalesce((r.orow).is_return, false)
                AND coalesce((r.orow).billing_phase, '') NOT IN ('trial', 'trial_locked')
                AND public.order_is_billable(r.orow)
                AND r.plan IS DISTINCT FROM 'internal'
                AND r.shop_status IS DISTINCT FROM 'trial'
                AND coalesce(r.order_price, 0) > 0) AS due
          FROM recent_orders r
          LEFT JOIN fee_rows f ON f.tenant_id = r.tenant_id AND f.order_ref = r.id::text
    ),
    fee_issues AS (
        SELECT CASE
                   WHEN f.due AND f.held <= 0 THEN 'fee_missing'
                   WHEN f.held > 1 THEN 'fee_twice'
                   WHEN NOT f.delivered AND f.held > 0 THEN 'fee_not_returned'
                   WHEN f.delivered AND NOT f.due AND f.held > 0 THEN 'fee_on_free_order'
                   WHEN f.due AND f.held = 1 AND f.last_fee IS DISTINCT FROM f.order_price
                        AND NOT EXISTS (SELECT 1 FROM public.subscription_plan_changes c
                                         WHERE c.tenant_id = f.tenant_id AND c.changed_at >= f.last_fee_at)
                        THEN 'fee_wrong_amount'
               END AS kind,
               f.tenant_id, coalesce(f.order_no, f.id::text) AS ref,
               CASE WHEN f.due THEN f.order_price ELSE 0 END AS expected_iqd,
               coalesce(f.last_fee, 0) * greatest(f.held, 0) AS found_iqd,
               f.updated_at AS at
          FROM fees f
    ),
    month_issues AS (
        SELECT CASE WHEN EXISTS (SELECT 1 FROM public.leads l
                                  WHERE l.converted_tenant_id = s.id
                                    AND l.converted_at BETWEEN sub.current_period_start - interval '1 minute'
                                                           AND sub.current_period_start + interval '1 minute')
                    THEN 'month_from_lead' ELSE 'month_unexplained' END AS kind,
               s.id AS tenant_id, sub.id::text AS ref,
               public.subscription_price_iqd(s.id, sub.plan) AS expected_iqd,
               0::numeric AS found_iqd,
               sub.current_period_start AS at
          FROM shops s
          JOIN public.subscriptions sub ON sub.tenant_id = s.id
         WHERE s.status = 'active'
           AND s.plan IS DISTINCT FROM 'internal'
           AND sub.plan IS DISTINCT FROM 'internal'
           AND sub.status = 'active'
           AND sub.current_period_end > now()
           AND sub.current_period_start >= _rules_from
           AND coalesce(public.subscription_price_iqd(s.id, sub.plan), 0) > 0
           -- Paid: the renewal charges the month it opens, at most a day
           -- after its start (once-a-day job) or at its start (paid late).
           AND NOT EXISTS (
                SELECT 1 FROM public.wallet_transactions w
                 WHERE w.tenant_id = s.id
                   AND w.type = 'charge'
                   AND w.reference_id LIKE 'subscription:' || sub.id::text || ':%'
                   AND w.created_at BETWEEN sub.current_period_start - interval '1 minute'
                                        AND sub.current_period_start + interval '1 day 1 hour')
           -- Given: a logged staff step that set this very end.
           AND NOT EXISTS (
                SELECT 1 FROM public.admin_activity_logs a
                 WHERE a.tenant_id = s.id
                   AND a.action IN ('convert_trial', 'extend_subscription', 'force_unlock')
                   AND coalesce(a.details ->> 'current_period_end', a.details ->> 'period_end')::timestamptz
                       = sub.current_period_end)
    ),
    wallet_issues AS (
        SELECT 'wallet_sum' AS kind, w.tenant_id, w.id::text AS ref,
               coalesce(l.total, 0) AS expected_iqd, w.balance_iqd AS found_iqd, w.updated_at AS at
          FROM public.wallet w
          JOIN public.tenants t ON t.id = w.tenant_id AND NOT t.is_demo
          LEFT JOIN LATERAL (SELECT sum(x.amount_iqd) AS total FROM public.wallet_transactions x
                              WHERE x.tenant_id = w.tenant_id) l ON true
         WHERE w.balance_iqd IS DISTINCT FROM coalesce(l.total, 0)
    ),
    message_issues AS (
        SELECT 'message_unpaid' AS kind, c.tenant_id, c.interakt_message_id AS ref,
               coalesce(public.whatsapp_message_price(c.tenant_id, c.category = 'marketing'), 0)::numeric AS expected_iqd,
               coalesce(c.charged_iqd, 0)::numeric AS found_iqd, c.created_at AS at
          FROM public.whatsapp_message_charges c
          JOIN shops s ON s.id = c.tenant_id
         WHERE c.created_at >= _from
           AND (   c.paid_by = 'unpaid'
                OR (c.paid_by = 'shop' AND NOT EXISTS (
                        SELECT 1 FROM public.wallet_transactions w
                         WHERE w.type = 'charge'
                           AND w.reference_id LIKE 'whatsapp:%'
                           AND w.reference_id = 'whatsapp:' || c.interakt_message_id)))
        UNION ALL
        SELECT 'trial_over_cap', s.id, 'trial messages', s.trial_cap::numeric, count(*)::numeric, max(c.created_at)
          FROM shops s
          JOIN public.whatsapp_message_charges c ON c.tenant_id = s.id AND c.paid_by = 'trial'
         GROUP BY s.id, s.trial_cap
        HAVING count(*) > coalesce(s.trial_cap, 0)
    ),
    transfer_issues AS (
        SELECT CASE WHEN r.outcome = 'approved' THEN 'transfer_not_credited' ELSE 'transfer_rejected_credited' END AS kind,
               r.tenant_id, r.id::text AS ref,
               CASE WHEN r.outcome = 'approved' THEN r.credited_iqd ELSE 0 END::numeric AS expected_iqd,
               coalesce(x.total, 0) AS found_iqd, r.decided_at AS at
          FROM public.wallet_topup_requests r
          JOIN shops s ON s.id = r.tenant_id
          LEFT JOIN LATERAL (SELECT sum(w.amount_iqd) AS total FROM public.wallet_transactions w
                              WHERE w.tenant_id = r.tenant_id AND w.type = 'topup'
                                AND w.reference_id = 'topup_request:' || r.id::text) x ON true
         WHERE r.decided_at >= _from
           AND (   (r.outcome = 'approved' AND coalesce(x.total, 0) IS DISTINCT FROM r.credited_iqd::numeric)
                OR (r.outcome = 'rejected' AND coalesce(x.total, 0) <> 0))
    ),
    card_issues AS (
        SELECT CASE WHEN q.status = 'success' THEN 'card_not_credited' ELSE 'card_credited_unpaid' END AS kind,
               q.tenant_id, q.id::text AS ref,
               CASE WHEN q.status = 'success' THEN q.amount_iqd ELSE 0 END::numeric AS expected_iqd,
               coalesce(x.total, 0) AS found_iqd, coalesce(q.settled_at, q.created_at) AS at
          FROM public.qi_payments q
          JOIN shops s ON s.id = q.tenant_id
          LEFT JOIN LATERAL (SELECT sum(w.amount_iqd) AS total FROM public.wallet_transactions w
                              WHERE w.tenant_id = q.tenant_id AND w.type = 'topup'
                                AND w.reference_id = 'qi_payment:' || q.id::text) x ON true
         WHERE q.created_at >= _from
           AND (   (q.status = 'success' AND coalesce(x.total, 0) <= 0)
                OR (q.status <> 'success' AND coalesce(x.total, 0) <> 0))
    ),
    everything AS (
        SELECT * FROM fee_issues WHERE kind IS NOT NULL
        UNION ALL SELECT * FROM month_issues
        UNION ALL SELECT * FROM wallet_issues
        UNION ALL SELECT * FROM message_issues
        UNION ALL SELECT * FROM transfer_issues
        UNION ALL SELECT * FROM card_issues
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'kind', e.kind,
               'tenant_id', e.tenant_id,
               'display_id', t.display_id,
               'business_name', t.business_name,
               'ref', e.ref,
               'expected_iqd', e.expected_iqd,
               'found_iqd', e.found_iqd,
               'at', e.at)
             ORDER BY e.at DESC NULLS LAST, e.kind, e.ref), '[]'::jsonb)
      INTO _issues
      FROM everything e
      JOIN public.tenants t ON t.id = e.tenant_id;

    SELECT count(*) INTO _orders
      FROM public.tenants t
     CROSS JOIN LATERAL (SELECT 1 FROM public.orders o
                          WHERE o.tenant_id = t.id AND o.updated_at >= _from AND o.created_at >= _rules_from) x
     WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false);

    RETURN jsonb_build_object(
        'checked_at', now(),
        'since', _from,
        'shops', _shops,
        'orders', _orders,
        'issues', _issues);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_money_check(timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_check(timestamp with time zone) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_save_lead(_lead_id uuid, _status lead_status DEFAULT NULL::lead_status, _set_owner boolean DEFAULT false, _owner uuid DEFAULT NULL::uuid, _changes jsonb DEFAULT '{}'::jsonb, _was jsonb DEFAULT NULL::jsonb, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _checked jsonb;
    _moved jsonb := jsonb_build_object('status_changed', 0, 'moved', 0);
    _edited jsonb := jsonb_build_object('changed', '[]'::jsonb);
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_save_lead is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _status IS NULL AND NOT coalesce(_set_owner, false) AND coalesce(_changes, '{}'::jsonb) = '{}'::jsonb THEN
        RETURN jsonb_build_object('success', false, 'error', 'nothing_to_change');
    END IF;

    -- One lock for the whole save: nothing changes the lead between the
    -- check below and the writes after it.
    PERFORM 1 FROM public.leads WHERE id = _lead_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    -- The lists first, before anything is written. With no fields,
    -- admin_edit_lead only compares them with what is stored.
    IF _was IS NOT NULL THEN
        _checked := public.admin_edit_lead(_lead_id, '{}'::jsonb, _admin_user_id, _actor_email, _was);
        IF jsonb_array_length(coalesce(_checked -> 'stale', '[]'::jsonb)) > 0 THEN
            RETURN jsonb_build_object('success', false, 'error', 'stale', 'stale', _checked -> 'stale');
        END IF;
    END IF;

    -- Status and owner by the bulk bar's rule. Its refusals come before its
    -- first write, so a refusal here leaves the lead as it was.
    IF _status IS NOT NULL OR coalesce(_set_owner, false) THEN
        _moved := public.admin_change_leads(
            ARRAY[_lead_id], _status, coalesce(_set_owner, false), _owner, true,
            _admin_user_id, _actor_email, false
        );
        IF NOT coalesce((_moved ->> 'success')::boolean, false) THEN
            RETURN _moved;
        END IF;
    END IF;

    IF coalesce(_changes, '{}'::jsonb) <> '{}'::jsonb THEN
        _edited := public.admin_edit_lead(_lead_id, _changes, _admin_user_id, _actor_email, _was);
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'status_changed', (_moved ->> 'status_changed')::int,
        'moved', (_moved ->> 'moved')::int,
        'changed', _edited -> 'changed'
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_save_lead(uuid,lead_status,boolean,uuid,jsonb,jsonb,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_lead(uuid,lead_status,boolean,uuid,jsonb,jsonb,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_topup_queue()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _rows jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_queue is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', r.id,
               'tenant_id', r.tenant_id,
               'display_id', t.display_id,
               'business_name', t.business_name,
               'tenant_status', t.status::text,
               'amount_iqd', r.amount_iqd,
               'method', r.method,
               'receipt_path', r.receipt_path,
               'created_at', r.created_at,
               'balance_iqd', coalesce(w.balance_iqd, 0),
               'billing', public.billing_lock_snapshot(r.tenant_id),
               'same_file', coalesce((
                    SELECT jsonb_agg(jsonb_build_object(
                               'id', o.id,
                               'display_id', ot.display_id,
                               'business_name', ot.business_name,
                               'outcome', o.outcome,
                               'created_at', o.created_at)
                             ORDER BY o.created_at)
                      FROM public.wallet_topup_requests o
                      JOIN public.tenants ot ON ot.id = o.tenant_id
                     WHERE o.receipt_sha256 = r.receipt_sha256
                       AND o.id <> r.id), '[]'::jsonb),
               'same_amount_recent', (
                    SELECT count(*)::integer
                      FROM public.wallet_topup_requests o
                     WHERE o.tenant_id = r.tenant_id
                       AND o.amount_iqd = r.amount_iqd
                       AND o.id <> r.id
                       AND o.created_at >= r.created_at - interval '7 days'
                       AND o.created_at <= r.created_at + interval '7 days'))
             ORDER BY r.created_at), '[]'::jsonb)
      INTO _rows
      FROM (SELECT * FROM public.wallet_topup_requests
             WHERE decided_at IS NULL
             ORDER BY created_at
             LIMIT 100) r
      JOIN public.tenants t ON t.id = r.tenant_id
      LEFT JOIN public.wallet w ON w.tenant_id = r.tenant_id;

    RETURN jsonb_build_object('requests', _rows);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_topup_queue() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_queue() TO service_role;

CREATE OR REPLACE FUNCTION public.admin_topup_wallet(_tenant_id uuid, _amount numeric, _description text DEFAULT 'Admin top-up'::text, _created_by uuid DEFAULT NULL::uuid, _payment_method text DEFAULT 'manual'::text, _reference_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _wallet_id uuid;
    _new_balance numeric;
    _existing_balance numeric;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_topup_wallet is service-role only' USING ERRCODE = '42501';
    END IF;

    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
    END IF;
    IF _amount IS NULL OR _amount <= 0 OR _amount > 10000000 OR _amount <> trunc(_amount) THEN
        RAISE EXCEPTION 'amount must be a whole IQD amount between 1 and 10,000,000' USING ERRCODE = '22023';
    END IF;

    -- Row lock first: concurrent calls with the same key serialize here, so the
    -- second one sees the first one's ledger row.
    SELECT id INTO _wallet_id
      FROM public.wallet
     WHERE tenant_id = _tenant_id
       FOR UPDATE;

    IF _wallet_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No wallet found');
    END IF;

    IF _reference_id IS NOT NULL THEN
        SELECT balance_after_iqd INTO _existing_balance
          FROM public.wallet_transactions
         WHERE tenant_id = _tenant_id
           AND type = 'topup'
           AND reference_id = _reference_id
         LIMIT 1;
        IF FOUND THEN
            RETURN jsonb_build_object('success', true, 'new_balance', _existing_balance, 'duplicate', true);
        END IF;
    END IF;

    UPDATE public.wallet
       SET balance_iqd = balance_iqd + _amount,
           total_topped_up_iqd = total_topped_up_iqd + _amount,
           updated_at = now()
     WHERE id = _wallet_id
    RETURNING balance_iqd INTO _new_balance;

    INSERT INTO public.wallet_transactions
        (tenant_id, type, amount_iqd, balance_after_iqd, description, payment_method, created_by, reference_id)
    VALUES
        (_tenant_id, 'topup', _amount, _new_balance,
         coalesce(nullif(btrim(_description), ''), 'Admin top-up'),
         coalesce(_payment_method, 'manual'), _created_by, _reference_id);

    RETURN jsonb_build_object('success', true, 'new_balance', _new_balance);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_topup_wallet(uuid,numeric,text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_topup_wallet(uuid,numeric,text,uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_trial_check_decide(_tenant_id uuid, _decision text, _reason text, _days integer DEFAULT NULL::integer, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _why text;
    _verdict text;
    _extended jsonb;
    _ended boolean := false;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_trial_check_decide is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _decision IS NULL OR _decision NOT IN ('allow_trial', 'end_trial', 'checked') THEN
        RAISE EXCEPTION 'decision must be allow_trial, end_trial or checked' USING ERRCODE = '22023';
    END IF;
    IF _decision = 'allow_trial' AND (_days IS NULL OR _days < 1 OR _days > 90) THEN
        RAISE EXCEPTION 'days must be a whole number between 1 and 90' USING ERRCODE = '22023';
    END IF;
    _why := public.admin_billing_reason(_reason);

    SELECT verdict INTO _verdict FROM public.trial_checks WHERE tenant_id = _tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;

    IF _decision = 'allow_trial' THEN
        _extended := public.admin_extend_trial(_tenant_id, _days, _why, _admin_user_id, _actor_email, 'trial_check');
        IF (_extended->>'success')::boolean IS NOT TRUE THEN
            RETURN _extended;
        END IF;
    ELSIF _decision = 'end_trial' THEN
        IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = _tenant_id AND status = 'trial') THEN
            RETURN jsonb_build_object('success', false, 'error', 'not_trial');
        END IF;
        _ended := public.trial_check_end_trial(_tenant_id);
    END IF;

    UPDATE public.trial_checks
       SET staff_decision = _decision,
           staff_reason = _why,
           decided_by = _admin_user_id,
           decided_by_email = nullif(btrim(_actor_email), ''),
           decided_at = now(),
           trial_withheld_at = CASE
               WHEN _decision = 'allow_trial' THEN NULL
               WHEN _decision = 'end_trial' THEN coalesce(trial_withheld_at, now())
               ELSE trial_withheld_at
           END
     WHERE tenant_id = _tenant_id;

    INSERT INTO public.admin_activity_logs
        (admin_user_id, actor_email, admin_label, tenant_id, action, details)
    VALUES
        (_admin_user_id,
         nullif(btrim(_actor_email), ''),
         CASE WHEN _admin_user_id IS NULL AND nullif(btrim(_actor_email), '') IS NULL THEN 'system' END,
         _tenant_id,
         'trial_check_' || _decision,
         jsonb_build_object('reason', _why, 'verdict', _verdict, 'days', _days, 'trial_ended_now', _ended));

    RETURN jsonb_build_object('success', true, 'tenant_id', _tenant_id, 'decision', _decision);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_trial_check_decide(uuid,text,text,integer,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_trial_check_decide(uuid,text,text,integer,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_trial_check_decide_once(_request_id uuid, _tenant_id uuid, _decision text, _reason text, _days integer DEFAULT NULL::integer, _admin_user_id uuid DEFAULT NULL::uuid, _actor_email text DEFAULT NULL::text, _seen_decided_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _answer jsonb;
    _decided_at timestamptz;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_trial_check_decide_once is service-role only' USING ERRCODE = '42501';
    END IF;
    _answer := public.staff_action_seen(_request_id, _tenant_id, 'trial_check_decide');
    IF _answer IS NOT NULL THEN
        RETURN _answer;
    END IF;
    -- A store with no row is refused 'not_found' by admin_trial_check_decide.
    SELECT decided_at INTO _decided_at FROM public.trial_checks WHERE tenant_id = _tenant_id FOR UPDATE;
    IF FOUND AND _decided_at IS DISTINCT FROM _seen_decided_at THEN
        RETURN jsonb_build_object('success', false, 'error', 'decided_meanwhile');
    END IF;
    RETURN public.staff_action_keep(
        _request_id, _tenant_id, 'trial_check_decide',
        public.admin_trial_check_decide(_tenant_id, _decision, _reason, _days, _admin_user_id, _actor_email)
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_trial_check_decide_once(uuid,uuid,text,text,integer,uuid,text,timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_trial_check_decide_once(uuid,uuid,text,text,integer,uuid,text,timestamp with time zone) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_whatsapp_pause(p_tenant_id uuid, p_pause boolean, p_admin_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row public.whatsapp_sender_pauses%ROWTYPE;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_whatsapp_pause is service-role only' USING ERRCODE = '42501';
    END IF;
    IF p_admin_id IS NULL THEN
        RAISE EXCEPTION 'a staff member is required' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant_id) THEN
        RAISE EXCEPTION 'no such shop' USING ERRCODE = 'P0002';
    END IF;

    IF p_pause THEN
        INSERT INTO public.whatsapp_sender_pauses AS p (tenant_id, paused_at, reason, detail, paused_by)
        VALUES (p_tenant_id, now(), 'staff', '{}'::jsonb, p_admin_id)
        ON CONFLICT (tenant_id) DO UPDATE
           SET paused_at = excluded.paused_at, reason = excluded.reason, detail = excluded.detail,
               paused_by = excluded.paused_by, resumed_at = NULL, resumed_by = NULL
         WHERE p.resumed_at IS NOT NULL;
    ELSE
        UPDATE public.whatsapp_sender_pauses
           SET resumed_at = now(), resumed_by = p_admin_id
         WHERE tenant_id = p_tenant_id AND resumed_at IS NULL;
    END IF;

    SELECT * INTO _row FROM public.whatsapp_sender_pauses WHERE tenant_id = p_tenant_id;
    RETURN jsonb_build_object(
        'tenant_id', p_tenant_id,
        'paused', FOUND AND _row.resumed_at IS NULL,
        'reason', CASE WHEN FOUND AND _row.resumed_at IS NULL THEN _row.reason END,
        'paused_at', CASE WHEN FOUND AND _row.resumed_at IS NULL THEN _row.paused_at END
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_whatsapp_pause(uuid,boolean,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_whatsapp_pause(uuid,boolean,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_whatsapp_report(p_month date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _start timestamptz := date_trunc('month', p_month::timestamp) AT TIME ZONE 'Asia/Baghdad';
    _end timestamptz := (date_trunc('month', p_month::timestamp) + interval '1 month') AT TIME ZONE 'Asia/Baghdad';
    _shops jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_whatsapp_report is service-role only' USING ERRCODE = '42501';
    END IF;
    IF p_month IS NULL THEN
        RAISE EXCEPTION 'a month is required' USING ERRCODE = '22023';
    END IF;

    WITH ledger AS (
        SELECT c.tenant_id,
               count(*)::integer AS messages,
               count(*) FILTER (WHERE c.category = 'utility')::integer AS utility,
               count(*) FILTER (WHERE c.category = 'marketing')::integer AS marketing,
               coalesce(sum(c.charged_iqd) FILTER (WHERE c.paid_by = 'shop'), 0)::integer AS shop_paid_iqd,
               count(*) FILTER (WHERE c.paid_by = 'trial' AND c.category = 'utility')::integer AS trial_utility,
               count(*) FILTER (WHERE c.paid_by = 'trial' AND c.category = 'marketing')::integer AS trial_marketing,
               count(*) FILTER (WHERE c.paid_by = 'internal')::integer AS internal,
               count(*) FILTER (WHERE c.paid_by = 'unpaid')::integer AS unpaid
          FROM public.whatsapp_message_charges c
         WHERE c.created_at >= _start AND c.created_at < _end
         GROUP BY c.tenant_id
    ), health AS (
        SELECT * FROM public.whatsapp_shop_health(interval '24 hours')
    ), pauses AS (
        SELECT * FROM public.whatsapp_sender_pauses WHERE resumed_at IS NULL
    ), shops AS (
        SELECT tenant_id FROM ledger
        UNION SELECT tenant_id FROM health
        UNION SELECT tenant_id FROM pauses
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'tenant_id', t.id,
               'display_id', t.display_id,
               'name', t.business_name,
               'plan', t.plan::text,
               'status', t.status::text,
               'messages', coalesce(l.messages, 0),
               'utility', coalesce(l.utility, 0),
               'marketing', coalesce(l.marketing, 0),
               'shop_paid_iqd', coalesce(l.shop_paid_iqd, 0),
               'trial_utility', coalesce(l.trial_utility, 0),
               'trial_marketing', coalesce(l.trial_marketing, 0),
               'internal', coalesce(l.internal, 0),
               'unpaid', coalesce(l.unpaid, 0),
               'reached_24h', coalesce(h.reached, 0),
               'failed_24h', coalesce(h.failed, 0),
               'bad_24h', coalesce(h.bad, 0),
               'paused', p.tenant_id IS NOT NULL,
               'pause_reason', p.reason,
               'paused_at', p.paused_at)
             ORDER BY coalesce(l.messages, 0) DESC, t.display_id), '[]'::jsonb)
      INTO _shops
      FROM shops s
      JOIN public.tenants t ON t.id = s.tenant_id
      LEFT JOIN ledger l ON l.tenant_id = s.tenant_id
      LEFT JOIN health h ON h.tenant_id = s.tenant_id
      LEFT JOIN pauses p ON p.tenant_id = s.tenant_id;

    RETURN jsonb_build_object('month_start', _start, 'month_end', _end, 'shops', _shops);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_whatsapp_report(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_whatsapp_report(date) TO service_role;

CREATE OR REPLACE FUNCTION public.charge_wallet_atomic(_tenant_id uuid, _amount numeric, _description text DEFAULT 'Order charge'::text, _order_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN public.charge_wallet_core(_tenant_id, _amount, _description, _order_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.charge_wallet_atomic(uuid,numeric,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.charge_wallet_atomic(uuid,numeric,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.close_unopened_qi_payment(_id uuid, _outcome text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row public.qi_payments%ROWTYPE;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'close_unopened_qi_payment is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _outcome IS NULL OR _outcome NOT IN ('declined', 'card_dead', 'not_opened') THEN
        RETURN jsonb_build_object('success', false, 'error', 'bad_outcome');
    END IF;

    SELECT * INTO _row FROM public.qi_payments WHERE id = _id FOR UPDATE;
    IF NOT FOUND OR _row.qi_payment_id IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_unopened');
    END IF;
    IF _row.status <> 'created' THEN
        RETURN jsonb_build_object('success', true, 'status', _row.status, 'duplicate', true);
    END IF;

    IF _row.kind = 'auto_refill' AND _outcome <> 'not_opened' THEN
        PERFORM public.note_qi_auto_refill(_row, CASE _outcome WHEN 'declined' THEN 'failed' ELSE 'card_dead' END);
    END IF;
    UPDATE public.qi_payments SET status = 'failed', settled_at = now() WHERE id = _row.id;
    RETURN jsonb_build_object('success', true, 'status', 'failed');
END;
$function$;
REVOKE ALL ON FUNCTION public.close_unopened_qi_payment(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_unopened_qi_payment(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.create_after_sale_order(_tenant_id uuid, _original_order_id uuid, _kind text, _lines jsonb, _out_lines jsonb DEFAULT '[]'::jsonb, _fee_kept integer DEFAULT NULL::integer, _charge_fee boolean DEFAULT true, _reason text DEFAULT NULL::text, _notes text DEFAULT NULL::text, _changed_by_name text DEFAULT NULL::text, _reason_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _orig        public.orders%ROWTYPE;
    _items       jsonb;
    _n           integer;
    _paid_total  integer;
    _value_total numeric := 0;
    _alloc       integer := 0;
    _paid        integer[] := '{}';
    _line_qty    integer[] := '{}';
    _done_qty    integer[];
    _done_amt    integer[];
    _seen        integer[] := '{}';
    _i           integer;
    _l           jsonb;
    _idx         integer;
    _qty         integer;
    _remaining   integer;
    _amount      integer;
    _item        jsonb;
    _back        jsonb := '[]'::jsonb;
    _out         jsonb := '[]'::jsonb;
    _credit      integer := 0;
    _out_total   integer := 0;
    _fee         integer;
    _settings    jsonb;
    _pid         uuid;
    _vid         uuid;
    _price       integer;
    _name        text;
    _image       text;
    _tag         text;
    _vname       text;
    _prefix      text;
    _base        text;
    _seq         integer;
    _order_no    text;
    _child       jsonb;
    _child_id    uuid;
BEGIN
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'create_after_sale_order: tenant_id is required' USING ERRCODE = '22023';
    END IF;
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
    END IF;
    IF _kind NOT IN ('refund', 'replacement') THEN
        RAISE EXCEPTION 'kind must be refund or replacement' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(_lines) = 0 THEN
        RAISE EXCEPTION 'at least one original line is required' USING ERRCODE = '22023';
    END IF;
    _out_lines := coalesce(_out_lines, '[]'::jsonb);
    IF jsonb_typeof(_out_lines) <> 'array' THEN
        RAISE EXCEPTION 'out lines must be an array' USING ERRCODE = '22023';
    END IF;
    IF _kind = 'replacement' AND jsonb_array_length(_out_lines) = 0 THEN
        RAISE EXCEPTION 'a replacement needs at least one new item' USING ERRCODE = '22023';
    END IF;
    IF _kind = 'refund' AND jsonb_array_length(_out_lines) > 0 THEN
        RAISE EXCEPTION 'a refund has no new items' USING ERRCODE = '22023';
    END IF;
    IF _reason_id IS NOT NULL THEN
        PERFORM 1 FROM public.order_reasons
         WHERE id = _reason_id AND (tenant_id = _tenant_id OR tenant_id IS NULL) AND kind = _kind;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'reason % is not a % reason of this store', _reason_id, _kind USING ERRCODE = '22023';
        END IF;
    END IF;
    IF _fee_kept IS NOT NULL AND _fee_kept < 0 THEN
        RAISE EXCEPTION 'fee kept cannot be negative' USING ERRCODE = '22023';
    END IF;

    -- The row lock serialises concurrent refunds/replacements of one original,
    -- so two of them can never both take the last unit of a line.
    SELECT * INTO _orig FROM public.orders
     WHERE id = _original_order_id AND tenant_id = _tenant_id
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'original order % is not an order of this tenant', _original_order_id USING ERRCODE = '23503';
    END IF;
    IF _orig.status NOT IN ('delivered', 'completed') THEN
        RAISE EXCEPTION 'only a delivered order can be refunded or replaced (status %)', _orig.status USING ERRCODE = '22023';
    END IF;
    IF _orig.is_return OR _orig.is_replacement THEN
        RAISE EXCEPTION 'start from the original sale, not from a refund or replacement order' USING ERRCODE = '22023';
    END IF;

    _items := CASE WHEN jsonb_typeof(_orig.items) = 'array' THEN _orig.items ELSE '[]'::jsonb END;
    _n := jsonb_array_length(_items);
    IF _n = 0 THEN
        RAISE EXCEPTION 'the original order has no items' USING ERRCODE = '22023';
    END IF;

    -- What the customer paid per line (arrays are 1-based; line index i is i+1).
    _paid_total := greatest(0, round(coalesce(_orig.price, 0))::integer);
    FOR _i IN 0 .. _n - 1 LOOP
        _item := _items->_i;
        _line_qty := _line_qty || greatest(0, round(coalesce((_item->>'quantity')::numeric, 0))::integer);
        _value_total := _value_total
            + greatest(0, coalesce((_item->>'price')::numeric, 0)) * _line_qty[_i + 1];
    END LOOP;
    FOR _i IN 0 .. _n - 1 LOOP
        _item := _items->_i;
        IF _i = _n - 1 THEN
            _amount := _paid_total - _alloc;
        ELSIF _value_total = 0 THEN
            _amount := 0;
        ELSE
            _amount := round(_paid_total
                * greatest(0, coalesce((_item->>'price')::numeric, 0)) * _line_qty[_i + 1]
                / _value_total)::integer;
        END IF;
        _alloc := _alloc + _amount;
        _paid := _paid || _amount;
    END LOOP;

    -- Units and money already taken back per line, by live children. A child
    -- that was cancelled, failed or rejected moved no goods and no money.
    _done_qty := array_fill(0, ARRAY[_n]);
    _done_amt := array_fill(0, ARRAY[_n]);
    FOR _l IN
        SELECT jsonb_build_object('i', a.original_line_index, 'q', sum(a.qty), 'a', sum(a.amount))
          FROM public.after_sale_items a
          JOIN public.orders c ON c.id = a.order_id
         WHERE a.original_order_id = _orig.id AND a.direction = 'back'
           AND c.status NOT IN ('cancelled', 'refund_failed', 'rejected')
         GROUP BY a.original_line_index
    LOOP
        _idx := (_l->>'i')::integer;
        IF _idx < _n THEN
            _done_qty[_idx + 1] := (_l->>'q')::integer;
            _done_amt[_idx + 1] := (_l->>'a')::integer;
        END IF;
    END LOOP;
    -- Children created before these tables have only their items: count their
    -- units against the matching line, valued at that line's unit share.
    FOR _l IN
        SELECT e
          FROM public.orders c
          CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.items) = 'array' THEN c.items ELSE '[]'::jsonb END) e
         WHERE c.original_order_id = _orig.id AND c.tenant_id = _tenant_id
           AND c.status NOT IN ('cancelled', 'refund_failed', 'rejected')
           AND NOT EXISTS (SELECT 1 FROM public.after_sale_items a WHERE a.order_id = c.id)
           AND (c.is_return OR c.is_replacement)
    LOOP
        FOR _i IN 0 .. _n - 1 LOOP
            _item := _items->_i;
            IF coalesce(nullif(_l->>'variant_id', ''), nullif(_l->>'product_id', ''), _l->>'name')
               = coalesce(nullif(_item->>'variant_id', ''), nullif(_item->>'product_id', ''), _item->>'name') THEN
                _qty := least(greatest(0, round(coalesce((_l->>'quantity')::numeric, 0))::integer),
                              _line_qty[_i + 1] - _done_qty[_i + 1]);
                IF _qty > 0 THEN
                    _done_amt[_i + 1] := _done_amt[_i + 1]
                        + round(_paid[_i + 1]::numeric * _qty / _line_qty[_i + 1])::integer;
                    _done_qty[_i + 1] := _done_qty[_i + 1] + _qty;
                END IF;
                EXIT;
            END IF;
        END LOOP;
    END LOOP;

    -- Lines coming back.
    FOR _l IN SELECT value FROM jsonb_array_elements(_lines) LOOP
        _idx := (_l->>'original_line')::integer;
        _qty := (_l->>'qty')::integer;
        IF _idx IS NULL OR _idx < 0 OR _idx >= _n THEN
            RAISE EXCEPTION 'original line % does not exist', _l->>'original_line' USING ERRCODE = '22023';
        END IF;
        IF _idx = ANY(_seen) THEN
            RAISE EXCEPTION 'original line % is listed twice', _idx USING ERRCODE = '22023';
        END IF;
        _seen := _seen || _idx;
        _remaining := _line_qty[_idx + 1] - _done_qty[_idx + 1];
        IF _qty IS NULL OR _qty <= 0 OR _qty > _remaining THEN
            RAISE EXCEPTION 'line % : % unit(s) asked, % left to take back', _idx, coalesce(_qty, 0), _remaining
                USING ERRCODE = '22023';
        END IF;
        _amount := CASE WHEN _qty = _remaining
                        THEN _paid[_idx + 1] - _done_amt[_idx + 1]
                        ELSE round(_paid[_idx + 1]::numeric * _qty / _line_qty[_idx + 1])::integer END;
        _item := _items->_idx;
        _credit := _credit + _amount;
        _back := _back || jsonb_build_object(
            'idx', _idx, 'qty', _qty, 'amount', _amount,
            'expects_back', coalesce((_l->>'expects_back')::boolean, true),
            'product_id', nullif(_item->>'product_id', ''), 'variant_id', nullif(_item->>'variant_id', ''),
            'name', coalesce(nullif(_item->>'name', ''), 'Item'),
            'variant_name', nullif(btrim(_item->>'variant_name'), ''),
            'unit_price', greatest(0, round(coalesce((_item->>'price')::numeric, 0))::integer),
            'is_open_box', coalesce((_item->>'is_open_box')::boolean, false),
            'image_url', coalesce(_item->>'image_url', ''), 'tag_color', coalesce(_item->>'tag_color', '#22c55e'));
    END LOOP;

    -- New items going out: priced from this tenant's catalog, never the client.
    FOR _l IN SELECT value FROM jsonb_array_elements(_out_lines) LOOP
        _qty := (_l->>'qty')::integer;
        IF _qty IS NULL OR _qty <= 0 THEN
            RAISE EXCEPTION 'new item quantity must be at least 1' USING ERRCODE = '22023';
        END IF;
        _vid := nullif(_l->>'variant_id', '')::uuid;
        _pid := nullif(_l->>'product_id', '')::uuid;
        IF _vid IS NOT NULL THEN
            SELECT v.product_id, round(coalesce(v.price, p.price, 0))::integer,
                   coalesce(nullif(btrim(p.short_name), ''), p.name), nullif(btrim(v.name), ''),
                   coalesce(nullif(v.image_url, ''), p.image_url, ''), coalesce(p.tag_color, '#22c55e')
              INTO _pid, _price, _name, _vname, _image, _tag
              FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
             WHERE v.id = _vid AND v.tenant_id = _tenant_id AND p.tenant_id = _tenant_id;
        ELSIF _pid IS NOT NULL THEN
            -- A product sold in sizes or colours goes out as one of them: the
            -- packer needs the size, and its stock lives on the variant.
            IF EXISTS (SELECT 1 FROM public.product_variants v
                        WHERE v.product_id = _pid AND v.tenant_id = _tenant_id
                          AND v.is_enabled IS DISTINCT FROM false) THEN
                RAISE EXCEPTION 'pick the size or colour of the new item' USING ERRCODE = '22023';
            END IF;
            SELECT round(coalesce(p.price, 0))::integer, coalesce(nullif(btrim(p.short_name), ''), p.name),
                   coalesce(p.image_url, ''), coalesce(p.tag_color, '#22c55e')
              INTO _price, _name, _image, _tag
              FROM public.products p WHERE p.id = _pid AND p.tenant_id = _tenant_id;
        END IF;
        IF _price IS NULL THEN
            RAISE EXCEPTION 'new item is not a product of this store' USING ERRCODE = '42501';
        END IF;
        _out_total := _out_total + _price * _qty;
        _out := _out || jsonb_build_object('product_id', _pid, 'variant_id', _vid, 'name', _name,
                                           'variant_name', _vname,
                                           'unit_price', _price, 'qty', _qty,
                                           'image_url', _image, 'tag_color', _tag);
        _price := NULL;
        _vname := NULL;
    END LOOP;

    -- Fee kept: the tenant's default unless the merchant set one. A refund never
    -- goes below zero; a replacement keeps it only when the customer pays it.
    SELECT coalesce(settings->'after_sale', '{}'::jsonb) INTO _settings FROM public.tenants WHERE id = _tenant_id;
    _fee := coalesce(_fee_kept, (_settings->>'default_fee_kept')::integer, 0);
    IF _kind = 'refund' THEN
        _fee := least(_fee, _credit);
    ELSIF NOT _charge_fee THEN
        _fee := 0;
    END IF;

    -- RTN-/RPL-<original number>-<n>. sequence_number is per tenant but
    -- orders_order_id_key is UNIQUE(order_id) across ALL tenants, so the free
    -- n is looked for across all tenants. The lock makes two stores building
    -- the same base at once take turns instead of both picking the same n;
    -- only the number is read from other tenants' rows, nothing is returned.
    _prefix := CASE _kind WHEN 'refund' THEN 'RTN' ELSE 'RPL' END;
    _base := _prefix || '-' || coalesce(_orig.sequence_number::text, _orig.order_id) || '-';
    PERFORM pg_advisory_xact_lock(hashtextextended('create_after_sale_order:' || _base, 0));
    _seq := 1;
    WHILE EXISTS (SELECT 1 FROM public.orders WHERE order_id = _base || _seq) LOOP
        _seq := _seq + 1;
    END LOOP;
    _order_no := _base || _seq;

    _child := public.create_order_atomic(jsonb_build_object(
        'order_id', _order_no,
        'customer_name', _orig.customer_name,
        'phone', _orig.phone,
        'secondary_phone', _orig.secondary_phone,
        'city', _orig.city,
        'address_details', _orig.address_details,
        'governorate_code', _orig.governorate_code,
        'validated_governorate_code', _orig.validated_governorate_code,
        'source', coalesce(_orig.source, 'manual'),
        'items', CASE _kind
            WHEN 'refund' THEN (SELECT coalesce(jsonb_agg(jsonb_build_object(
                    'product_id', b->'product_id', 'variant_id', b->'variant_id', 'name', b->'name',
                    'variant_name', b->'variant_name',
                    'price', b->'unit_price', 'quantity', b->'qty', 'is_open_box', b->'is_open_box',
                    'image_url', b->'image_url', 'tag_color', b->'tag_color')), '[]'::jsonb)
                  FROM jsonb_array_elements(_back) b)
            ELSE (SELECT coalesce(jsonb_agg(jsonb_build_object(
                    'product_id', o->'product_id', 'variant_id', o->'variant_id', 'name', o->'name',
                    'variant_name', o->'variant_name',
                    'price', o->'unit_price', 'quantity', o->'qty',
                    'image_url', o->'image_url', 'tag_color', o->'tag_color')), '[]'::jsonb)
                  FROM jsonb_array_elements(_out) o)
            END,
        'price', _out_total - _credit,
        'delivery_fee', _fee,
        'status', CASE _kind WHEN 'refund' THEN 'return_pending' ELSE 'confirmed' END,
        'priority', 'high',
        'payment_status', 'cod',
        'is_return', _kind = 'refund',
        'is_replacement', _kind = 'replacement',
        'original_order_id', _orig.id,
        'notes', _notes,
        'rejection_reason', _reason,
        'last_status_changed_by_name', _changed_by_name
    ), _tenant_id);
    _child_id := (_child->>'id')::uuid;
    IF _reason_id IS NOT NULL THEN
        -- create_order_atomic does not take reason_id; Settings counts reason usage from it.
        UPDATE public.orders SET reason_id = _reason_id WHERE id = _child_id;
        _child := _child || jsonb_build_object('reason_id', _reason_id);
    END IF;

    INSERT INTO public.after_sale_items
        (tenant_id, order_id, original_order_id, direction, original_line_index, product_id, variant_id,
         name, variant_name, unit_price, qty, amount, expects_back)
    SELECT _tenant_id, _child_id, _orig.id, 'back', (b->>'idx')::integer,
           (b->>'product_id')::uuid, (b->>'variant_id')::uuid, b->>'name', b->>'variant_name',
           (b->>'unit_price')::integer, (b->>'qty')::integer, (b->>'amount')::integer,
           (b->>'expects_back')::boolean
      FROM jsonb_array_elements(_back) b;

    INSERT INTO public.after_sale_items
        (tenant_id, order_id, original_order_id, direction, original_line_index, product_id, variant_id,
         name, variant_name, unit_price, qty, amount, expects_back)
    SELECT _tenant_id, _child_id, _orig.id, 'out', NULL,
           (o->>'product_id')::uuid, (o->>'variant_id')::uuid, o->>'name', o->>'variant_name',
           (o->>'unit_price')::integer, (o->>'qty')::integer,
           (o->>'unit_price')::integer * (o->>'qty')::integer, false
      FROM jsonb_array_elements(_out) o;

    IF _fee > 0 THEN
        INSERT INTO public.after_sale_adjustments (tenant_id, order_id, kind, amount)
        VALUES (_tenant_id, _child_id, 'delivery_fee_kept', _fee);
    END IF;

    RETURN _child || jsonb_build_object(
        'after_sale', jsonb_build_object(
            'kind', _kind, 'credit', _credit, 'out_total', _out_total, 'fee_kept', _fee,
            'courier_amount', _out_total - _credit + _fee));
END;
$function$;
REVOKE ALL ON FUNCTION public.create_after_sale_order(uuid,uuid,text,jsonb,jsonb,integer,boolean,text,text,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_after_sale_order(uuid,uuid,text,jsonb,jsonb,integer,boolean,text,text,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.decide_wallet_topup_request(_request_id uuid, _approve boolean, _admin_id uuid, _amount integer DEFAULT NULL::integer, _reason text DEFAULT NULL::text, _may_add_more boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _req public.wallet_topup_requests%ROWTYPE;
    _credit integer;
    _why text := nullif(btrim(_reason), '');
    _topup jsonb;
    _no integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'decide_wallet_topup_request is service-role only' USING ERRCODE = '42501';
    END IF;
    IF _admin_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'admin_required');
    END IF;

    SELECT * INTO _req FROM public.wallet_topup_requests WHERE id = _request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _req.decided_at IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_decided', 'outcome', _req.outcome);
    END IF;

    IF _approve THEN
        _credit := coalesce(_amount, _req.amount_iqd);
        IF _credit NOT BETWEEN 1000 AND 10000000 THEN
            RETURN jsonb_build_object('success', false, 'error', 'bad_amount');
        END IF;
        -- More than the shop said it sent is a plain top-up: super admins only.
        IF _credit > _req.amount_iqd AND _may_add_more IS NOT TRUE THEN
            RETURN jsonb_build_object('success', false, 'error', 'over_asked');
        END IF;
        _topup := public.admin_topup_wallet(
            _req.tenant_id, _credit,
            CASE _req.method WHEN 'zain_cash' THEN 'Top-up by Zain Cash' ELSE 'Top-up by Qi' END,
            _admin_id, _req.method, 'topup_request:' || _req.id::text);
        IF coalesce((_topup->>'success')::boolean, false) IS NOT TRUE THEN
            RETURN jsonb_build_object('success', false, 'error', coalesce(_topup->>'error', 'topup_failed'));
        END IF;
        _no := nextval('public.payment_receipt_no_seq');
    ELSIF _why IS NULL OR char_length(_why) NOT BETWEEN 3 AND 300 THEN
        RETURN jsonb_build_object('success', false, 'error', 'reason_required');
    END IF;

    UPDATE public.wallet_topup_requests
       SET decided_at = now(), decided_by = _admin_id,
           outcome = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
           credited_iqd = CASE WHEN _approve THEN _credit END,
           receipt_no = _no,
           reject_reason = CASE WHEN _approve THEN NULL ELSE _why END
     WHERE id = _req.id;

    INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
    VALUES (_req.tenant_id,
            CASE WHEN _approve THEN 'wallet.topup_approved' ELSE 'wallet.topup_rejected' END,
            'finance', 'tenant', NULL,
            CASE WHEN _approve
                 THEN jsonb_build_object('amount', _credit, 'asked', _req.amount_iqd, 'receipt_no', _no)
                 ELSE jsonb_build_object('amount', _req.amount_iqd, 'reason', _why) END,
            'high', 'wallet.topup:' || _req.id::text);

    RETURN jsonb_build_object(
        'success', true,
        'outcome', CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
        'credited', _credit,
        'receipt_no', _no,
        'new_balance', _topup->'new_balance');
END;
$function$;
REVOKE ALL ON FUNCTION public.decide_wallet_topup_request(uuid,boolean,uuid,integer,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_wallet_topup_request(uuid,boolean,uuid,integer,text,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.get_customer_order_counts(_tenant_id uuid, _phones text[])
 RETURNS TABLE(normalized_phone text, order_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN QUERY
    WITH wanted AS (
        SELECT DISTINCT public.normalize_phone_for_search(p) AS np
          FROM unnest(coalesce(_phones, '{}'::text[])) p
         WHERE p IS NOT NULL AND p <> ''
    )
    SELECT w.np,
           (SELECT count(DISTINCT public.order_base_id(o.order_id))::int
              FROM public.orders o
             WHERE o.tenant_id = _tenant_id
               AND o.is_archived = false
               AND o.deleted_at IS NULL
               AND o.is_return = false
               AND public.normalize_phone_for_search(o.phone) = w.np)
      FROM wanted w;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_customer_order_counts(uuid,text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_order_counts(uuid,text[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_order_duplicate_flags(_tenant_id uuid, _order_ids uuid[])
 RETURNS TABLE(order_id uuid, has_duplicates boolean, previous_order jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN QUERY
    WITH targets AS (
        SELECT o.id, o.created_at, o.is_return,
               public.normalize_phone_for_search(o.phone) AS np,
               ARRAY(
                   SELECT lower(it->>'name')
                     FROM jsonb_array_elements(
                            CASE WHEN jsonb_typeof(o.items)='array' THEN o.items ELSE '[]'::jsonb END) it
                    WHERE it->>'name' IS NOT NULL AND it->>'name' <> ''
               ) AS item_names
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id
           AND o.id = ANY(_order_ids)
    )
    SELECT t.id,
           EXISTS (
               SELECT 1
                 FROM public.orders c
                WHERE c.tenant_id = _tenant_id
                  AND public.normalize_phone_for_search(c.phone) = t.np
                  AND c.id <> t.id
                  AND c.is_return = false
                  AND c.deleted_at IS NULL
                  AND (
                        c.created_at BETWEEN t.created_at - interval '72 hours'
                                         AND t.created_at + interval '72 hours'
                     OR (
                        c.created_at BETWEEN t.created_at - interval '7 days'
                                         AND t.created_at + interval '7 days'
                        AND cardinality(t.item_names) > 0
                        AND EXISTS (
                            SELECT 1
                              FROM jsonb_array_elements(
                                     CASE WHEN jsonb_typeof(c.items)='array' THEN c.items ELSE '[]'::jsonb END) cit,
                                   unnest(t.item_names) tname
                             WHERE lower(cit->>'name') LIKE '%' || tname || '%'
                                OR tname LIKE '%' || lower(cit->>'name') || '%'
                        )
                     )
                  )
           ) AS has_duplicates,
           CASE WHEN t.is_return THEN NULL ELSE (
               SELECT public.mask_order_margin(to_jsonb(p.*), p.tenant_id)
                 FROM public.orders p
                WHERE p.tenant_id = _tenant_id
                  AND public.normalize_phone_for_search(p.phone) = t.np
                  AND p.id <> t.id
                  AND p.is_return = false
                  AND p.deleted_at IS NULL
                ORDER BY p.created_at DESC
                LIMIT 1
           ) END AS previous_order
      FROM targets t;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_order_duplicate_flags(uuid,uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_order_duplicate_flags(uuid,uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_orders_aggregates(_tenant_id uuid, _date_from date DEFAULT NULL::date, _date_to date DEFAULT NULL::date, _city text DEFAULT NULL::text, _product text DEFAULT NULL::text, _priority text DEFAULT NULL::text, _payment_status text DEFAULT NULL::text, _is_return boolean DEFAULT NULL::boolean, _order_type text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _today date := (timezone('Asia/Baghdad', now()))::date;
    -- Baghdad midnights bounding the window: created_at >= _from_ts AND < _to_ts.
    _from_ts timestamptz := CASE WHEN _date_from IS NULL THEN NULL ELSE _date_from::timestamp AT TIME ZONE 'Asia/Baghdad' END;
    _to_ts timestamptz := CASE WHEN _date_to IS NULL THEN NULL ELSE (_date_to + 1)::timestamp AT TIME ZONE 'Asia/Baghdad' END;
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
        END IF;
    END IF;

    WITH scope AS (
        SELECT o.status, o.price, o.created_at, o.is_return, o.priority, o.needs_attention,
               coalesce(o.is_test, false) AS is_test,
               coalesce(o.delivered_at, o.completed_at) AS realized_at
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id
           AND o.is_archived = false
           AND o.deleted_at IS NULL
           AND (CASE WHEN _order_type = 'take' THEN o.take_kind IS NOT NULL ELSE o.take_kind IS NULL END)
           AND (_from_ts IS NULL OR o.created_at >= _from_ts)
           AND (_to_ts   IS NULL OR o.created_at <  _to_ts)
           AND (_city IS NULL OR o.city = _city)
           AND (_priority IS NULL OR o.priority = _priority)
           AND (_payment_status IS NULL OR o.payment_status::text = _payment_status)
           AND (_is_return IS NULL OR o.is_return = _is_return)
           AND (_order_type IS NULL
                OR (_order_type = 'take')
                OR (_order_type = 'refund' AND o.is_return = true)
                OR (_order_type = 'replacement' AND (o.is_replacement = true OR o.order_id LIKE 'RPL-%'))
                OR (_order_type = 'abandoned_cart' AND o.abandoned_cart_at IS NOT NULL
                    AND o.status <> 'pending_checkout'
                    AND o.abandoned_cart_outcome IN ('contacted', 'returned')))
           AND (_product IS NULL OR EXISTS (
                 SELECT 1 FROM jsonb_array_elements(
                            CASE WHEN jsonb_typeof(o.items)='array' THEN o.items ELSE '[]'::jsonb END) it
                  WHERE lower(it->>'name') LIKE '%' || lower(_product) || '%'))
    ), counts AS (
        SELECT jsonb_build_object(
            'all',              count(*),
            'new',              count(*) FILTER (WHERE status = 'new'),
            'contacted',        count(*) FILTER (WHERE status = 'contacted'),
            'confirmed',        count(*) FILTER (WHERE status IN ('confirmed','return_pending')),
            'cancelled',        count(*) FILTER (WHERE status = 'cancelled'),
            'in_transit',       count(*) FILTER (WHERE status = 'in_transit'),
            'delivered',        count(*) FILTER (WHERE status = 'delivered'),
            'completed',        count(*) FILTER (WHERE status = 'completed'),
            'rejected',         count(*) FILTER (WHERE status = 'rejected'),
            'no_response',      count(*) FILTER (WHERE status = 'no_response'),
            'return_pending',   count(*) FILTER (WHERE status = 'return_pending'),
            'refund_delivered', count(*) FILTER (WHERE status = 'refund_delivered'),
            'refund_failed',    count(*) FILTER (WHERE status = 'refund_failed'),
            'refunds',          count(*) FILTER (WHERE status IN ('return_pending','refund_delivered','refund_failed')),
            'pending_checkout', count(*) FILTER (WHERE status = 'pending_checkout'),
            'suspended',        count(*) FILTER (WHERE status = 'suspended')
        ) AS v,
        count(*) FILTER (WHERE needs_attention = true OR status = 'rejected') AS risk,
        jsonb_build_object(
            'totalOrders',   count(*),
            'todayOrders',   count(*) FILTER (WHERE (timezone('Asia/Baghdad', created_at))::date = _today),
            'totalRevenue',  coalesce(sum(price) FILTER (
                                 WHERE status IN ('delivered', 'completed')
                                   AND NOT coalesce(is_return, false) AND NOT is_test), 0),
            'todayRevenue',  coalesce(sum(price) FILTER (
                                 WHERE (timezone('Asia/Baghdad', realized_at))::date = _today
                                   AND status IN ('delivered', 'completed')
                                   AND NOT coalesce(is_return, false) AND NOT is_test), 0),
            'averageOrderValue', CASE WHEN count(*) > 0 THEN round(coalesce(sum(price),0) / count(*)) ELSE 0 END,
            'conversionRate', CASE WHEN count(*) > 0
                                   THEN round((count(*) FILTER (WHERE status IN ('confirmed','delivered','completed')))::numeric * 100 / count(*), 1)
                                   ELSE 0 END,
            'urgentOrders',        count(*) FILTER (WHERE priority = 'urgent'),
            'noResponseOrders',    count(*) FILTER (WHERE status = 'no_response'),
            'returnPendingOrders', count(*) FILTER (WHERE status = 'return_pending'),
            'pendingCount',        count(*) FILTER (WHERE status IN ('new','contacted')),
            'totalProcessed',      count(*) FILTER (WHERE status = 'delivered')
        ) AS st
        FROM scope
    ), city_opts AS (
        SELECT coalesce(jsonb_agg(DISTINCT o.city), '[]'::jsonb) AS v
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id AND o.is_archived = false AND o.deleted_at IS NULL
           AND (_from_ts IS NULL OR o.created_at >= _from_ts)
           AND (_to_ts   IS NULL OR o.created_at <  _to_ts)
           AND o.city IS NOT NULL AND o.city <> ''
    ), product_opts AS (
        SELECT coalesce(jsonb_agg(DISTINCT it->>'name'), '[]'::jsonb) AS v
          FROM public.orders o,
               jsonb_array_elements(CASE WHEN jsonb_typeof(o.items)='array' THEN o.items ELSE '[]'::jsonb END) it
         WHERE o.tenant_id = _tenant_id AND o.is_archived = false AND o.deleted_at IS NULL
           AND (_from_ts IS NULL OR o.created_at >= _from_ts)
           AND (_to_ts   IS NULL OR o.created_at <  _to_ts)
           AND it->>'name' IS NOT NULL AND it->>'name' <> ''
    )
    SELECT jsonb_build_object(
        'status_counts', counts.v,
        'stats', counts.st,
        'cities', city_opts.v,
        'products', product_opts.v,
        'total_risk_count', counts.risk
    ) INTO _result
    FROM counts, city_opts, product_opts;

    RETURN _result;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_orders_aggregates(uuid,date,date,text,text,text,text,boolean,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_orders_aggregates(uuid,date,date,text,text,text,text,boolean,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.merge_orders_atomic(_keep_order_id uuid, _archive_order_id uuid, _tenant_id uuid DEFAULT NULL::uuid, _changed_by text DEFAULT 'System'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _keep record;
    _archive record;
    _combined_items jsonb;
    _combined_price numeric;
    _combined_discount numeric;
    _combined_delivery numeric;
    _combined_notes text;
    _result jsonb;
    _merge_log_id uuid;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    IF _keep_order_id = _archive_order_id THEN
        RAISE EXCEPTION 'Cannot merge an order into itself' USING ERRCODE = '22023';
    END IF;

    PERFORM 1 FROM public.orders
     WHERE id IN (_keep_order_id, _archive_order_id)
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
     ORDER BY id
       FOR UPDATE;

    SELECT * INTO _keep FROM public.orders
     WHERE id = _keep_order_id AND (_tenant_id IS NULL OR tenant_id = _tenant_id);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Kept order not found in this tenant';
    END IF;

    SELECT * INTO _archive FROM public.orders
     WHERE id = _archive_order_id AND (_tenant_id IS NULL OR tenant_id = _tenant_id);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Duplicate order not found in this tenant';
    END IF;

    IF _archive.is_archived THEN
        RAISE EXCEPTION 'Duplicate order is already archived' USING ERRCODE = '22023';
    END IF;

    IF _keep.is_archived THEN
        RAISE EXCEPTION 'Kept order is archived - cannot merge into it' USING ERRCODE = '22023';
    END IF;

    WITH src AS (
        SELECT i.value AS item, 0 AS side, i.ordinality AS pos
          FROM jsonb_array_elements(
                 CASE WHEN jsonb_typeof(_keep.items) = 'array' THEN _keep.items ELSE '[]'::jsonb END
               ) WITH ORDINALITY AS i(value, ordinality)
        UNION ALL
        SELECT i.value, 1, i.ordinality
          FROM jsonb_array_elements(
                 CASE WHEN jsonb_typeof(_archive.items) = 'array' THEN _archive.items ELSE '[]'::jsonb END
               ) WITH ORDINALITY AS i(value, ordinality)
    ), keyed AS (
        SELECT coalesce(item->>'product_id', item->>'sku', item->>'name') AS merge_key,
               item, side, pos,
               coalesce(NULLIF(item->>'quantity','')::numeric, 1) AS qty
          FROM src
    ), agg AS (
        SELECT merge_key,
               min(side * 100000 + pos) AS sort_key,
               sum(qty) AS total_qty,
               (array_agg(item ORDER BY side, pos))[1] AS base_item
          FROM keyed
         GROUP BY merge_key
    )
    SELECT coalesce(
             jsonb_agg(jsonb_set(base_item, '{quantity}', to_jsonb(total_qty)) ORDER BY sort_key),
             '[]'::jsonb)
      INTO _combined_items
      FROM agg;

    _combined_price    := coalesce(_keep.price, 0) + coalesce(_archive.price, 0);
    _combined_discount := coalesce(_keep.discount_amount, 0) + coalesce(_archive.discount_amount, 0);
    _combined_delivery := greatest(coalesce(_keep.delivery_fee, 0), coalesce(_archive.delivery_fee, 0));

    _combined_notes := NULLIF(
        concat_ws(' | ', NULLIF(_keep.notes, ''), NULLIF(_archive.notes, '')), '');

    -- WF-2: capture exactly what the two UPDATEs below are about to overwrite,
    -- in the same transaction, so the merge can be reversed.
    INSERT INTO public.order_merge_log
        (tenant_id, keep_order_id, archive_order_id, keep_before, archive_before, merged_by)
    VALUES (
        coalesce(_tenant_id, _keep.tenant_id),
        _keep_order_id,
        _archive_order_id,
        jsonb_build_object(
            'items', _keep.items,
            'price', _keep.price,
            'discount_amount', _keep.discount_amount,
            'delivery_fee', _keep.delivery_fee,
            'notes', _keep.notes
        ),
        jsonb_build_object(
            'is_archived', _archive.is_archived,
            'status', _archive.status,
            'rejection_reason', _archive.rejection_reason,
            'notes', _archive.notes
        ),
        _changed_by
    )
    RETURNING id INTO _merge_log_id;

    UPDATE public.orders
       SET items           = _combined_items,
           price           = _combined_price,
           discount_amount = _combined_discount,
           delivery_fee    = _combined_delivery,
           notes           = coalesce(_combined_notes, _keep.notes)
     WHERE id = _keep_order_id;

    UPDATE public.orders
       SET is_archived      = true,
           status           = 'rejected',
           rejection_reason = 'duplicate_merged',
           notes            = trim(concat('[مدمج مع #', _keep.order_id, '] ', coalesce(_archive.notes, '')))
     WHERE id = _archive_order_id;

    INSERT INTO public.order_status_history
        (order_id, changed_by, from_status, to_status, notes, tenant_id)
    VALUES
        (_keep_order_id, _changed_by, _keep.status, _keep.status,
         concat('Merged with #', _archive.order_id), _keep.tenant_id),
        (_archive_order_id, _changed_by, _archive.status, 'rejected',
         concat('Merged into #', _keep.order_id), _archive.tenant_id);

    SELECT public.mask_order_margin(to_jsonb(o.*), o.tenant_id) || jsonb_build_object('merge_log_id', _merge_log_id)
      INTO _result FROM public.orders o WHERE o.id = _keep_order_id;
    RETURN _result;
END;
$function$;
REVOKE ALL ON FUNCTION public.merge_orders_atomic(uuid,uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merge_orders_atomic(uuid,uuid,uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.process_return(_order_id uuid, _tenant_id uuid, _reason_label text, _changed_by_name text, _changed_by_avatar text, _destinations jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_prev_status text;
    v_order_tenant uuid;
    d    jsonb;
    pid  uuid;
    vid  uuid;
    qty  integer;
    dest text;
BEGIN

    -- >>> SEC-4 GUARD
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    -- <<< SEC-4 GUARD
    SELECT status, tenant_id INTO v_prev_status, v_order_tenant
      FROM public.orders WHERE id = _order_id AND tenant_id = _tenant_id
       FOR UPDATE;

    IF v_prev_status IS NULL THEN
        RAISE EXCEPTION 'order % not found', _order_id;
    END IF;

    IF v_order_tenant IS DISTINCT FROM _tenant_id THEN
        RAISE EXCEPTION 'order not found in this store' USING ERRCODE = 'P0002';
    END IF;

    -- Already processed? The order row is locked above, so a concurrent second call
    -- waits here and then sees the first call's ledger rows. Judged by the ledger, not
    -- by status: an order can be 'rejected' for other reasons, and undo_return leaves
    -- the original return:% rows in place and adds undo_return:% rows after them.
    IF coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'return:%'),
           '-infinity'::timestamptz
       ) > coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'undo_return:%'),
           '-infinity'::timestamptz
       ) THEN
        RAISE EXCEPTION 'process_return: order % already processed', _order_id
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.orders
       SET status = 'rejected',
           rejection_reason = _reason_label,
           last_status_changed_by_name = _changed_by_name,
           last_status_changed_by_avatar = _changed_by_avatar,
           updated_at = now()
     WHERE id = _order_id;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, v_prev_status, 'rejected', now(), _reason_label, _changed_by_name, _tenant_id);

    IF _destinations IS NOT NULL AND jsonb_typeof(_destinations) = 'array' THEN
        FOR d IN SELECT value FROM jsonb_array_elements(_destinations)
        LOOP
            qty  := COALESCE(round((d->>'quantity')::numeric)::integer, 0);
            dest := d->>'dest';
            IF qty <= 0 THEN CONTINUE; END IF;

            vid := NULL; pid := NULL;
            IF nullif(d->>'variant_id','') IS NOT NULL
               AND (d->>'variant_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
                vid := (d->>'variant_id')::uuid;
            ELSIF nullif(d->>'product_id','') IS NOT NULL
                  AND (d->>'product_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
                pid := (d->>'product_id')::uuid;
            ELSE
                CONTINUE;
            END IF;

            -- F-001: the goods being routed must be this tenant's. Raising
            -- rolls back the whole return, status change included.
            IF vid IS NOT NULL THEN
                PERFORM 1 FROM public.product_variants WHERE id = vid AND tenant_id = _tenant_id;
            ELSE
                PERFORM 1 FROM public.products WHERE id = pid AND tenant_id = _tenant_id;
            END IF;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'process_return: % % does not belong to tenant %',
                    CASE WHEN vid IS NOT NULL THEN 'variant' ELSE 'product' END,
                    coalesce(vid, pid), _tenant_id
                    USING ERRCODE = '42501';
            END IF;

            IF dest = 'write_off' THEN
                IF vid IS NOT NULL THEN
                    UPDATE public.product_variants SET stock_quantity = GREATEST(0, stock_quantity - qty)
                     WHERE id = vid AND tenant_id = _tenant_id;
                ELSE
                    UPDATE public.products         SET stock_quantity = GREATEST(0, stock_quantity - qty)
                     WHERE id = pid AND tenant_id = _tenant_id;
                END IF;
                INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
                VALUES (_tenant_id, pid, vid, _order_id, 0, -qty, 0, 'return:write_off');

            ELSIF dest = 'open_box' THEN
                IF vid IS NOT NULL THEN
                    UPDATE public.product_variants
                       SET stock_quantity    = GREATEST(0, stock_quantity - qty),
                           open_box_quantity = COALESCE(open_box_quantity,0) + qty
                     WHERE id = vid AND tenant_id = _tenant_id;
                ELSE
                    UPDATE public.products
                       SET stock_quantity    = GREATEST(0, stock_quantity - qty),
                           open_box_quantity = COALESCE(open_box_quantity,0) + qty
                     WHERE id = pid AND tenant_id = _tenant_id;
                END IF;
                INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
                VALUES (_tenant_id, pid, vid, _order_id, 0, -qty, qty, 'return:open_box');

            ELSE
                INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
                VALUES (_tenant_id, pid, vid, _order_id, 0, 0, 0, 'return:restock');
            END IF;
        END LOOP;
    END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.process_return(uuid,uuid,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_return(uuid,uuid,text,text,text,jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.receive_after_sale_item(_tenant_id uuid, _item_id uuid, _condition text, _note text DEFAULT NULL::text, _received_by text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row  public.after_sale_items%ROWTYPE;
    _disp text;
BEGIN
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'receive_after_sale_item: tenant_id is required' USING ERRCODE = '22023';
    END IF;
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND (_tenant_id NOT IN (SELECT public.get_user_tenant_ids())
            OR NOT public.has_tenant_permission(_tenant_id, 'orders.edit')) THEN
        RAISE EXCEPTION 'Unauthorized: orders.edit permission required' USING ERRCODE = '42501';
    END IF;
    _disp := CASE _condition
        WHEN 'sealed' THEN 'restock'
        WHEN 'opened_usable' THEN 'open_box'
        WHEN 'damaged' THEN 'write_off'
        WHEN 'missing' THEN 'not_returned'
    END;
    IF _disp IS NULL THEN
        RAISE EXCEPTION 'condition must be sealed, opened_usable, damaged or missing' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _row FROM public.after_sale_items
     WHERE id = _item_id AND tenant_id = _tenant_id
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'after-sale line % not found', _item_id USING ERRCODE = '23503';
    END IF;
    IF _row.direction <> 'back' OR NOT _row.expects_back THEN
        RAISE EXCEPTION 'this line is not expected back' USING ERRCODE = '22023';
    END IF;
    IF _row.disposition IS NOT NULL THEN
        RAISE EXCEPTION 'this line was already received' USING ERRCODE = '22023';
    END IF;

    IF _disp IN ('restock', 'open_box') AND coalesce(_row.variant_id, _row.product_id) IS NOT NULL THEN
        IF _row.variant_id IS NOT NULL THEN
            UPDATE public.product_variants
               SET stock_quantity    = stock_quantity + CASE WHEN _disp = 'restock' THEN _row.qty ELSE 0 END,
                   open_box_quantity = coalesce(open_box_quantity, 0) + CASE WHEN _disp = 'open_box' THEN _row.qty ELSE 0 END
             WHERE id = _row.variant_id AND tenant_id = _tenant_id;
        ELSE
            UPDATE public.products
               SET stock_quantity    = stock_quantity + CASE WHEN _disp = 'restock' THEN _row.qty ELSE 0 END,
                   open_box_quantity = coalesce(open_box_quantity, 0) + CASE WHEN _disp = 'open_box' THEN _row.qty ELSE 0 END
             WHERE id = _row.product_id AND tenant_id = _tenant_id;
        END IF;
        IF FOUND THEN
            INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
            VALUES (_tenant_id, CASE WHEN _row.variant_id IS NULL THEN _row.product_id END, _row.variant_id, _row.order_id, 0,
                    CASE WHEN _disp = 'restock' THEN _row.qty ELSE 0 END,
                    CASE WHEN _disp = 'open_box' THEN _row.qty ELSE 0 END,
                    'after_sale:' || _disp);
        END IF;
    END IF;

    UPDATE public.after_sale_items
       SET condition = CASE WHEN _disp = 'not_returned' THEN NULL ELSE _condition END,
           disposition = _disp,
           received_at = CASE WHEN _disp = 'not_returned' THEN NULL ELSE now() END,
           received_by = _received_by,
           inspected_note = _note
     WHERE id = _item_id
    RETURNING * INTO _row;

    RETURN to_jsonb(_row);
END;
$function$;
REVOKE ALL ON FUNCTION public.receive_after_sale_item(uuid,uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receive_after_sale_item(uuid,uuid,text,text,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.renew_subscription_atomic(_subscription_id uuid, _expected_period_end timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'renew_subscription_atomic is service-role only' USING ERRCODE = '42501';
    END IF;
    RETURN public.renew_subscription_core(_subscription_id, _expected_period_end);
END;
$function$;
REVOKE ALL ON FUNCTION public.renew_subscription_atomic(uuid,timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renew_subscription_atomic(uuid,timestamp with time zone) TO service_role;

CREATE OR REPLACE FUNCTION public.search_orders_v2(p_tenant_id uuid, p_term text, p_limit integer DEFAULT 20)
 RETURNS SETOF orders
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
    v_text  text;
    v_lower text;
    v_like  text;
    v_phone text;
    v_name  text;
    v_seq   integer;
    v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 200);
    v_row   public.orders;
    v_mask  jsonb;
BEGIN
    v_text := btrim(translate(COALESCE(p_term, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'));
    v_text := btrim(regexp_replace(v_text, '^#+', ''));
    IF p_tenant_id IS NULL OR char_length(v_text) < 2 THEN
        RETURN;
    END IF;

    IF auth.role() IS DISTINCT FROM 'service_role'
       AND p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RETURN;
    END IF;

    -- Every column hidden from signed-in users by column grants is hidden here too.
    SELECT coalesce(jsonb_object_agg(a.attname, NULL), '{}'::jsonb)
      INTO v_mask
      FROM pg_attribute a
     WHERE a.attrelid = 'public.orders'::regclass
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND NOT has_column_privilege('authenticated', 'public.orders', a.attname, 'SELECT');

    v_lower := lower(v_text);
    v_like := replace(replace(replace(v_lower, '\', '\\'), '%', '\%'), '_', '\_');

    IF v_text ~ '^[+0-9\s().-]+$' THEN
        v_phone := public.search_fold_phone(v_text);
        IF char_length(v_phone) < 4 THEN
            v_phone := NULL;
        END IF;
    END IF;

    IF v_text ~ '^-?[0-9]{1,9}$' THEN
        v_seq := v_text::integer;
    END IF;

    IF v_text ~ '[^0-9\s+().#-]' THEN
        v_name := replace(replace(replace(public.search_fold_arabic(v_text), '\', '\\'), '%', '\%'), '_', '\_');
    END IF;

    FOR v_row IN
        SELECT o.*
        FROM public.orders o
        WHERE o.tenant_id = p_tenant_id
          AND (o.sequence_number = v_seq
           OR lower(o.order_id) LIKE '%' || v_like || '%'
           OR lower(o.delivery_order_id) LIKE '%' || v_like || '%'
           OR o.waseet_qr_id = v_text
           OR public.search_fold_phone(o.phone) LIKE '%' || v_phone || '%'
           OR public.search_fold_phone(o.secondary_phone) LIKE '%' || v_phone || '%'
           OR public.search_fold_arabic(o.customer_name) LIKE '%' || v_name || '%'
           OR public.search_fold_arabic(o.city) LIKE '%' || v_name || '%'
           OR public.search_fold_arabic(o.address_details) LIKE '%' || v_name || '%'
           OR public.search_fold_arabic(o.notes) LIKE '%' || v_name || '%'
           OR o.original_order_id IN (
                SELECT p.id FROM public.orders p
                WHERE p.tenant_id = p_tenant_id
                  AND (p.sequence_number = v_seq OR lower(p.order_id) LIKE '%' || v_like || '%')))
        ORDER BY
            CASE
                WHEN o.sequence_number = v_seq
                  OR lower(o.order_id) = v_lower
                  OR lower(o.order_id) LIKE 'lf-' || v_like || '-%'
                  OR lower(o.order_id) LIKE 'cln-lf-' || v_like || '-%'
                  OR o.delivery_order_id = v_text
                  OR o.waseet_qr_id = v_text
                    THEN 0
                WHEN public.search_fold_phone(o.phone) = v_phone
                  OR public.search_fold_phone(o.secondary_phone) = v_phone
                    THEN 1
                WHEN lower(o.order_id) LIKE '%' || v_like || '%'
                  OR public.search_fold_phone(o.phone) LIKE '%' || v_phone || '%'
                  OR public.search_fold_phone(o.secondary_phone) LIKE '%' || v_phone || '%'
                  OR public.search_fold_arabic(o.customer_name) LIKE '%' || v_name || '%'
                    THEN 2
                ELSE 3
            END,
            o.created_at DESC,
            o.id DESC
        LIMIT v_limit
    LOOP
        v_row := jsonb_populate_record(v_row, v_mask);
        RETURN NEXT v_row;
    END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public.search_orders_v2(uuid,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_orders_v2(uuid,text,integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.send_renewal_reminders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _r record;
    _short numeric;
    _added integer;
    _sent integer := 0;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'send_renewal_reminders is service-role only' USING ERRCODE = '42501';
    END IF;

    -- A paid month (the shop's newest subscription) that ends within 3 days.
    -- Never the demo store (B13): its month renews at no charge. Never a
    -- month with renewal off: it ends and is not charged.
    FOR _r IN
        SELECT s.id, s.tenant_id, s.current_period_end,
               coalesce(s.pending_plan, s.plan) AS plan,
               coalesce(public.subscription_price_iqd(s.tenant_id, coalesce(s.pending_plan, s.plan)), 0) AS price,
               coalesce(w.balance_iqd, 0) AS balance
          FROM public.subscriptions s
          JOIN public.tenants t ON t.id = s.tenant_id
          LEFT JOIN public.wallet w ON w.tenant_id = s.tenant_id
         WHERE s.status = 'active'
           AND s.auto_renew
           AND s.current_period_end > now()
           AND s.current_period_end <= now() + interval '3 days'
           AND t.status = 'active'
           AND NOT t.is_demo
           AND t.plan IS DISTINCT FROM 'internal'
           AND coalesce(s.pending_plan, s.plan) IS DISTINCT FROM 'internal'
           AND NOT EXISTS (SELECT 1 FROM public.subscriptions newer
                            WHERE newer.tenant_id = s.tenant_id AND newer.created_at > s.created_at)
    LOOP
        CONTINUE WHEN _r.price <= 0;
        CONTINUE WHEN EXISTS (SELECT 1 FROM public.tenant_billing_lock(_r.tenant_id) l WHERE l.reason IS NOT NULL);

        -- What the wallet still needs for the renewal to go through.
        _short := greatest(_r.price - _r.balance, 0);
        INSERT INTO public.notifications (
            tenant_id, type, category, audience, actor_name,
            entity_type, entity_id, entity_label, payload, priority, group_key
        ) VALUES (
            _r.tenant_id, 'billing.renewal_soon', 'finance', 'tenant', 'Automation',
            'subscription', _r.id, NULL,
            jsonb_build_object('due_at', _r.current_period_end, 'plan', _r.plan,
                               'price', _r.price, 'balance', _r.balance, 'short', _short),
            CASE WHEN _short > 0 THEN 'high' ELSE 'normal' END,
            'billing.renewal:' || _r.id::text || ':'
                || to_char(_r.current_period_end AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS')
        )
        ON CONFLICT (tenant_id, group_key) WHERE type = 'billing.renewal_soon' DO NOTHING;
        GET DIAGNOSTICS _added = ROW_COUNT;
        _sent := _sent + _added;
    END LOOP;

    RETURN _sent;
END;
$function$;
REVOKE ALL ON FUNCTION public.send_renewal_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_renewal_reminders() TO service_role;

CREATE OR REPLACE FUNCTION public.settle_qi_payment(_id uuid, _qi_payment_id text, _qi_status text, _amount numeric, _confirmed_amount numeric, _canceled boolean, _masked_pan text, _card jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row public.qi_payments%ROWTYPE;
    _topup jsonb;
    _new_status text;
    _pan text := CASE WHEN _masked_pan ~ '^[0-9*]{8,19}$' THEN _masked_pan END;
    _card_saved boolean;
    _old_token text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'settle_qi_payment is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO _row FROM public.qi_payments WHERE id = _id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF _row.qi_payment_id IS DISTINCT FROM _qi_payment_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'payment_id_mismatch');
    END IF;
    IF _row.status <> 'created' THEN
        RETURN jsonb_build_object('success', true, 'status', _row.status, 'duplicate', true, 'card_saved', _row.card_saved);
    END IF;

    _new_status := CASE
        WHEN _canceled THEN 'canceled'
        WHEN _qi_status = 'SUCCESS' THEN 'success'
        WHEN _qi_status IN ('FAILED', 'AUTHENTICATION_FAILED', 'ERROR', 'EXPIRED') THEN 'failed'
        ELSE NULL
    END;
    IF _new_status IS NULL THEN
        RETURN jsonb_build_object('success', true, 'status', 'created');
    END IF;

    IF _new_status = 'success' THEN
        IF _amount IS DISTINCT FROM _row.amount_iqd::numeric THEN
            RETURN jsonb_build_object('success', false, 'error', 'amount_mismatch');
        END IF;
        IF _confirmed_amount IS NOT NULL AND _confirmed_amount <> _row.amount_iqd::numeric THEN
            -- Held but not taken yet: stays open; the cron cancels it if it never completes.
            RETURN jsonb_build_object('success', true, 'status', 'created', 'unconfirmed', true);
        END IF;
        _topup := public.admin_topup_wallet(
            _row.tenant_id, _row.amount_iqd,
            CASE _row.kind WHEN 'auto_refill' THEN 'Auto refill by Qi card' ELSE 'Top-up by Qi card' END,
            _row.requested_by, 'qi_card', 'qi_payment:' || _row.id::text);
        IF coalesce((_topup->>'success')::boolean, false) IS NOT TRUE THEN
            RETURN jsonb_build_object('success', false, 'error', coalesce(_topup->>'error', 'topup_failed'));
        END IF;
        INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
        VALUES (_row.tenant_id, 'wallet.topup_approved', 'finance', 'tenant', NULL,
                jsonb_build_object('amount', _row.amount_iqd), 'high', 'wallet.topup:qi:' || _row.id::text);

        IF _row.kind = 'topup' AND _row.save_card THEN
            _card_saved := _card IS NOT NULL AND _row.requested_by IS NOT NULL;
            IF _card_saved THEN
                SELECT token INTO _old_token FROM public.qi_saved_cards WHERE tenant_id = _row.tenant_id FOR UPDATE;
                INSERT INTO public.qi_saved_cards
                    (tenant_id, token, token_type, masked_pan, payment_system, valid_to, saved_by, saved_at)
                VALUES (_row.tenant_id, _card->>'token', 'AUTH', _pan,
                        nullif(_card->>'payment_system', ''), (nullif(_card->>'valid_to', ''))::timestamptz,
                        _row.requested_by, now())
                ON CONFLICT (tenant_id) DO UPDATE
                    SET token = EXCLUDED.token, token_type = EXCLUDED.token_type, masked_pan = EXCLUDED.masked_pan,
                        payment_system = EXCLUDED.payment_system, valid_to = EXCLUDED.valid_to,
                        saved_by = EXCLUDED.saved_by, saved_at = EXCLUDED.saved_at,
                        auto_refill = true, failures = 0, last_attempt_at = NULL, updated_at = now();
            END IF;
        END IF;
    END IF;

    IF _row.kind = 'auto_refill' THEN
        PERFORM public.note_qi_auto_refill(_row, CASE WHEN _new_status = 'success' THEN 'paid' ELSE 'failed' END);
    END IF;

    UPDATE public.qi_payments
       SET status = _new_status, settled_at = now(), masked_pan = _pan, card_saved = _card_saved
     WHERE id = _row.id;

    RETURN jsonb_build_object('success', true, 'status', _new_status, 'new_balance', _topup->'new_balance',
                              'card_saved', _card_saved, 'replaced_token', _old_token);
END;
$function$;
REVOKE ALL ON FUNCTION public.settle_qi_payment(uuid,text,text,numeric,numeric,boolean,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_qi_payment(uuid,text,text,numeric,numeric,boolean,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.split_order_atomic(_original_order_id uuid, _kept_items jsonb, _returned_items jsonb, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _original_order record;
    _kept_total numeric := 0;
    _returned_total numeric := 0;
    _total_original numeric;
    _kept_ratio numeric;
    _new_discount numeric;
    _return_discount numeric;
    _new_price numeric;
    _return_price numeric;
    _return_order_data jsonb;
    _item jsonb;
    _created_return_order jsonb;
    _split_log_id uuid;
    _mismatch boolean;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _original_order
    FROM public.orders
    WHERE id = _original_order_id
      AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Original order not found';
    END IF;

    -- F10: the states the order details offer a split in. Delivered stays in:
    -- a courier often marks a partial delivery delivered before the merchant
    -- records which pieces came back.
    IF _original_order.deleted_at IS NOT NULL
       OR _original_order.status NOT IN ('confirmed', 'in_transit', 'delivered') THEN
        RAISE EXCEPTION 'Only a confirmed, in-transit or delivered order can be split (this one is %)', _original_order.status
            USING ERRCODE = '22023';
    END IF;
    -- One split per order until it is undone: a second one would split the
    -- kept part again and make a second return order.
    IF EXISTS (
        SELECT 1 FROM public.order_split_log l
         WHERE l.original_order_id = _original_order_id AND l.undone_at IS NULL
    ) THEN
        RAISE EXCEPTION 'This order was already split; undo that split first' USING ERRCODE = '22023';
    END IF;

    IF jsonb_typeof(_kept_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_kept_items) = 0
       OR jsonb_typeof(_returned_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_returned_items) = 0 THEN
        RAISE EXCEPTION 'A split needs at least one kept and one returned item' USING ERRCODE = '22023';
    END IF;

    -- F10: the kept and returned lines must add up to exactly the order's own
    -- lines, piece for piece and at the order's own prices. A request cannot
    -- change a price or invent a piece.
    WITH original AS (
        SELECT coalesce(i->>'product_id', '') pid, coalesce(i->>'variant_id', '') vid,
               coalesce(i->>'name', '') nm, coalesce(i->>'sku', '') sku,
               (i->>'price')::numeric price, sum((i->>'quantity')::numeric) qty
        FROM jsonb_array_elements(coalesce(_original_order.items, '[]'::jsonb)) i
        GROUP BY 1, 2, 3, 4, 5
    ), requested AS (
        SELECT coalesce(i->>'product_id', '') pid, coalesce(i->>'variant_id', '') vid,
               coalesce(i->>'name', '') nm, coalesce(i->>'sku', '') sku,
               (i->>'price')::numeric price, sum((i->>'quantity')::numeric) qty,
               bool_or((i->>'quantity')::numeric <= 0 OR (i->>'quantity')::numeric <> trunc((i->>'quantity')::numeric)) bad_qty
        FROM jsonb_array_elements(_kept_items || _returned_items) i
        GROUP BY 1, 2, 3, 4, 5
    )
    SELECT EXISTS (
        SELECT 1 FROM original o
        FULL JOIN requested r USING (pid, vid, nm, sku, price)
        WHERE o.qty IS DISTINCT FROM r.qty OR coalesce(r.bad_qty, false)
    ) INTO _mismatch;
    IF _mismatch THEN
        RAISE EXCEPTION 'Kept and returned items do not match the order''s items' USING ERRCODE = '22023';
    END IF;

    FOR _item IN SELECT * FROM jsonb_array_elements(_kept_items)
    LOOP
        _kept_total := _kept_total + ((_item->>'price')::numeric * (_item->>'quantity')::numeric);
    END LOOP;
    FOR _item IN SELECT * FROM jsonb_array_elements(_returned_items)
    LOOP
        _returned_total := _returned_total + ((_item->>'price')::numeric * (_item->>'quantity')::numeric);
    END LOOP;

    _total_original := _kept_total + _returned_total;
    IF _total_original > 0 THEN
        _kept_ratio := _kept_total / _total_original;
    ELSE
        _kept_ratio := 1;
    END IF;

    _new_discount := ROUND(COALESCE(_original_order.discount_amount, 0) * _kept_ratio);
    _return_discount := COALESCE(_original_order.discount_amount, 0) - _new_discount;
    -- COR-9: delivery is NOT part of `price` (it stays in delivery_fee).
    _new_price := _kept_total - _new_discount;
    _return_price := _returned_total - _return_discount;

    UPDATE public.orders
    SET items = _kept_items,
        price = _new_price,
        discount_amount = _new_discount,
        status = 'delivered',
        -- An order already delivered keeps its delivery day (money reports
        -- count revenue on it); one still on its way is delivered now.
        delivered_at = coalesce(_original_order.delivered_at, NOW())
    WHERE id = _original_order_id;

    _return_order_data := (to_jsonb(_original_order)
        || jsonb_build_object(
            'items', _returned_items,
            'price', _return_price,
            'discount_amount', _return_discount,
            'status', 'rejected',
            'is_return', true,
            'original_order_id', _original_order.id,
            'rejection_reason', 'Partial Return'
        ))
        - 'id' - 'created_at' - 'updated_at' - 'order_id'
        - 'last_batch_id' - 'delivery_order_id' - 'sequence_number'
        - 'delivered_at' - 'cancelled_at' - 'printed_at' - 'print_count'
        - 'tenant_id' - 'idempotency_key';

    -- PKG-02: the return order belongs to the original's tenant (equal to
    -- _tenant_id when one was given; the only tenant there is when not).
    _created_return_order := create_order_atomic(_return_order_data, _original_order.tenant_id);

    -- WF-2: record exactly what this rewrote on the original, plus which return
    -- order it created, so the split can be reversed while that return is
    -- still untouched.
    INSERT INTO public.order_split_log
        (tenant_id, original_order_id, return_order_id, original_before)
    VALUES (
        _original_order.tenant_id,
        _original_order_id,
        (_created_return_order->>'id')::uuid,
        jsonb_build_object(
            'items', _original_order.items,
            'price', _original_order.price,
            'discount_amount', _original_order.discount_amount,
            'status', _original_order.status,
            'delivered_at', _original_order.delivered_at
        )
    )
    RETURNING id INTO _split_log_id;

    RETURN _created_return_order || jsonb_build_object('split_log_id', _split_log_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.split_order_atomic(uuid,jsonb,jsonb,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.split_order_atomic(uuid,jsonb,jsonb,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.start_qi_auto_refill(_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _due record;
    _row public.qi_payments%ROWTYPE;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'start_qi_auto_refill is service-role only' USING ERRCODE = '42501';
    END IF;

    PERFORM 1 FROM public.qi_saved_cards WHERE tenant_id = _tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_card');
    END IF;
    SELECT * INTO _due FROM public.qi_auto_refill_due() d WHERE d.tenant_id = _tenant_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'not_due');
    END IF;

    BEGIN
        INSERT INTO public.qi_payments (tenant_id, requested_by, amount_iqd, kind)
        VALUES (_tenant_id, _due.requested_by, _due.amount_iqd, 'auto_refill')
        RETURNING * INTO _row;
    EXCEPTION
        WHEN unique_violation THEN
            RETURN jsonb_build_object('success', false, 'error', 'busy');
        WHEN raise_exception THEN
            IF SQLERRM = 'qi_payment_open_limit' THEN
                RETURN jsonb_build_object('success', false, 'error', 'busy');
            END IF;
            RAISE;
    END;

    RETURN jsonb_build_object('success', true, 'row', to_jsonb(_row), 'token', _due.token);
END;
$function$;
REVOKE ALL ON FUNCTION public.start_qi_auto_refill(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_qi_auto_refill(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.team_seats(_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _members integer;
    _pending integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND (_tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids())) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    SELECT count(*) INTO _members FROM public.tenant_members
     WHERE tenant_id = _tenant_id AND status = 'active';
    SELECT count(*) INTO _pending FROM public.team_invites
     WHERE tenant_id = _tenant_id AND status = 'pending' AND expires_at > now();
    RETURN jsonb_build_object(
        'limit', public.team_seat_limit(_tenant_id),
        'used', _members + _pending,
        'members', _members,
        'pending', _pending);
END;
$function$;
REVOKE ALL ON FUNCTION public.team_seats(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.team_seats(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.tenants_is_demo_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF ((TG_OP = 'INSERT' AND NEW.is_demo)
        OR (TG_OP = 'UPDATE' AND NEW.is_demo IS DISTINCT FROM OLD.is_demo))
       AND (auth.role() IS DISTINCT FROM 'service_role'
            OR current_user IN ('anon', 'authenticated')) THEN
        RAISE EXCEPTION 'Only the platform marks the demo store' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.tenants_is_demo_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenants_is_demo_guard() TO service_role;

CREATE OR REPLACE FUNCTION public.undo_return(_order_id uuid, _tenant_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_prev_status text;
    v_order_tenant uuid;
    v_cutoff timestamptz;
    r RECORD;
BEGIN
    -- >>> SEC-4 GUARD
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    -- <<< SEC-4 GUARD

    SELECT status, tenant_id INTO v_prev_status, v_order_tenant
      FROM public.orders WHERE id = _order_id AND tenant_id = _tenant_id
       FOR UPDATE;

    IF v_prev_status IS NULL THEN
        RAISE EXCEPTION 'order % not found', _order_id;
    END IF;

    IF v_order_tenant IS DISTINCT FROM _tenant_id THEN
        RAISE EXCEPTION 'order not found in this store' USING ERRCODE = 'P0002';
    END IF;

    IF v_prev_status <> 'rejected' THEN
        RAISE EXCEPTION 'undo_return: order % is not in rejected state (status=%)', _order_id, v_prev_status;
    END IF;

    SELECT MAX(created_at) INTO v_cutoff
      FROM public.inventory_ledger
     WHERE order_id = _order_id
       AND tenant_id = _tenant_id
       AND reason LIKE 'return:%';

    IF v_cutoff IS NULL THEN
        UPDATE public.orders SET status = 'confirmed', rejection_reason = NULL, updated_at = now() WHERE id = _order_id;
        RETURN;
    END IF;

    FOR r IN
        SELECT product_id, variant_id, delta_stock, delta_open_box, reason
          FROM public.inventory_ledger
         WHERE order_id = _order_id
           AND tenant_id = _tenant_id
           AND reason LIKE 'return:%'
           AND created_at >= v_cutoff - INTERVAL '1 second'
    LOOP
        -- F-001: a ledger row written before this fix may name another
        -- tenant's product; never move it, and record nothing for it.
        IF r.variant_id IS NOT NULL THEN
            PERFORM 1 FROM public.product_variants WHERE id = r.variant_id AND tenant_id = _tenant_id;
            IF NOT FOUND THEN CONTINUE; END IF;
        ELSIF r.product_id IS NOT NULL THEN
            PERFORM 1 FROM public.products WHERE id = r.product_id AND tenant_id = _tenant_id;
            IF NOT FOUND THEN CONTINUE; END IF;
        END IF;

        IF r.reason = 'return:write_off' THEN
            IF r.variant_id IS NOT NULL THEN
                UPDATE public.product_variants SET stock_quantity = stock_quantity + (-r.delta_stock)
                 WHERE id = r.variant_id AND tenant_id = _tenant_id;
            ELSIF r.product_id IS NOT NULL THEN
                UPDATE public.products         SET stock_quantity = stock_quantity + (-r.delta_stock)
                 WHERE id = r.product_id AND tenant_id = _tenant_id;
            END IF;
        ELSIF r.reason = 'return:open_box' THEN
            IF r.variant_id IS NOT NULL THEN
                UPDATE public.product_variants
                   SET stock_quantity    = stock_quantity + (-r.delta_stock),
                       open_box_quantity = GREATEST(0, open_box_quantity - r.delta_open_box)
                 WHERE id = r.variant_id AND tenant_id = _tenant_id;
            ELSIF r.product_id IS NOT NULL THEN
                UPDATE public.products
                   SET stock_quantity    = stock_quantity + (-r.delta_stock),
                       open_box_quantity = GREATEST(0, open_box_quantity - r.delta_open_box)
                 WHERE id = r.product_id AND tenant_id = _tenant_id;
            END IF;
        END IF;

        INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
        VALUES (_tenant_id, r.product_id, r.variant_id, _order_id, 0, -r.delta_stock, -r.delta_open_box, 'undo_return:' || r.reason);
    END LOOP;

    UPDATE public.orders
       SET status = 'confirmed',
           rejection_reason = NULL,
           updated_at = now()
     WHERE id = _order_id;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, 'rejected', 'confirmed', now(), 'undo_return', NULL, _tenant_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.undo_return(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.undo_return(uuid,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.unmerge_orders_atomic(_merge_log_id uuid, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _log record;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _log FROM public.order_merge_log
     WHERE id = _merge_log_id
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Merge record not found in this tenant' USING ERRCODE = '22023';
    END IF;

    IF _log.undone_at IS NOT NULL THEN
        RAISE EXCEPTION 'This merge has already been undone' USING ERRCODE = '22023';
    END IF;

    UPDATE public.orders
       SET items           = (_log.keep_before->'items'),
           price           = NULLIF(_log.keep_before->>'price','')::numeric,
           discount_amount = NULLIF(_log.keep_before->>'discount_amount','')::numeric,
           delivery_fee    = NULLIF(_log.keep_before->>'delivery_fee','')::numeric,
           notes           = _log.keep_before->>'notes'
     WHERE id = _log.keep_order_id;

    UPDATE public.orders
       SET is_archived      = coalesce((_log.archive_before->>'is_archived')::boolean, false),
           status           = _log.archive_before->>'status',
           rejection_reason = _log.archive_before->>'rejection_reason',
           notes            = _log.archive_before->>'notes'
     WHERE id = _log.archive_order_id;

    UPDATE public.order_merge_log SET undone_at = now() WHERE id = _merge_log_id;

    RETURN jsonb_build_object(
        'success', true,
        'keep_order_id', _log.keep_order_id,
        'archive_order_id', _log.archive_order_id
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.unmerge_orders_atomic(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unmerge_orders_atomic(uuid,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.unsplit_order_atomic(_split_log_id uuid, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _log record;
    _ret record;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _log FROM public.order_split_log
     WHERE id = _split_log_id
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Split record not found in this tenant' USING ERRCODE = '22023';
    END IF;

    IF _log.undone_at IS NOT NULL THEN
        RAISE EXCEPTION 'This split has already been undone' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _ret FROM public.orders WHERE id = _log.return_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The return order created by this split no longer exists' USING ERRCODE = '22023';
    END IF;

    IF _ret.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'The return order has been deleted; undo would not restore it' USING ERRCODE = '22023';
    END IF;
    IF _ret.status <> 'rejected' THEN
        RAISE EXCEPTION 'The return order has moved on to %, so this split can no longer be undone', _ret.status
            USING ERRCODE = '22023';
    END IF;
    IF _ret.waseet_qr_id IS NOT NULL THEN
        RAISE EXCEPTION 'The return order has already been sent to the courier' USING ERRCODE = '22023';
    END IF;
    IF coalesce(_ret.refund_status, 'none') <> 'none' THEN
        RAISE EXCEPTION 'The return order has a refund recorded against it' USING ERRCODE = '22023';
    END IF;

    UPDATE public.orders
       SET items           = (_log.original_before->'items'),
           price           = NULLIF(_log.original_before->>'price','')::numeric,
           discount_amount = NULLIF(_log.original_before->>'discount_amount','')::numeric,
           status          = _log.original_before->>'status',
           delivered_at    = NULLIF(_log.original_before->>'delivered_at','')::timestamptz
     WHERE id = _log.original_order_id;

    -- Soft-delete, matching how the app deletes orders everywhere else.
    UPDATE public.orders SET deleted_at = now() WHERE id = _log.return_order_id;

    UPDATE public.order_split_log SET undone_at = now() WHERE id = _split_log_id;

    RETURN jsonb_build_object(
        'success', true,
        'original_order_id', _log.original_order_id,
        'return_order_id', _log.return_order_id
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.unsplit_order_atomic(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unsplit_order_atomic(uuid,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.whatsapp_send_check(_tenant_id uuid, _marketing boolean)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _plan text;
    _status text;
    _cap integer;
    _sent integer;
    _price integer;
    _balance numeric;
    _demo boolean;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'whatsapp_send_check is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT t.plan::text, public.tenant_effective_status(t.status, t.restrictions)::text, pl.trial_whatsapp_cap, t.is_demo
      INTO _plan, _status, _cap, _demo
      FROM public.tenants t
      LEFT JOIN public.plan_limits pl ON pl.plan = t.plan
     WHERE t.id = _tenant_id;
    IF NOT FOUND THEN
        RETURN 'unknown_shop';
    END IF;
    IF _demo THEN
        RETURN 'demo';
    END IF;
    -- Staff can pause any shop, Ali's own included.
    IF EXISTS (SELECT 1 FROM public.whatsapp_sender_pauses p
                WHERE p.tenant_id = _tenant_id AND p.resumed_at IS NULL) THEN
        RETURN 'paused';
    END IF;
    IF _plan = 'internal' THEN
        RETURN 'ok';
    END IF;

    IF _status = 'trial' THEN
        SELECT count(*) INTO _sent
          FROM public.whatsapp_logs l
         WHERE l.tenant_id = _tenant_id
           AND l.direction = 'outbound'
           AND l.status = 'sent';
        RETURN CASE WHEN _sent < coalesce(_cap, 0) THEN 'ok' ELSE 'trial_cap' END;
    END IF;

    _price := coalesce(public.whatsapp_message_price(_tenant_id, _marketing), 0);
    IF _price = 0 THEN
        RETURN 'ok';
    END IF;
    SELECT w.balance_iqd INTO _balance FROM public.wallet w WHERE w.tenant_id = _tenant_id;
    RETURN CASE WHEN coalesce(_balance, 0) >= _price THEN 'ok' ELSE 'wallet_empty' END;
END;
$function$;
REVOKE ALL ON FUNCTION public.whatsapp_send_check(uuid,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.whatsapp_send_check(uuid,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.whatsapp_watch()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _last_good timestamptz;
    _empty_since timestamptz;
    _reached integer;
    _failed integer;
    _paused jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'whatsapp_watch is service-role only' USING ERRCODE = '42501';
    END IF;

    SELECT max(l.created_at) INTO _last_good
      FROM public.whatsapp_logs l
     WHERE l.direction = 'outbound' AND l.status = 'sent'
       AND l.created_at >= now() - interval '3 days';
    SELECT min(l.created_at) INTO _empty_since
      FROM public.whatsapp_logs l
     WHERE l.direction = 'outbound' AND l.status = 'failed'
       AND l.created_at > coalesce(_last_good, now() - interval '3 days')
       AND l.payload ->> 'error' ILIKE '%sufficient balance%';

    SELECT coalesce(sum(h.reached), 0), coalesce(sum(h.failed), 0)
      INTO _reached, _failed
      FROM public.whatsapp_shop_health(interval '1 hour') h;

    WITH harmful AS (
        SELECT h.tenant_id, h.reached, h.bad
          FROM public.whatsapp_shop_health(interval '24 hours') h
          JOIN public.tenants t ON t.id = h.tenant_id
         WHERE t.plan::text <> 'internal'
           AND h.reached >= 20
           AND h.bad * 2 >= h.reached
    ), paused AS (
        INSERT INTO public.whatsapp_sender_pauses AS p (tenant_id, paused_at, reason, detail)
        SELECT x.tenant_id, now(), 'failures', jsonb_build_object('reached', x.reached, 'bad', x.bad, 'window_hours', 24)
          FROM harmful x
        ON CONFLICT (tenant_id) DO UPDATE
           SET paused_at = excluded.paused_at, reason = excluded.reason, detail = excluded.detail,
               paused_by = NULL, resumed_at = NULL, resumed_by = NULL
         WHERE p.resumed_at IS NOT NULL
        RETURNING p.tenant_id, p.paused_at, p.detail
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'tenant_id', x.tenant_id,
               'display_id', t.display_id,
               'name', t.business_name,
               'paused_at', x.paused_at,
               'reached', (x.detail ->> 'reached')::integer,
               'bad', (x.detail ->> 'bad')::integer)), '[]'::jsonb)
      INTO _paused
      FROM paused x
      JOIN public.tenants t ON t.id = x.tenant_id;

    RETURN jsonb_build_object(
        'interakt_empty_since', _empty_since,
        'hour', jsonb_build_object('reached', _reached, 'failed', _failed),
        'spike', _failed >= 10 AND _failed * 10 >= _reached * 3,
        'paused', _paused
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.whatsapp_watch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.whatsapp_watch() TO service_role;

CREATE OR REPLACE FUNCTION public.get_abandoned_cart_recovery(_tenant_id uuid, _days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _since timestamptz := now() - make_interval(days => greatest(coalesce(_days, 30), 1));
    _can_see_money boolean := auth.role() IS NOT DISTINCT FROM 'service_role'
        OR public.is_tenant_admin(_tenant_id);
    _result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
        END IF;
    END IF;

    WITH carts AS (
        SELECT o.status, o.price, o.deleted_at, o.is_archived, o.abandoned_cart_at,
               o.abandoned_cart_outcome AS outcome, o.abandoned_cart_resolved_by_name AS by_name
          FROM public.orders o
         WHERE o.tenant_id = _tenant_id
           AND o.abandoned_cart_at >= _since
    ), live AS (
        SELECT * FROM carts WHERE deleted_at IS NULL
    ), totals AS (
        SELECT
            (SELECT count(*) FROM live WHERE status = 'pending_checkout' AND NOT is_archived)              AS open,
            (SELECT count(*) FROM live WHERE status = 'pending_checkout' AND NOT is_archived
                                         AND abandoned_cart_at < now() - interval '3 days')             AS open_stale,
            (SELECT count(*) FROM live WHERE status <> 'pending_checkout' AND outcome = 'contacted')       AS recovered,
            (SELECT count(*) FROM live WHERE outcome = 'contacted' AND status IN ('delivered','completed')) AS recovered_completed,
            (SELECT coalesce(sum(price), 0) FROM live
              WHERE outcome = 'contacted' AND status IN ('delivered','completed'))                         AS recovered_iqd,
            (SELECT count(*) FROM live WHERE status <> 'pending_checkout' AND outcome = 'returned')        AS returned,
            (SELECT count(*) FROM carts
              WHERE outcome IS DISTINCT FROM 'junk_phone'
                AND outcome IS DISTINCT FROM 'junk_location'
                AND outcome IS DISTINCT FROM 'already_ordered'
                AND NOT (deleted_at IS NOT NULL AND outcome = 'returned'))                                 AS real_carts
    )
    SELECT jsonb_build_object(
        'days', greatest(coalesce(_days, 30), 1),
        'open', t.open,
        'open_stale', t.open_stale,
        'recovered', t.recovered,
        'recovered_completed', t.recovered_completed,
        'recovered_iqd', CASE WHEN _can_see_money THEN t.recovered_iqd END,
        'returned', t.returned,
        'removed', jsonb_build_object(
            'junk_phone',      (SELECT count(*) FROM carts WHERE deleted_at IS NOT NULL AND outcome = 'junk_phone'),
            'junk_location',   (SELECT count(*) FROM carts WHERE deleted_at IS NOT NULL AND outcome = 'junk_location'),
            'already_ordered', (SELECT count(*) FROM carts WHERE deleted_at IS NOT NULL AND outcome = 'already_ordered'),
            'expired',         (SELECT count(*) FROM carts WHERE deleted_at IS NOT NULL AND outcome = 'expired')),
        'by_staff', coalesce((
            SELECT jsonb_agg(jsonb_build_object('name', s.name, 'recovered', s.n) ORDER BY s.n DESC, s.name)
              FROM (SELECT coalesce(nullif(trim(by_name), ''), '—') AS name, count(*) AS n
                      FROM live WHERE status <> 'pending_checkout' AND outcome = 'contacted'
                     GROUP BY 1) s), '[]'::jsonb),
        'rate', CASE WHEN t.real_carts > 0
                     THEN round((t.recovered + t.returned)::numeric * 100 / t.real_carts, 1)
                     ELSE 0 END
    ) INTO _result
    FROM totals t;

    RETURN _result;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_abandoned_cart_recovery(uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_abandoned_cart_recovery(uuid,integer) TO authenticated, service_role;

-- Nothing in public or shield is left on the old form.
DO $check$
DECLARE _left text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY p.oid::regprocedure::text) INTO _left
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname IN ('public', 'shield')
     AND p.prosrc LIKE '%coalesce(auth.role(), ''service_role'') <> ''service_role''%';
  IF _left IS NOT NULL THEN
    RAISE EXCEPTION 'still on coalesce(auth.role(), ''service_role''): %', _left;
  END IF;
END;
$check$;
