-- New-order alerts that never reached a phone or computer left no trace: the
-- trigger's call to the sender could be refused, and nothing compared the
-- orders that came in with the alerts that went out (whole-app audit, R-14).
-- The staff console's hourly check reads this and tells Sentry
-- (apps/admin/lib/alert-check.ts). Read only; server only.
--
--   failed     devices a push service refused in the last hour
--   refused    calls from the database to a sender answered with an error.
--              A call past the database's 5 s wait is left out: the sender
--              may still finish, and if it did not, the order is in unheard.
--   unheard    new orders that a phone or computer should have rung for, by
--              the same gate the triggers use (notify_device_on), with no
--              delivery row 5 minutes later

-- The hourly look at failures must not read a month of sends.
CREATE INDEX IF NOT EXISTS idx_notification_deliveries_failed
    ON public.notification_deliveries (created_at DESC) WHERE status = 'failed';

CREATE OR REPLACE FUNCTION public.alert_delivery_problems(p_now timestamptz DEFAULT now())
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    WITH failed AS (
        SELECT d.tenant_id, d.channel, d.detail, d.created_at
        FROM public.notification_deliveries d
        WHERE d.status = 'failed'
          AND d.channel IN ('push', 'app')
          AND d.created_at > p_now - interval '1 hour'
          AND d.created_at <= p_now
    ), refused AS (
        SELECT r.status_code, COALESCE(r.error_msg, r.content) AS said, r.created
        FROM net._http_response r
        WHERE r.created > p_now - interval '1 hour'
          AND r.created <= p_now
          AND NOT COALESCE(r.timed_out, false)
          AND (r.status_code IS NULL OR r.status_code NOT BETWEEN 200 AND 299)
    ), ringers AS (
        SELECT d.tenant_id, d.user_id, 'app' AS channel, 'phone' AS device, d.created_at
        FROM public.app_devices d
        WHERE d.alerts_on AND d.fcm_token IS NOT NULL
        UNION ALL
        -- A computer sign-up belongs to the person: it rings for each of their shops.
        SELECT tm.tenant_id, s.user_id, 'push', 'computer', s.created_at
        FROM public.chat_push_subscriptions s
        JOIN public.tenant_members tm ON tm.user_id = s.user_id
        -- Whether quiet hours were on back then is not known now.
        WHERE NOT EXISTS (
            SELECT 1 FROM public.notification_settings q
            WHERE q.user_id = s.user_id AND q.tenant_id = tm.tenant_id AND q.quiet_hours_enabled)
    ), unheard AS (
        SELECT DISTINCT n.id, n.tenant_id, r.channel, n.created_at
        FROM ringers r
        JOIN public.tenant_members tm
          ON tm.tenant_id = r.tenant_id AND tm.user_id = r.user_id AND tm.status = 'active'
        JOIN public.user_profiles up
          ON up.id = r.user_id AND COALESCE(up.is_active, true)
        JOIN public.notifications n
          ON n.tenant_id = r.tenant_id
         AND n.created_at > p_now - interval '65 minutes'
         AND n.created_at <= p_now - interval '5 minutes'
         AND n.created_at > r.created_at
        WHERE n.type = 'order.created'
          AND n.entity_type = 'order'
          AND n.entity_id IS NOT NULL
          AND n.audience = 'tenant'
          AND n.payload ->> 'new_status' IN ('new', 'confirmed')
          -- Nobody is told about an order they typed in themselves.
          AND up.display_name IS DISTINCT FROM n.actor_name
          AND NOT EXISTS (
              SELECT 1 FROM public.notification_mutes m
              WHERE m.user_id = r.user_id AND m.entity_type = n.entity_type AND m.entity_id = n.entity_id)
          AND NOT EXISTS (
              SELECT 1 FROM public.notification_deliveries d
              WHERE d.notification_id = n.id AND d.channel = r.channel)
          AND public.notify_device_on(r.user_id, r.tenant_id, 'new_orders', r.device)
    )
    SELECT jsonb_build_object(
        'failed', (SELECT jsonb_build_object(
            'count', count(*),
            'tenant_ids', COALESCE(jsonb_agg(DISTINCT f.tenant_id) FILTER (WHERE f.tenant_id IS NOT NULL), '[]'::jsonb),
            'sample', left((array_agg(f.detail ORDER BY f.created_at DESC))[1], 300)) FROM failed f),
        'refused', (SELECT jsonb_build_object(
            'count', count(*),
            'sample', left((array_agg(concat_ws(' ', r.status_code::text, r.said) ORDER BY r.created DESC))[1], 300)) FROM refused r),
        'unheard', (SELECT jsonb_build_object(
            'count', count(DISTINCT u.id),
            'tenant_ids', COALESCE(jsonb_agg(DISTINCT u.tenant_id) FILTER (WHERE u.tenant_id IS NOT NULL), '[]'::jsonb),
            'channels', COALESCE(jsonb_agg(DISTINCT u.channel) FILTER (WHERE u.channel IS NOT NULL), '[]'::jsonb),
            'oldest_at', min(u.created_at)) FROM unheard u)
    );
$function$;

REVOKE ALL ON FUNCTION public.alert_delivery_problems(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.alert_delivery_problems(timestamptz) TO service_role;
