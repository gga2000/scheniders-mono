-- Security week (29 Nov), B-03, part 2 of 10: one form of the service-role
-- check everywhere. The why, the guard and what is not changed are in part 1
-- (service_role_check_one_form_1_of_10). This part first checks its own
-- 6 functions' live definitions and grants, then states them in full.

DO $before$
DECLARE
    _want record;
    _def text;
    _acl text;
    _wrong text[] := '{}';
BEGIN
    FOR _want IN
        SELECT * FROM (VALUES
        ('public.admin_convert_trial(uuid,integer,text,uuid,text)', '488d17a0f6d2434c5d84d24ac6b337d5', '9ba479f8ed04f4fce2254c66572eabb1', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_convert_trial_once(uuid,uuid,integer,text,uuid,text)', 'd94f9c6b2c9751c321993a58c470d5b4', 'ce8649f34aab34cca2a6b3f07b8959a3', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_custom_whatsapp_template_step(uuid,text,uuid,text,text)', '97b47d33748b21a5d10c62a122ba1bd4', '28203ffbcc88994fd973573986637fe8', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_edit_lead(uuid,jsonb,uuid,text,jsonb)', '7ecd7c65293b04acea765116665fdc47', 'a3abfdae33c25759511b386290efd972', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_extend_subscription(uuid,integer,text,uuid,text)', '6b654519ed342bb81370b640a821e129', 'f805183752464fbef2dbf8911246ca9f', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_extend_subscription_once(uuid,uuid,integer,text,uuid,text)', 'bdc517c0549977b8b0731782623a229c', 'e09e001719f62bf3708fd928adfd7edb', '{postgres=X/postgres,service_role=X/postgres}')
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
