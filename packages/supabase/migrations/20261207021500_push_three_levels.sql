-- Push notifications, three levels (Ali picked concept B, 7 Dec 2026).
--
-- Every notification type gets one level, the same on the computer and the
-- phone: it RINGS (a pop-up on the computer, a sound on the phone), it updates
-- silently (the phone card changes, the computer stays quiet), or it is in the
-- bell only. Before this, every row in `notifications` was pushed to the
-- computer: ~373 pop-ups a day on shop #100012, ~91 of them new orders or
-- things that need someone (audit board 2KT4eBS3XCE8bwpydySjXG).
--
-- Web push only knows "ring": it has no silent update. So dispatch_notification
-- now sends a push only for rows where push_rings() is true. The Android app
-- keeps its own per-order rules (dispatch_app_alert), which already match.
--
-- The kinds come from notification_kind(), the bell's own grouping (thread
-- "Make the notification center world class", 20261207013725). It is repeated
-- here unchanged so this file stands on its own; change it in a newer
-- migration, never by editing either copy.

CREATE OR REPLACE FUNCTION public.notification_kind(p_type text, p_category text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
    SELECT CASE
        WHEN p_type IN (
            'inventory.out_of_stock', 'inventory.low_stock', 'inventory.low', 'inventory.bulk_low',
            'order.sla_breached',
            'prime.returning', 'prime.cancelled', 'prime.price_changed', 'prime.partial', 'prime.ticket_reply',
            'delivery.export_failed',
            'finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed',
            'whatsapp.custom_rejected'
        ) THEN 'attention'
        WHEN p_type IN ('order.created', 'customer.cart_recovered') THEN 'new_orders'
        WHEN p_type IN ('order.status_changed', 'order.updated', 'order.bulk_status_changed') THEN 'changes'
        WHEN p_type LIKE 'prime.%' OR p_type LIKE 'delivery.%' OR p_category = 'delivery' THEN 'delivery'
        WHEN p_category IN ('chat', 'team', 'support') THEN 'team'
        WHEN p_category = 'finance' OR p_type LIKE 'wallet.%' OR p_type LIKE 'billing.%' THEN 'money'
        ELSE 'other'
    END
$function$;

-- True when this notification should ring: pop up on the computer.
--   ring: a new order; anything the bell marks "needs you"; the customer
--         cancelling on WhatsApp; a parcel refused or coming back (from the
--         order's status only when no Prime parcel exists, else Prime's own
--         "coming back" row rings, so it rings once); a mention; a support
--         reply; someone joining the shop or changing role (who can see your
--         shop is worth knowing at once); the digest.
--   everything else stays in the bell: the WhatsApp bot's steps, teammates
--   moving orders along, deliveries (Prime's row and the status row both),
--   edits, carts that came back, Prime's daily lines and payments.
CREATE OR REPLACE FUNCTION public.push_rings(
    p_type text, p_category text, p_actor text, p_payload jsonb, p_entity_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
    SELECT CASE
        WHEN public.notification_kind(p_type, p_category) = 'attention' THEN true
        -- An unfinished checkout is not an order yet (the phone skips it too).
        WHEN p_type = 'order.created'
            THEN COALESCE(p_payload ->> 'new_status', 'new') IN ('new', 'confirmed')
        WHEN p_type = 'order.status_changed' THEN
            CASE
                WHEN p_payload ->> 'new_status' = 'cancelled'
                     AND p_actor = 'Automation'
                     AND p_payload ->> 'old_status' IN ('new', 'contacted', 'no_response')
                    THEN true
                WHEN p_payload ->> 'new_status' IN ('rejected', 'return_pending')
                     AND p_payload ->> 'old_status' IS DISTINCT FROM p_payload ->> 'new_status'
                    THEN NOT EXISTS (SELECT 1 FROM public.prime_shipments ps WHERE ps.order_id = p_entity_id)
                ELSE false
            END
        WHEN p_type IN ('chat.mention', 'support.reply', 'team.member_joined', 'team.role_changed', 'digest')
            THEN true
        ELSE false
    END
$function$;

REVOKE ALL ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;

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
BEGIN
    -- Only what rings is pushed; the rest is in the bell (push_rings above).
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
          -- C3: muted this specific order/conversation.
          AND NOT EXISTS (
              SELECT 1 FROM public.notification_mutes m
              WHERE m.user_id = tm.user_id
                AND m.entity_type = NEW.entity_type
                AND m.entity_id = NEW.entity_id)
          -- Wallet balances and top-up amounts: only staff who may see money.
          AND (NEW.category <> 'finance'
               OR public.member_has_permission(NEW.tenant_id, tm.user_id, 'system.financials.view'))
          AND public.notification_channel_enabled(tm.user_id, NEW.tenant_id, NEW.category, 'push')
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
