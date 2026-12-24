-- The console's System status page read 29 days of every shop's orders to fill
-- one hour's comparison. Each number now reads only the hours it needs; same
-- answers.

CREATE OR REPLACE FUNCTION public.system_status_signals(p_now timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
    WITH local AS (
        SELECT (p_now AT TIME ZONE 'Asia/Baghdad') AS now_local
    ), counted AS NOT MATERIALIZED (
        -- A counted order: real, not deleted, from a customer shop. Inlined
        -- into each read below, so each one reads only its own hours.
        SELECT o.created_at, o.tenant_id
        FROM public.orders o
        WHERE o.created_at <= p_now
          AND o.deleted_at IS NULL
          AND o.status <> 'pending_checkout'
          AND NOT COALESCE(o.is_test, false)
          AND NOT COALESCE(o.guide_practice, false)
          AND o.take_kind IS NULL
          AND NOT EXISTS (SELECT 1 FROM public.tenants t
                          WHERE t.id = o.tenant_id AND (COALESCE(t.is_demo, false) OR COALESCE(t.is_prospect, false)))
    ), today AS (
        SELECT r.tenant_id, extract(hour FROM r.created_at AT TIME ZONE 'Asia/Baghdad')::int AS hour
        FROM counted r
        WHERE r.created_at >= ((SELECT date_trunc('day', l.now_local) FROM local l) AT TIME ZONE 'Asia/Baghdad')
    ), same_hour AS (
        -- This hour of this weekday, in each of the last 4 weeks.
        SELECT count(*) AS orders
        FROM local l
        CROSS JOIN generate_series(1, 4) AS w(back)
        CROSS JOIN LATERAL (
            SELECT date_trunc('hour', l.now_local) - make_interval(weeks => w.back) AS h
        ) x
        CROSS JOIN LATERAL (
            SELECT 1 FROM counted r
            WHERE r.created_at >= x.h AT TIME ZONE 'Asia/Baghdad'
              AND r.created_at < (x.h + interval '1 hour') AT TIME ZONE 'Asia/Baghdad'
              AND r.created_at >= p_now - interval '29 days'
        ) o
    )
    SELECT jsonb_build_object(
        'orders', jsonb_build_object(
            'last_order_at', (SELECT r.created_at FROM counted r WHERE r.created_at >= p_now - interval '29 days'
                              ORDER BY r.created_at DESC LIMIT 1),
            'last_hour', (SELECT count(*) FROM counted r WHERE r.created_at > p_now - interval '1 hour'),
            'today', (SELECT count(*) FROM today),
            'usual_hour', round((SELECT orders FROM same_hour) / 4.0, 1),
            'by_hour', (SELECT jsonb_agg(COALESCE(c.n, 0) ORDER BY h.hour)
                        FROM generate_series(0, 23) AS h(hour)
                        LEFT JOIN (SELECT hour, count(*) AS n FROM today GROUP BY hour) c ON c.hour = h.hour),
            'shops_today', (SELECT count(DISTINCT t.tenant_id) FROM today t)
        ),
        'prime', (
            SELECT jsonb_build_object(
                'links', count(*),
                'last_synced_at', max(c.last_synced_at),
                'stale_links', count(*) FILTER (WHERE c.last_synced_at IS NULL OR c.last_synced_at < p_now - interval '90 minutes'),
                'login_refused', count(*) FILTER (WHERE c.last_error ~* '(401|unauthori[sz]ed|login|sign[ -]?in|token)'),
                'with_error', count(*) FILTER (WHERE c.last_error IS NOT NULL),
                'error_sample', left(max(c.last_error), 160),
                'stuck_changes', (
                    SELECT count(*) FROM public.prime_shipments s
                    WHERE s.cancelled_at IS NULL
                      AND ((s.push_needed_at IS NOT NULL AND s.push_needed_at < p_now - interval '1 hour')
                        OR (s.cancel_needed_at IS NOT NULL AND s.cancel_needed_at < p_now - interval '1 hour')))
            )
            FROM public.prime_connections c
            WHERE c.is_active
        ),
        'phone_alerts', (
            SELECT jsonb_build_object(
                'sent_hour', count(*) FILTER (WHERE d.status = 'sent' AND d.created_at > p_now - interval '1 hour'),
                'failed_hour', count(*) FILTER (WHERE d.status = 'failed' AND d.created_at > p_now - interval '1 hour'),
                'last_sent_at', max(d.created_at) FILTER (WHERE d.status = 'sent')
            )
            FROM public.notification_deliveries d
            WHERE d.channel IN ('push', 'app')
              AND d.created_at > p_now - interval '2 days'
        ),
        'receipts', (
            SELECT jsonb_build_object('waiting', count(*), 'oldest_at', min(w.created_at))
            FROM public.wallet_topup_requests w
            WHERE w.decided_at IS NULL
        ),
        'demo_store_slug', (SELECT t.slug FROM public.tenants t WHERE t.is_demo LIMIT 1),
        'parts_off', COALESCE((SELECT jsonb_agg(p.part ORDER BY p.part) FROM public.system_parts_off p), '[]'::jsonb)
    );
$function$;
