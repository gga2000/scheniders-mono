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
--
-- Applied in 10 parts, in order (service_role_check_one_form_1_of_10 ..
-- _10_of_10): one file is too large to send in one call. Each part first
-- checks its own functions, as above, and then states them; the last part
-- runs the closing check over every function.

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
        ('public.admin_change_leads(uuid[],lead_status,boolean,uuid,boolean,uuid,text,boolean)', '4fcc66f655d600645aa5b460e12f8f6d', '44e32339ff67019c844a88a7b4d926bd', '{postgres=X/postgres,service_role=X/postgres}')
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
