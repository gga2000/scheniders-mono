-- Security round 4 (30 Nov), staff N4. AFTER DEPLOY: apply once the console
-- of this round is live (the take-down offers its refund button to super
-- admins only, and the route refuses a support login's refund with 403).
-- Before that, the route deployed today passes a support login's refund on
-- a take-down through, and this would turn it into a database error.
--
-- admin_custom_whatsapp_template_step let any staff member who may review
-- custom messages (support staff too) take a live paid message down AND
-- choose to refund it. A rejected or declined message refunds by rule; a
-- refund on a take-down is staff's own choice of money back, like a top-up
-- with no receipt (top_up_wallet, super admins only). Now p_refund on a
-- take-down needs an active super admin in admin_users; anyone else is
-- refused with 42501 and nothing changes. A take-down without a refund, and
-- every other step, stay open to both roles.
--
-- Body: the live definition (pg_get_functiondef, 30 Nov) with that check
-- added in the 'withdrawn' branch. Grants as live: service role only.

CREATE OR REPLACE FUNCTION public.admin_custom_whatsapp_template_step(p_id uuid, p_step text, p_admin_id uuid, p_category text DEFAULT NULL::text, p_reason text DEFAULT NULL::text, p_refund boolean DEFAULT NULL::boolean)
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
    -- An active staff member who may review these (B-02).
    PERFORM public.staff_actor_email(p_admin_id, ARRAY['super_admin', 'support_staff']);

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

    ELSIF p_step = 'withdrawn' AND _row.status = 'live' THEN
        -- Staff take a live message down (Meta paused or disabled it, or it
        -- broke a rule after approval): Fermi's message goes from now on.
        -- Staff decide whether the shop gets its money back.
        IF _reason IS NULL THEN
            RAISE EXCEPTION 'a reason is required' USING ERRCODE = '22023';
        END IF;
        IF p_refund IS NULL THEN
            RAISE EXCEPTION 'say whether the shop gets its money back' USING ERRCODE = '22023';
        END IF;
        -- Money back by staff's own choice, not by a rule: an active super
        -- admin only, from admin_users (N4).
        IF p_refund AND NOT EXISTS (
            SELECT 1 FROM public.admin_users a
             WHERE a.user_id = p_admin_id AND a.is_active AND a.admin_role = 'super_admin'
        ) THEN
            RAISE EXCEPTION 'only a super admin may refund a message taken down' USING ERRCODE = '42501';
        END IF;
        UPDATE public.whatsapp_custom_templates
           SET status = 'withdrawn', in_use = false, reason = left(_reason, 500),
               decided_at = now(), decided_by = p_admin_id
         WHERE id = p_id;
        IF p_refund THEN
            PERFORM public.refund_custom_whatsapp_template(p_id);
        END IF;
        INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, payload, priority, group_key)
        VALUES (_row.tenant_id, 'whatsapp.custom_withdrawn', 'finance', 'tenant', NULL,
                jsonb_build_object('purpose', _row.purpose, 'reason', left(_reason, 500),
                                   'amount', CASE WHEN p_refund THEN _row.price_iqd ELSE 0 END,
                                   'refunded', p_refund AND _row.price_iqd > 0),
                'high', 'whatsapp.custom:' || _row.id::text);

    ELSE
        RAISE EXCEPTION 'custom message is %, cannot be marked %', _row.status, p_step USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _row FROM public.whatsapp_custom_templates WHERE id = p_id;
    RETURN public.custom_whatsapp_template_json(_row);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_custom_whatsapp_template_step(uuid, text, uuid, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_custom_whatsapp_template_step(uuid, text, uuid, text, text, boolean) TO service_role;
