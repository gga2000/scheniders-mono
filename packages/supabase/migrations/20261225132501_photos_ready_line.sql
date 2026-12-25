-- Tells a merchant that the photos they asked for are ready (Ali, 25 Dec 2026:
-- "leave, and get told when ready"). One line in the bell of the person who
-- asked, once nothing they asked for is still being made; the triggers of
-- public.notifications carry it to their computer and phone.
-- Additive. Needs 20261225132411_photo_sets.sql.

-- 1. The line ------------------------------------------------------------------
-- Called after every try that ends. The last one to end writes the line, and
-- it counts the photos that came in since the line before.
CREATE OR REPLACE FUNCTION public.tell_photos_ready(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_edit public.product_photo_edits;
    v_photos integer;
    v_products integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'tell_photos_ready is for the server only' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_edit FROM public.product_photo_edits e WHERE e.id = p_id;
    IF v_edit.created_by IS NULL OR v_edit.product_id IS NULL THEN
        RETURN false;
    END IF;

    -- Two photos that end together write one line, not two.
    PERFORM pg_advisory_xact_lock(hashtext('photos_ready:' || v_edit.tenant_id::text || v_edit.created_by::text));
    IF EXISTS (
        SELECT 1 FROM public.product_photo_edits e
         WHERE e.tenant_id = v_edit.tenant_id AND e.created_by = v_edit.created_by AND e.status = 'working'
           AND e.created_at > now() - (SELECT r.stuck_after FROM public.photo_edit_rules(v_edit.tenant_id) r)
    ) THEN
        RETURN false;
    END IF;

    SELECT count(*), count(DISTINCT e.product_id) INTO v_photos, v_products
      FROM public.product_photo_edits e
     WHERE e.tenant_id = v_edit.tenant_id AND e.created_by = v_edit.created_by AND e.status = 'ready'
       AND e.finished_at > coalesce((
           SELECT max(n.created_at) FROM public.notifications n
            WHERE n.recipient_id = v_edit.created_by AND n.tenant_id = v_edit.tenant_id AND n.type = 'product.photos_ready'
       ), '-infinity');
    IF v_photos = 0 THEN
        RETURN false;
    END IF;

    INSERT INTO public.notifications (tenant_id, type, category, audience, recipient_id, entity_type, entity_id, entity_label, payload, created_at)
    SELECT v_edit.tenant_id, 'product.photos_ready', 'system', 'user', v_edit.created_by,
           CASE WHEN v_products = 1 THEN 'product' END, CASE WHEN v_products = 1 THEN last.product_id END, CASE WHEN v_products = 1 THEN last.name END,
           jsonb_build_object('photos', v_photos, 'products', v_products),
           -- The moment it is written, not when this call began: a photo that ended while it waited is in the count.
           clock_timestamp()
      FROM (SELECT e.product_id, p.name
              FROM public.product_photo_edits e JOIN public.products p ON p.id = e.product_id
             WHERE e.tenant_id = v_edit.tenant_id AND e.created_by = v_edit.created_by AND e.status = 'ready'
             ORDER BY e.finished_at DESC LIMIT 1) last;
    RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.tell_photos_ready(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tell_photos_ready(uuid) TO service_role;

-- 2. It rings ------------------------------------------------------------------
-- push_rings: newest body (20261224180329) with 'product.photos_ready' added.
CREATE OR REPLACE FUNCTION public.push_rings(p_type text, p_category text, p_actor text, p_payload jsonb, p_entity_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
    SELECT CASE
        WHEN public.notification_kind(p_type, p_category) = 'attention' THEN true
        -- An unfinished checkout is not an order yet (the phone skips it too).
        WHEN p_type = 'order.created'
            THEN COALESCE(p_payload ->> 'new_status', 'new') IN ('new', 'confirmed')
        WHEN p_type = 'order.status_changed' THEN
            CASE
                WHEN p_payload ->> 'new_status' IS NULL
                     OR p_payload ->> 'old_status' IS NOT DISTINCT FROM p_payload ->> 'new_status'
                    THEN false
                WHEN p_payload ->> 'new_status' IN ('rejected', 'return_pending')
                    THEN NOT EXISTS (SELECT 1 FROM public.prime_shipments ps WHERE ps.order_id = p_entity_id)
                -- An exchange Prime finished: the sync closes it, staff already
                -- got the courier's notice.
                WHEN p_payload ->> 'new_status' IN ('delivered', 'refund_delivered')
                     AND EXISTS (SELECT 1 FROM public.prime_shipments ps
                                  WHERE ps.order_id = p_entity_id
                                    AND ps.shipment_status IN ('PART_DELIVERED', 'DELIVERED_CHANGE_PRICE'))
                    THEN false
                ELSE true
            END
        WHEN p_type = 'order.bulk_status_changed' THEN true
        WHEN p_type IN ('chat.mention', 'support.reply', 'fermi.message', 'team.member_joined', 'team.role_changed',
                        'digest', 'billing.trial_reminder', 'product.photos_ready')
            THEN true
        ELSE false
    END
$$;
REVOKE ALL ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) TO service_role;

-- dispatch_app_alert: newest body (20261216060300) with the photo line added.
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
    ELSIF NEW.type IN ('chat.mention', 'support.reply', 'fermi.message') THEN
        v_kind := 'team_note';
        v_switch := 'team';
    ELSIF NEW.type = 'product.photos_ready' THEN
        -- Quiet like a note, and on for everyone who hears what waits for them.
        v_kind := 'team_note';
        v_switch := 'attention';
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
