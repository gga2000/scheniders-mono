-- Fermi Android app 1.5: one card per order and a live courier bar.
-- docs/superpowers/specs/2026-12-04-phone-order-cards-design.md
--
-- dispatch_app_alert now sends every step of an order (confirmed, no answer,
-- with the courier, delivered, rejected, coming back, cancelled) and Prime
-- payments. send-app-alert decides the words and sounds; the phone keeps one
-- card per order. The person who made a change is passed as self_devices:
-- their card and bar follow along silently.
--
-- send_app_day_summaries() posts the 23:00 Baghdad summary for every shop with
-- a phone and some activity today.

CREATE OR REPLACE FUNCTION public.dispatch_app_alert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_new          TEXT := NEW.payload->>'new_status';
    v_old          TEXT := NEW.payload->>'old_status';
    v_kind         TEXT;
    v_url          TEXT;
    v_secret       TEXT;
    v_devices      UUID[];
    v_self_devices UUID[];
BEGIN
    IF NEW.type = 'prime.payment' AND NEW.recipient_id IS NOT NULL THEN
        v_kind := 'courier_paid';
    ELSIF NEW.entity_type IS DISTINCT FROM 'order' OR NEW.entity_id IS NULL THEN
        RETURN NEW;
    ELSIF NEW.type = 'order.created' AND v_new IN ('new', 'confirmed') THEN
        v_kind := 'new_order';
    ELSIF NEW.type = 'order.status_changed' AND v_new IS DISTINCT FROM v_old THEN
        v_kind := CASE
            -- The customer pressed a button on the WhatsApp confirmation.
            WHEN v_new = 'confirmed' AND NEW.actor_name = 'Automation'
                 AND v_old IN ('new', 'contacted', 'no_response') THEN 'customer_confirmed'
            WHEN v_new = 'cancelled' AND NEW.actor_name = 'Automation'
                 AND v_old IN ('new', 'contacted', 'no_response') THEN 'customer_cancelled'
            -- A teammate's call. Going back to confirmed from the courier is a
            -- correction, not news.
            WHEN v_new = 'confirmed'
                 AND v_old IN ('new', 'contacted', 'no_response', 'pending_checkout') THEN 'confirmed'
            WHEN v_new = 'cancelled' THEN 'cancelled'
            WHEN v_new = 'no_response' THEN 'no_answer'
            WHEN v_new = 'in_transit' THEN 'with_courier'
            WHEN v_new = 'delivered' THEN 'delivered'
            WHEN v_new = 'rejected' THEN 'rejected'
            WHEN v_new = 'return_pending' THEN 'returning'
        END;
        IF v_kind IS NULL THEN RETURN NEW; END IF;
    ELSE
        RETURN NEW;
    END IF;

    SELECT app_function_url, edge_secret INTO v_url, v_secret
    FROM public.chat_push_config WHERE id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN NEW; END IF;

    -- Phones of active members with alerts on. A payment goes only to the
    -- person the notification row is addressed to. Everyone else: the person
    -- who made the change (matched by name, as the in-app feed does) gets it
    -- silently, the rest as drawn.
    SELECT
        array_agg(d.id) FILTER (WHERE up.display_name IS DISTINCT FROM NEW.actor_name
                                   OR v_kind = 'courier_paid'),
        array_agg(d.id) FILTER (WHERE up.display_name IS NOT DISTINCT FROM NEW.actor_name
                                  AND v_kind <> 'courier_paid')
    INTO v_devices, v_self_devices
    FROM public.app_devices d
    JOIN public.tenant_members tm
      ON tm.tenant_id = d.tenant_id AND tm.user_id = d.user_id AND tm.status = 'active'
    JOIN public.user_profiles up
      ON up.id = d.user_id AND COALESCE(up.is_active, true)
    WHERE d.tenant_id = NEW.tenant_id
      AND d.alerts_on
      AND d.fcm_token IS NOT NULL
      AND (v_kind <> 'courier_paid' OR d.user_id = NEW.recipient_id);

    IF v_devices IS NULL AND v_self_devices IS NULL THEN RETURN NEW; END IF;

    BEGIN
        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_strip_nulls(jsonb_build_object(
                'notification_id', NEW.id,
                'tenant_id',       NEW.tenant_id,
                'kind',            v_kind,
                'order_id',        CASE WHEN v_kind = 'courier_paid' THEN NULL ELSE NEW.entity_id END,
                'devices',         to_jsonb(COALESCE(v_devices, '{}'::UUID[])),
                'self_devices',    CASE WHEN v_kind = 'courier_paid' THEN NULL
                                        ELSE to_jsonb(COALESCE(v_self_devices, '{}'::UUID[])) END))
        );
    EXCEPTION WHEN OTHERS THEN
        -- Same rule as dispatch_notification: an alert that cannot be queued
        -- must never roll back the order that caused it. The in-app feed is the
        -- durable record, and send-app-alert logs every delivery it attempts.
        RAISE WARNING 'dispatch_app_alert: % (notification %)', SQLERRM, NEW.id;
    END;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_app_alert() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.send_app_day_summaries()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    -- Baghdad is UTC+3 all year.
    v_start  TIMESTAMPTZ := date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
    v_url    TEXT;
    v_secret TEXT;
    v_shops  INTEGER := 0;
    r        RECORD;
BEGIN
    SELECT app_function_url, edge_secret INTO v_url, v_secret
    FROM public.chat_push_config WHERE id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN 0; END IF;

    FOR r IN
        SELECT d.tenant_id, array_agg(d.id) AS devices
        FROM public.app_devices d
        JOIN public.tenant_members tm
          ON tm.tenant_id = d.tenant_id AND tm.user_id = d.user_id AND tm.status = 'active'
        JOIN public.user_profiles up
          ON up.id = d.user_id AND COALESCE(up.is_active, true)
        JOIN public.tenants t
          ON t.id = d.tenant_id AND NOT COALESCE(t.is_demo, false)
        WHERE d.alerts_on
          AND d.fcm_token IS NOT NULL
          -- A quiet day gets no summary.
          AND EXISTS (
              SELECT 1 FROM public.orders o
              WHERE o.tenant_id = d.tenant_id
                AND o.deleted_at IS NULL
                AND ((o.created_at >= v_start AND o.status <> 'pending_checkout')
                     OR o.delivered_at >= v_start))
        GROUP BY d.tenant_id
    LOOP
        BEGIN
            PERFORM net.http_post(
                url     := v_url,
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || v_secret),
                body    := jsonb_build_object(
                    'kind',      'day_summary',
                    'tenant_id', r.tenant_id,
                    'devices',   to_jsonb(r.devices))
            );
            v_shops := v_shops + 1;
        EXCEPTION WHEN OTHERS THEN
            -- One shop's failure must not cost the others their summary.
            RAISE WARNING 'send_app_day_summaries: % (tenant %)', SQLERRM, r.tenant_id;
        END;
    END LOOP;

    RETURN v_shops;
END;
$$;

REVOKE ALL ON FUNCTION public.send_app_day_summaries() FROM PUBLIC, anon, authenticated;

-- 23:00 Baghdad.
SELECT cron.schedule('app-day-summary', '0 20 * * *', 'SELECT public.send_app_day_summaries()');
