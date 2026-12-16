-- Staff console, shop window: change the owner's phone or email (package 3, idea 26).
--
-- Super admins only (Ali, 16 Dec). The window asks for the new value, shows it
-- again with what it touches, and only then saves:
--   phone  tenants.contact_phone, as 07XXXXXXXXX. The number is checked
--          against every other shop first: a dry run lists the shops that
--          hold it, and a save over them needs p_shared_ok. A new number is
--          not proven by a WhatsApp code, so contact_phone_verified_at is
--          cleared. The store's own WhatsApp button keeps its number: that is
--          the merchant's to change in the store settings.
--   email  the copies of the owner's login email (user_profiles.email and
--          tenants.contact_email). The login itself moves first, in the
--          console's server through the auth admin API (it allows the change
--          in auth_contact_writes as the sign-up fix does); this function then
--          moves the copies and writes the staff log, so the log never says a
--          change that did not happen.
-- Every save writes the old and new value and the reason to the staff log.
-- Service role only. Rollback: DROP FUNCTION public.admin_change_owner_contact(uuid, uuid, text, text, text, boolean, boolean, uuid).

CREATE OR REPLACE FUNCTION public.admin_change_owner_contact(
    p_tenant_id uuid,
    p_admin_id uuid,
    p_field text,
    p_value text,
    p_reason text,
    p_shared_ok boolean DEFAULT false,
    p_dry_run boolean DEFAULT false,
    p_owner_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_shop public.tenants;
    v_value text := btrim(coalesce(p_value, ''));
    v_reason text := btrim(coalesce(p_reason, ''));
    v_shared jsonb;
    v_old text;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_change_owner_contact is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(p_admin_id, ARRAY['super_admin']);

    IF p_field IS NULL OR p_field NOT IN ('phone', 'email') THEN
        RAISE EXCEPTION 'owner_contact_bad_field' USING ERRCODE = 'P0001';
    END IF;
    SELECT * INTO v_shop FROM public.tenants t WHERE t.id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'owner_contact_no_shop' USING ERRCODE = 'P0001';
    END IF;
    IF NOT p_dry_run AND (char_length(v_reason) < 3 OR char_length(v_reason) > 300) THEN
        RAISE EXCEPTION 'owner_contact_needs_reason' USING ERRCODE = 'P0001';
    END IF;

    IF p_field = 'phone' THEN
        IF v_value !~ '^07[0-9]{9}$' THEN
            RAISE EXCEPTION 'owner_contact_bad_phone' USING ERRCODE = 'P0001';
        END IF;
        v_old := v_shop.contact_phone;
        IF public.normalize_phone(coalesce(v_old, '')) = public.normalize_phone(v_value) THEN
            RAISE EXCEPTION 'owner_contact_same' USING ERRCODE = 'P0001';
        END IF;

        SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'code', public.merchant_code(t), 'name', t.business_name)
                                  ORDER BY t.created_at), '[]'::jsonb)
          INTO v_shared
          FROM public.tenants t
         WHERE t.id <> p_tenant_id
           AND t.contact_phone IS NOT NULL
           AND public.normalize_phone(t.contact_phone) = public.normalize_phone(v_value);

        IF p_dry_run THEN
            RETURN jsonb_build_object('success', true, 'dry_run', true, 'from', v_old, 'to', v_value, 'shared_with', v_shared);
        END IF;
        IF jsonb_array_length(v_shared) > 0 AND NOT coalesce(p_shared_ok, false) THEN
            RETURN jsonb_build_object('success', false, 'error', 'phone_on_other_shops', 'shared_with', v_shared);
        END IF;

        UPDATE public.tenants t
           SET contact_phone = v_value, contact_phone_verified_at = NULL, updated_at = now()
         WHERE t.id = p_tenant_id;

        INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
        VALUES (p_admin_id, v_email, p_tenant_id, 'owner_phone_changed',
                jsonb_build_object('from', v_old, 'to', v_value, 'reason', v_reason,
                                   'shared_with', CASE WHEN jsonb_array_length(v_shared) > 0 THEN v_shared END));
        RETURN jsonb_build_object('success', true, 'from', v_old, 'to', v_value, 'shared_with', v_shared);
    END IF;

    -- ── Email: the login already moved; its copies follow ──
    v_value := lower(v_value);
    IF v_value !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR char_length(v_value) > 254 THEN
        RAISE EXCEPTION 'owner_contact_bad_email' USING ERRCODE = 'P0001';
    END IF;
    IF p_dry_run THEN
        RETURN jsonb_build_object('success', true, 'dry_run', true, 'from', v_shop.contact_email, 'to', v_value);
    END IF;
    IF p_owner_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.tenant_members tm
         WHERE tm.tenant_id = p_tenant_id AND tm.user_id = p_owner_id AND tm.role = 'admin' AND tm.status = 'active') THEN
        RAISE EXCEPTION 'owner_contact_not_owner' USING ERRCODE = 'P0001';
    END IF;
    -- The login must already say the new address: this only follows it.
    IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_owner_id AND lower(u.email) = v_value) THEN
        RAISE EXCEPTION 'owner_contact_login_not_moved' USING ERRCODE = 'P0001';
    END IF;

    v_old := v_shop.contact_email;
    UPDATE public.user_profiles p SET email = v_value WHERE p.id = p_owner_id;
    UPDATE public.tenants t SET contact_email = v_value, updated_at = now() WHERE t.id = p_tenant_id;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (p_admin_id, v_email, p_tenant_id, 'owner_email_changed',
            jsonb_build_object('from', v_old, 'to', v_value, 'reason', v_reason, 'owner_id', p_owner_id));
    RETURN jsonb_build_object('success', true, 'from', v_old, 'to', v_value);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_change_owner_contact(uuid, uuid, text, text, text, boolean, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_change_owner_contact(uuid, uuid, text, text, text, boolean, boolean, uuid) TO service_role;
