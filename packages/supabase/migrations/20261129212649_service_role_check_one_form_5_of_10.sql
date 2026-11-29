-- Security week (29 Nov), B-03, part 5 of 10: one form of the service-role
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
        ('public.admin_trial_check_decide(uuid,text,text,integer,uuid,text)', '0a057ef18ba2d2df1de03347e1e5e45e', 'a4144f41d01bd938a7e3c546ebb0f269', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_trial_check_decide_once(uuid,uuid,text,text,integer,uuid,text,timestamp with time zone)', '2602b5e1971afc55dd0b89e2e3aee7e7', '41a758a999e3ae8f90cb527e4fdd42d7', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_whatsapp_pause(uuid,boolean,uuid)', 'c671377b7d269aca8e083da86ecdbaec', 'd4024bf5e75d0667118c5fb238eaf4db', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.admin_whatsapp_report(date)', '6f431d70bfd40e5ddf2373740c9fb791', 'fe2ab014d33c7311dd7cddc08e29b16e', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.charge_wallet_atomic(uuid,numeric,text,text)', '54e856d4ecedb489047a6520b696e127', '837679640199a903da5ffc06ff0578b1', '{postgres=X/postgres,service_role=X/postgres}'),
        ('public.close_unopened_qi_payment(uuid,text)', '6d968a158552c91494f7006b19c28400', 'adf87120f276026c35bd70b5f0028b91', '{postgres=X/postgres,service_role=X/postgres}')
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
