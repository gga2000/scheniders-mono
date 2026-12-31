-- Sign-up alerts for the staff phone app (apps/android/admin).
--
-- A shop that signs itself up rings every active super admin who has alerts on
-- for a phone or a computer: staff_signup_alert() posts kind 'signup' to the
-- send-staff-push edge function. It runs on the shop's first membership, the
-- owner's, which both sign-up routes write only once the shop and the owner's
-- profile exist, so a sign-up that is taken back never rings. Shops staff make
-- carry no signup_source and never ring; nor do demo and prospect stores.
-- The push is a nudge: nothing here can stop a sign-up.
--
-- Edge function send-staff-push must know kind 'signup' first.
-- Rollback: DROP TRIGGER trg_staff_signup_alert ON public.tenant_members;
--           DROP FUNCTION public.staff_signup_alert();

CREATE OR REPLACE FUNCTION public.staff_signup_alert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_url        text;
    v_secret     text;
    v_recipients uuid[];
    v_shop       record;
BEGIN
    BEGIN
        SELECT t.id, t.display_id, t.business_name, t.city, t.business_types, t.signup_source INTO v_shop
          FROM public.tenants t
         WHERE t.id = NEW.tenant_id
           AND t.signup_source IS NOT NULL
           AND t.is_demo IS NOT TRUE
           AND t.is_prospect IS NOT TRUE
           AND t.created_at > now() - interval '10 minutes'
           AND NOT EXISTS (SELECT 1 FROM public.tenant_members m WHERE m.tenant_id = t.id AND m.id <> NEW.id);
        IF NOT FOUND THEN RETURN NEW; END IF;

        SELECT c.staff_function_url, c.edge_secret INTO v_url, v_secret
          FROM public.chat_push_config c WHERE c.id = 1;
        IF v_url IS NULL OR v_secret IS NULL THEN RETURN NEW; END IF;

        SELECT array_agg(a.user_id) INTO v_recipients
          FROM public.admin_users a
         WHERE a.is_active
           AND a.admin_role = 'super_admin'
           AND EXISTS (SELECT 1 FROM public.admin_push_subscriptions s WHERE s.admin_user_id = a.user_id);
        IF v_recipients IS NULL THEN RETURN NEW; END IF;

        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_build_object(
                'kind',       'signup',
                'tenant_id',  v_shop.id,
                'shop',       COALESCE(v_shop.business_name, ''),
                'code',       COALESCE(v_shop.display_id::text, ''),
                'city',       COALESCE(v_shop.city, ''),
                'trades',     to_jsonb(v_shop.business_types),
                'door',       v_shop.signup_source,
                'recipients', to_jsonb(v_recipients))
        );
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'staff_signup_alert: push not queued for shop %: %', NEW.tenant_id, SQLERRM;
    END;

    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.staff_signup_alert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_staff_signup_alert ON public.tenant_members;
CREATE TRIGGER trg_staff_signup_alert
    AFTER INSERT ON public.tenant_members
    FOR EACH ROW
    WHEN (NEW.role = 'admin')
    EXECUTE FUNCTION public.staff_signup_alert();
