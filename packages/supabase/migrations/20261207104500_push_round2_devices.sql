-- Push round 2 (Ali, 7 Dec 2026, "go" on the drawn board):
--   * Settings become 5 kinds × 2 devices (computer, phone), the same 5 kinds
--     as the bell buttons. One gate, notify_device_on(), answers for both
--     senders, so the settings and what actually rings cannot drift apart.
--   * The phone hears «يحتاجك» things too (kind needs_you, Ali's cancel sound)
--     and mentions / support replies (kind team_note, silent).
--   * The phone follows quiet hours and Do Not Disturb: only a new order still
--     rings; order changes update the card silently; the rest waits in the bell.
--   * A subscription remembers the address it was made on, so turning pop-ups
--     on at the new address can retire the one left on the old address.

-- ── Settings: one row per kind, a computer switch (push) and a phone switch ──

ALTER TABLE public.notification_prefs
    ADD COLUMN IF NOT EXISTS phone BOOLEAN;

COMMENT ON COLUMN public.notification_prefs.phone IS
    'Phone (Fermi app) switch for this kind; NULL = the kind''s default (notification_device_default).';

-- Which of the 5 settings rows a notification kind answers to. delivery and
-- other have no switch of their own: they are order changes to the person.
CREATE OR REPLACE FUNCTION public.notification_switch(p_kind text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
    SELECT CASE WHEN p_kind IN ('attention', 'new_orders', 'team', 'money') THEN p_kind ELSE 'changes' END
$function$;

-- What a switch is before anyone touches it (drawn on the board).
CREATE OR REPLACE FUNCTION public.notification_device_default(p_switch text, p_device text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
    SELECT NOT ((p_device = 'computer' AND p_switch = 'money')
             OR (p_device = 'phone' AND p_switch = 'team'))
$function$;

-- The one gate for "may this reach this person's computer / phone now".
CREATE OR REPLACE FUNCTION public.notify_device_on(
    p_user_id uuid, p_tenant_id uuid, p_switch text, p_device text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_on BOOLEAN;
BEGIN
    -- Quiet hours and Do Not Disturb: the computer stays silent; the phone
    -- still rings for a new order, which is what a shop owner wakes up for.
    IF (EXISTS (SELECT 1 FROM public.chat_user_status s WHERE s.user_id = p_user_id AND s.dnd)
        OR public.in_quiet_hours(p_user_id, p_tenant_id))
       AND NOT (p_device = 'phone' AND p_switch = 'new_orders') THEN
        RETURN false;
    END IF;

    -- The bell's master switch for this browser's pop-ups.
    IF p_device = 'computer' AND EXISTS (
        SELECT 1 FROM public.notification_prefs
        WHERE user_id = p_user_id AND tenant_id = p_tenant_id AND category = '*' AND NOT push) THEN
        RETURN false;
    END IF;

    SELECT CASE p_device WHEN 'computer' THEN push ELSE phone END
    INTO v_on
    FROM public.notification_prefs
    WHERE user_id = p_user_id AND tenant_id = p_tenant_id AND category = p_switch;

    RETURN COALESCE(v_on, public.notification_device_default(p_switch, p_device));
END;
$function$;

REVOKE ALL ON FUNCTION public.notification_switch(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notification_device_default(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_device_on(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;

-- ── Computer: same rings as before, gated by the kind's computer switch ──────

CREATE OR REPLACE FUNCTION public.dispatch_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_url        TEXT;
    v_secret     TEXT;
    v_recipients UUID[];
    v_switch     TEXT := public.notification_switch(public.notification_kind(NEW.type, NEW.category));
BEGIN
    -- Only what rings is pushed; the rest is in the bell (push_rings).
    IF NOT public.push_rings(NEW.type, NEW.category, NEW.actor_name, NEW.payload, NEW.entity_id) THEN
        RETURN NEW;
    END IF;

    SELECT order_function_url, edge_secret INTO v_url, v_secret
    FROM public.chat_push_config WHERE id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN NEW; END IF;

    SELECT array_agg(u) INTO v_recipients FROM (
        SELECT DISTINCT tm.user_id AS u
        FROM public.tenant_members tm
        JOIN public.user_profiles active_profile
          ON active_profile.id = tm.user_id AND COALESCE(active_profile.is_active, true)
        WHERE tm.tenant_id = NEW.tenant_id
          AND tm.status = 'active'
          AND (NEW.audience = 'tenant' OR tm.user_id = NEW.recipient_id)
          -- Never push someone their own action back at them.
          AND NOT EXISTS (
              SELECT 1 FROM public.user_profiles up
              WHERE up.id = tm.user_id AND up.display_name = NEW.actor_name)
          -- Muted this specific order/conversation.
          AND NOT EXISTS (
              SELECT 1 FROM public.notification_mutes m
              WHERE m.user_id = tm.user_id
                AND m.entity_type = NEW.entity_type
                AND m.entity_id = NEW.entity_id)
          -- Wallet balances and top-up amounts: only staff who may see money.
          AND (NEW.category <> 'finance'
               OR public.member_has_permission(NEW.tenant_id, tm.user_id, 'system.financials.view'))
          AND public.notify_device_on(tm.user_id, NEW.tenant_id, v_switch, 'computer')
          AND EXISTS (SELECT 1 FROM public.chat_push_subscriptions s WHERE s.user_id = tm.user_id)
    ) q;

    IF v_recipients IS NULL OR array_length(v_recipients, 1) IS NULL THEN
        RETURN NEW;
    END IF;

    BEGIN
        PERFORM net.http_post(
            url     := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_secret),
            body    := jsonb_build_object(
                'notification_id', NEW.id,
                'tenant_id',       NEW.tenant_id,
                'type',            NEW.type,
                'category',        NEW.category,
                'actor_name',      NEW.actor_name,
                'entity_type',     NEW.entity_type,
                'entity_id',       NEW.entity_id,
                'entity_label',    NEW.entity_label,
                'payload',         NEW.payload,
                'priority',        NEW.priority,
                'recipients',      to_jsonb(v_recipients))
        );
    EXCEPTION WHEN OTHERS THEN
        -- A push that cannot be sent must never roll back the notification that
        -- caused it; the in-app feed is the durable channel.
        NULL;
    END;

    RETURN NEW;
END;
$function$;

-- ── Phone: order cards as before, plus «يحتاجك» and team notes ───────────────

CREATE OR REPLACE FUNCTION public.dispatch_app_alert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_new          TEXT := NEW.payload->>'new_status';
    v_old          TEXT := NEW.payload->>'old_status';
    v_kind         TEXT;
    v_switch       TEXT;
    v_order        BOOLEAN;
    v_url          TEXT;
    v_secret       TEXT;
    v_devices      UUID[];
    v_self_devices UUID[];
BEGIN
    IF NEW.type = 'prime.payment' AND NEW.recipient_id IS NOT NULL THEN
        v_kind := 'courier_paid';
        v_switch := 'money';
    ELSIF public.notification_kind(NEW.type, NEW.category) = 'attention' THEN
        v_kind := 'needs_you';
        v_switch := 'attention';
    ELSIF NEW.type IN ('chat.mention', 'support.reply') THEN
        v_kind := 'team_note';
        v_switch := 'team';
    ELSIF NEW.entity_type IS DISTINCT FROM 'order' OR NEW.entity_id IS NULL THEN
        RETURN NEW;
    ELSIF NEW.type = 'order.created' AND v_new IN ('new', 'confirmed') THEN
        v_kind := 'new_order';
        v_switch := 'new_orders';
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
        v_switch := 'changes';
    ELSE
        RETURN NEW;
    END IF;
    v_order := v_kind NOT IN ('courier_paid', 'needs_you', 'team_note');

    SELECT app_function_url, edge_secret INTO v_url, v_secret
    FROM public.chat_push_config WHERE id = 1;
    IF v_url IS NULL OR v_secret IS NULL THEN RETURN NEW; END IF;

    -- Phones of active members with alerts on, by each person's phone switch.
    -- Order events: the person who made the change (matched by name, as the
    -- feed does) and anyone whose switch is off or who is in quiet hours get the
    -- card silently (self_devices); a new order with the switch off is skipped.
    -- Other events reach only the phones whose switch is on.
    SELECT
        array_agg(x.id) FILTER (WHERE x.on_ AND NOT x.own),
        array_agg(x.id) FILTER (WHERE v_order AND v_kind <> 'new_order' AND (x.own OR NOT x.on_))
    INTO v_devices, v_self_devices
    FROM (
        SELECT d.id,
               v_order AND up.display_name IS NOT DISTINCT FROM NEW.actor_name AS own,
               public.notify_device_on(d.user_id, d.tenant_id, v_switch, 'phone') AS on_
        FROM public.app_devices d
        JOIN public.tenant_members tm
          ON tm.tenant_id = d.tenant_id AND tm.user_id = d.user_id AND tm.status = 'active'
        JOIN public.user_profiles up
          ON up.id = d.user_id AND COALESCE(up.is_active, true)
        WHERE d.tenant_id = NEW.tenant_id
          AND d.alerts_on
          AND d.fcm_token IS NOT NULL
          AND (v_order OR NEW.audience = 'tenant' OR d.user_id = NEW.recipient_id)
          AND (v_kind <> 'courier_paid' OR d.user_id = NEW.recipient_id)
          AND (NEW.category <> 'finance'
               OR public.member_has_permission(NEW.tenant_id, d.user_id, 'system.financials.view'))
          AND NOT EXISTS (
              SELECT 1 FROM public.notification_mutes m
              WHERE m.user_id = d.user_id
                AND m.entity_type = NEW.entity_type
                AND m.entity_id = NEW.entity_id)
    ) x;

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
                'order_id',        CASE WHEN v_order THEN NEW.entity_id END,
                'devices',         to_jsonb(COALESCE(v_devices, '{}'::UUID[])),
                'self_devices',    CASE WHEN v_order
                                        THEN to_jsonb(COALESCE(v_self_devices, '{}'::UUID[])) END))
        );
    EXCEPTION WHEN OTHERS THEN
        -- An alert that cannot be queued must never roll back the event that
        -- caused it. The in-app feed is the durable record, and send-app-alert
        -- logs every delivery it attempts.
        RAISE WARNING 'dispatch_app_alert: % (notification %)', SQLERRM, NEW.id;
    END;

    RETURN NEW;
END;
$function$;

-- ── Which address a computer signed up on ───────────────────────────────────

ALTER TABLE public.chat_push_subscriptions
    ADD COLUMN IF NOT EXISTS origin TEXT;

COMMENT ON COLUMN public.chat_push_subscriptions.origin IS
    'Site address the browser subscribed on (e.g. https://app.usefermi.com). NULL = before 7 Dec 2026, the old address.';
