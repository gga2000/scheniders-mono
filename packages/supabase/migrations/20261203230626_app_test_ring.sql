-- "Test ring" in Settings, inside the Fermi Android app. Rings the person's own
-- phone through the same path as a real order (send-app-alert -> FCM -> the
-- app's new-orders channel), so a ring proves the whole chain works, not just
-- the speaker. The app's own first-run test only proves the speaker.
--
-- Returns false when this is not the caller's phone in an active membership,
-- the phone has no push token yet, or alerts are not configured.
-- docs/superpowers/specs/2026-12-04-android-order-alerts-design.md

CREATE OR REPLACE FUNCTION public.send_app_test_ring(p_device_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_tenant UUID;
    v_url    TEXT;
    v_secret TEXT;
BEGIN
    SELECT d.tenant_id INTO v_tenant
    FROM public.app_devices d
    JOIN public.tenant_members tm
      ON tm.tenant_id = d.tenant_id AND tm.user_id = d.user_id AND tm.status = 'active'
    WHERE d.id = p_device_id
      AND d.user_id = (SELECT auth.uid())
      AND d.fcm_token IS NOT NULL;
    IF v_tenant IS NULL THEN RETURN false; END IF;

    SELECT app_function_url, edge_secret INTO v_url, v_secret
    FROM public.chat_push_config WHERE id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN false; END IF;

    PERFORM net.http_post(
        url     := v_url,
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_secret),
        body    := jsonb_build_object(
            'kind',      'test',
            'tenant_id', v_tenant,
            'devices',   jsonb_build_array(p_device_id))
    );
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.send_app_test_ring(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_app_test_ring(UUID) TO authenticated;
