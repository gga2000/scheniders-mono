-- Admin app security audit, round 1 (24 Dec 2026): what a staff member still
-- held after their admin access was taken away.
--
-- Switching a person off stopped their next click in the admin app, but an
-- open "view as merchant" look ran on for up to 30 minutes in the merchant
-- app, their phone kept getting staff alerts (shop names and messages), and a
-- super admin's user_profiles row still said super_admin, also after they
-- were made support staff. Now the admin_users row decides all of it, on
-- whichever path it changes: switched off or deleted ends the look and the
-- alerts; no longer an active super admin takes the word off the profile.
-- Rollback: DROP TRIGGER admin_users_end_access ON public.admin_users;
--           DROP FUNCTION public.admin_users_end_access();

-- Before the row changes: a delete cascades to the viewer's rows this reads.
CREATE OR REPLACE FUNCTION public.admin_users_end_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_off boolean := TG_OP = 'DELETE' OR NOT NEW.is_active;
    v_was_super boolean := OLD.admin_role = 'super_admin';
BEGIN
    IF v_off AND (OLD.is_active OR TG_OP = 'DELETE') THEN
        DELETE FROM public.admin_push_subscriptions s WHERE s.admin_user_id = OLD.user_id;
        UPDATE public.support_view_sessions s
           SET ended_at = least(s.expires_at, clock_timestamp())
         WHERE s.admin_id = OLD.user_id AND s.ended_at IS NULL;
        -- Only accounts flagged as viewers, as support_view_end.
        DELETE FROM auth.sessions a
         USING public.support_viewer_users v, auth.users u
         WHERE v.admin_id = OLD.user_id
           AND a.user_id = v.user_id
           AND u.id = v.user_id
           AND u.raw_app_meta_data ->> 'support_viewer' = 'true';
    END IF;

    IF v_was_super AND (v_off OR NEW.admin_role <> 'super_admin') THEN
        UPDATE public.user_profiles p SET role = 'employee'
         WHERE p.id = OLD.user_id AND p.role = 'super_admin';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_users_end_access() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS admin_users_end_access ON public.admin_users;
CREATE TRIGGER admin_users_end_access
    BEFORE UPDATE OR DELETE ON public.admin_users
    FOR EACH ROW EXECUTE FUNCTION public.admin_users_end_access();