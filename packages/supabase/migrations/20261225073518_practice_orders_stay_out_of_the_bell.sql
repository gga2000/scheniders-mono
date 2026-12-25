-- The guide's practice orders stay out of the bell.
--
-- A new shop's guide makes practice orders (orders.guide_practice) that count
-- nowhere: not on Home, not in the trial report, not in the bill. The bell still
-- wrote a line for each of them and for every step the merchant tried on them,
-- so the first lines a new merchant read there were about orders that never
-- happened. The merchant's own test order from their store keeps its line: it
-- shows them that a real order would arrive.
--
-- Both functions are the live ones of 25 Dec 2026 (after shopper_order_page)
-- with that one condition added.

CREATE OR REPLACE FUNCTION public.log_order_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_name TEXT; v_avatar TEXT;
BEGIN
    IF NEW.tenant_id IS NULL THEN RETURN NEW; END IF;
    IF NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
    IF NEW.guide_practice IS TRUE THEN RETURN NEW; END IF;

    SELECT actor_name, actor_avatar INTO v_name, v_avatar
    FROM public.resolve_order_creation_actor(NEW);

    INSERT INTO public.notifications (
        tenant_id, type, category, audience, actor_name, actor_avatar,
        entity_type, entity_id, entity_label, payload, group_key
    ) VALUES (
        NEW.tenant_id, 'order.created', 'orders', 'tenant', v_name, v_avatar,
        'order', NEW.id, '#' || NEW.order_id,
        jsonb_build_object('new_status', NEW.status),
        'order:' || NEW.id::text
    );

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_order_update_notifications()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    -- Above this many status changes in one statement, the feed gets a summary.
    BULK_THRESHOLD CONSTANT INTEGER := 5;
    v_uid     UUID;
    v_name    TEXT;
    v_avatar  TEXT;
    v_changed INTEGER;
BEGIN
    -- The acting person, if there is a session. Never read
    -- last_status_changed_by_name here: update_order_last_actor writes it ~0.4s
    -- LATER, so during this statement it still holds the PREVIOUS actor.
    v_uid := auth.uid();
    IF v_uid IS NOT NULL THEN
        SELECT up.display_name, up.avatar_url INTO v_name, v_avatar
        FROM public.user_profiles up WHERE up.id = v_uid;
    END IF;
    IF v_name IS NULL OR btrim(v_name) = '' THEN
        -- The shopper, on their own order page (shopper_edit_order).
        v_name := coalesce(nullif(current_setting('fermi.order_event_actor', true), ''), 'Automation');
        v_avatar := NULL;
    END IF;

    SELECT count(*) INTO v_changed
    FROM new_rows n
    JOIN old_rows o ON o.id = n.id
    WHERE n.tenant_id IS NOT NULL AND n.guide_practice IS NOT TRUE AND o.status IS DISTINCT FROM n.status;

    IF v_changed > BULK_THRESHOLD THEN
        -- One entry per (tenant, destination status) rather than per order.
        INSERT INTO public.notifications (
            tenant_id, type, category, audience, actor_name, actor_avatar,
            entity_type, entity_id, entity_label, payload, group_key
        )
        SELECT n.tenant_id, 'order.bulk_status_changed', 'orders', 'tenant',
               v_name, v_avatar, NULL, NULL, NULL,
               jsonb_build_object('count', count(*), 'new_status', n.status),
               'bulk:' || txid_current()::text || ':' || n.status
        FROM new_rows n
        JOIN old_rows o ON o.id = n.id
        WHERE n.tenant_id IS NOT NULL AND n.guide_practice IS NOT TRUE AND o.status IS DISTINCT FROM n.status
        GROUP BY n.tenant_id, n.status;

        RETURN NULL;
    END IF;

    INSERT INTO public.notifications (
        tenant_id, type, category, audience, actor_name, actor_avatar,
        entity_type, entity_id, entity_label, payload, group_key
    )
    SELECT n.tenant_id, 'order.status_changed', 'orders', 'tenant',
           v_name, v_avatar, 'order', n.id, '#' || n.order_id,
           jsonb_build_object('old_status', o.status, 'new_status', n.status),
           'order:' || n.id::text
    FROM new_rows n
    JOIN old_rows o ON o.id = n.id
    WHERE n.tenant_id IS NOT NULL AND n.guide_practice IS NOT TRUE AND o.status IS DISTINCT FROM n.status;

    -- A meaningful edit that was not a status change. What changed is read
    -- from order_events (same statement) when the line is shown.
    INSERT INTO public.notifications (
        tenant_id, type, category, audience, actor_name, actor_avatar,
        entity_type, entity_id, entity_label, payload, group_key
    )
    SELECT n.tenant_id, 'order.updated', 'orders', 'tenant',
           v_name, v_avatar, 'order', n.id, '#' || n.order_id,
           '{}'::jsonb, 'order:' || n.id::text
    FROM new_rows n
    JOIN old_rows o ON o.id = n.id
    WHERE n.tenant_id IS NOT NULL AND n.guide_practice IS NOT TRUE
      AND o.status IS NOT DISTINCT FROM n.status
      AND (o.customer_name IS DISTINCT FROM n.customer_name
           OR o.phone IS DISTINCT FROM n.phone
           OR o.items::TEXT IS DISTINCT FROM n.items::TEXT
           -- A person's hand edits only (staff, or the shopper on their page):
           -- automation re-prices (Prime fees, the post-purchase add-on's
           -- price) are not news on their own.
           OR ((v_uid IS NOT NULL OR v_name = 'Customer') AND (
                  o.address_details IS DISTINCT FROM n.address_details
               OR o.governorate_code IS DISTINCT FROM n.governorate_code
               OR o.city IS DISTINCT FROM n.city
               OR o.secondary_phone IS DISTINCT FROM n.secondary_phone
               OR o.price IS DISTINCT FROM n.price
               OR coalesce(o.delivery_fee, 0) IS DISTINCT FROM coalesce(n.delivery_fee, 0)
               OR coalesce(o.discount_amount, 0) IS DISTINCT FROM coalesce(n.discount_amount, 0))));

    RETURN NULL;
END;
$function$;
