-- Fermi Android app: phones that ring for new orders.
--
-- One row per installed app. The phone generates the id and a secret; only the
-- secret's SHA-256 is stored. Every write goes through the platform's server
-- routes (service role), which resolve the user from their bearer token and the
-- store from their active membership, never from the client.
--
-- docs/superpowers/specs/2026-12-04-android-order-alerts-design.md

CREATE TABLE public.app_devices (
    id            UUID PRIMARY KEY,
    user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    tenant_id     UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    secret_hash   TEXT NOT NULL CHECK (secret_hash ~ '^[0-9a-f]{64}$'),
    fcm_token     TEXT CHECK (fcm_token IS NULL OR length(fcm_token) BETWEEN 1 AND 4096),
    app_version   INTEGER,
    device_label  TEXT CHECK (device_label IS NULL OR length(device_label) <= 80),
    alerts_on     BOOLEAN NOT NULL DEFAULT true,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A push token belongs to one install: a reinstall gets a new token, and the
-- register route clears a reused one from any older row first.
CREATE UNIQUE INDEX app_devices_fcm_token_key ON public.app_devices (fcm_token) WHERE fcm_token IS NOT NULL;
CREATE INDEX app_devices_tenant_ringing_idx ON public.app_devices (tenant_id) WHERE fcm_token IS NOT NULL AND alerts_on;
CREATE INDEX app_devices_user_idx ON public.app_devices (user_id);

ALTER TABLE public.app_devices ENABLE ROW LEVEL SECURITY;

-- A member sees their own phones, nothing else. The secret hash and the push
-- token are not readable from the browser at all (column grants below).
CREATE POLICY app_devices_select_own ON public.app_devices
    FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.app_devices FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, tenant_id, app_version, device_label, alerts_on, created_at, last_seen_at)
    ON public.app_devices TO authenticated;

-- Deliveries to the app are logged next to web push.
ALTER TABLE public.notification_deliveries DROP CONSTRAINT notification_deliveries_channel_check;
ALTER TABLE public.notification_deliveries ADD CONSTRAINT notification_deliveries_channel_check
    CHECK (channel = ANY (ARRAY['push'::text, 'in_app'::text, 'sound'::text, 'app'::text]));

-- Where the database sends app alerts. Same shared secret as web push.
ALTER TABLE public.chat_push_config ADD COLUMN app_function_url TEXT;
UPDATE public.chat_push_config
   SET app_function_url = 'https://sduvpgqwhxragxtxztur.supabase.co/functions/v1/send-app-alert',
       updated_at = now()
 WHERE id = 1;

-- Which notifications ring a phone, and which phones.
--   new_order           order.created as a real order (never an abandoned
--                       pending_checkout): loud, rings until opened.
--   customer_confirmed  the customer confirmed on WhatsApp: one short sound.
--   customer_cancelled  the order was cancelled on WhatsApp: one short sound.
-- "On WhatsApp" = no signed-in person made the change (actor 'Automation') and
-- the order was still waiting on the customer (new, contacted, no_response).
CREATE OR REPLACE FUNCTION public.dispatch_app_alert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_new     TEXT := NEW.payload->>'new_status';
    v_old     TEXT := NEW.payload->>'old_status';
    v_kind    TEXT;
    v_url     TEXT;
    v_secret  TEXT;
    v_devices UUID[];
BEGIN
    IF NEW.entity_type IS DISTINCT FROM 'order' OR NEW.entity_id IS NULL THEN
        RETURN NEW;
    END IF;

    IF NEW.type = 'order.created' AND v_new IN ('new', 'confirmed') THEN
        v_kind := 'new_order';
    ELSIF NEW.type = 'order.status_changed'
          AND NEW.actor_name = 'Automation'
          AND v_old IN ('new', 'contacted', 'no_response')
          AND v_new IN ('confirmed', 'cancelled') THEN
        v_kind := CASE v_new WHEN 'confirmed' THEN 'customer_confirmed' ELSE 'customer_cancelled' END;
    ELSE
        RETURN NEW;
    END IF;

    SELECT app_function_url, edge_secret INTO v_url, v_secret
    FROM public.chat_push_config WHERE id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN NEW; END IF;

    SELECT array_agg(d.id) INTO v_devices
    FROM public.app_devices d
    JOIN public.tenant_members tm
      ON tm.tenant_id = d.tenant_id AND tm.user_id = d.user_id AND tm.status = 'active'
    JOIN public.user_profiles up
      ON up.id = d.user_id AND COALESCE(up.is_active, true)
    WHERE d.tenant_id = NEW.tenant_id
      AND d.alerts_on
      AND d.fcm_token IS NOT NULL
      -- Never ring someone for their own action.
      AND up.display_name IS DISTINCT FROM NEW.actor_name;

    IF v_devices IS NULL THEN RETURN NEW; END IF;

    BEGIN
        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_build_object(
                'notification_id', NEW.id,
                'tenant_id',       NEW.tenant_id,
                'kind',            v_kind,
                'order_id',        NEW.entity_id,
                'devices',         to_jsonb(v_devices))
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

CREATE TRIGGER trg_dispatch_app_alert
    AFTER INSERT ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.dispatch_app_alert();
