-- =====================================================================
-- Grow tools for the admin app (package 6, ideas 15, 21, 22)
-- =====================================================================
-- 1. Where shops come from: tenants.signup_source / signup_detail, written
--    once by the signup route from the first visit's link (ad, link, direct).
--    Shops staff bring in count as "staff" through leads.converted_tenant_id;
--    shops made before this column show as "unknown".
-- 2. Messages to a group of shops: only a super admin; the words go to his
--    own phone first (the shop he works in), then to each shop's owner as an
--    in-app message and a phone alert. At most one group message a Baghdad
--    day. Each message and who got it is kept.
-- 3. admin_grow_board(): the Grow page in one read.
-- The goal line keeps its target in admin_settings ('paying_goal'), written
-- by the admin app's settings route; it needs nothing here.
-- =====================================================================

-- 1. Signup door ------------------------------------------------------------
ALTER TABLE public.tenants
    ADD COLUMN IF NOT EXISTS signup_source text
        CHECK (signup_source IS NULL OR signup_source IN ('ad', 'link', 'direct')),
    ADD COLUMN IF NOT EXISTS signup_detail text
        CHECK (signup_detail IS NULL OR char_length(signup_detail) <= 80);
COMMENT ON COLUMN public.tenants.signup_source IS
    'Signup door from the first visit: ad (click id or paid link), link (any other tagged link), direct. NULL = before 2026-12-16 or made by staff.';

-- 2. Group messages ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shop_messages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 300),
    group_key text NOT NULL CHECK (char_length(group_key) BETWEEN 1 AND 40),
    group_label text NOT NULL CHECK (char_length(group_label) BETWEEN 1 AND 80),
    tenant_ids uuid[] NOT NULL CHECK (cardinality(tenant_ids) BETWEEN 1 AND 1000),
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    -- The own-phone step: the shop it went to and when.
    test_tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
    tested_at timestamptz NOT NULL,
    sent_at timestamptz,
    sent_by uuid,
    shops_reached integer
);
CREATE INDEX IF NOT EXISTS shop_messages_sent_at_idx ON public.shop_messages (sent_at DESC) WHERE sent_at IS NOT NULL;
ALTER TABLE public.shop_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_messages FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.shop_messages TO service_role;

CREATE TABLE IF NOT EXISTS public.shop_message_recipients (
    message_id bigint NOT NULL REFERENCES public.shop_messages(id) ON DELETE CASCADE,
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL,
    notification_id uuid NOT NULL,
    PRIMARY KEY (message_id, tenant_id)
);
CREATE INDEX IF NOT EXISTS shop_message_recipients_tenant_idx ON public.shop_message_recipients (tenant_id);
ALTER TABLE public.shop_message_recipients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_message_recipients FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.shop_message_recipients TO service_role;

-- The type rings like a support reply: a web push (push_rings) and a quiet
-- phone card (dispatch_app_alert, kind team_note). The push words come from
-- compose()'s fallback: title "Fermi", body = entity_label (the message).
-- push_rings: newest body (20261207025000) with 'fermi.message' added.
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
                WHEN p_payload ->> 'new_status' IS NULL
                     OR p_payload ->> 'old_status' IS NOT DISTINCT FROM p_payload ->> 'new_status'
                    THEN false
                WHEN p_payload ->> 'new_status' IN ('rejected', 'return_pending')
                    THEN NOT EXISTS (SELECT 1 FROM public.prime_shipments ps WHERE ps.order_id = p_entity_id)
                ELSE true
            END
        WHEN p_type = 'order.bulk_status_changed' THEN true
        WHEN p_type IN ('chat.mention', 'support.reply', 'fermi.message', 'team.member_joined', 'team.role_changed', 'digest')
            THEN true
        ELSE false
    END
$function$;

-- dispatch_app_alert: newest body (20261207104500, equal to live by md5 on
-- 2026-12-16) with 'fermi.message' added to the team note line.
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
REVOKE ALL ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_rings(text, text, text, jsonb, uuid) TO service_role;

-- The person a shop's messages go to: its first active owner.
CREATE OR REPLACE FUNCTION public.shop_message_owner(p_tenant_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT tm.user_id
      FROM public.tenant_members tm
     WHERE tm.tenant_id = p_tenant_id AND tm.role = 'admin' AND tm.status = 'active'
     ORDER BY tm.joined_at NULLS LAST, tm.user_id
     LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.shop_message_owner(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_message_owner(uuid) TO service_role;

-- One in-app message (and its phone alert, through the triggers) to one person.
CREATE OR REPLACE FUNCTION public.shop_message_deliver(p_message_id bigint, p_tenant_id uuid, p_user_id uuid, p_body text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _id uuid;
BEGIN
    INSERT INTO public.notifications
        (tenant_id, type, category, audience, recipient_id, actor_name,
         entity_type, entity_label, payload, priority, group_key)
    VALUES
        (p_tenant_id, 'fermi.message', 'support', 'user', p_user_id, 'Fermi',
         'shop_message', left(p_body, 200),
         jsonb_build_object('preview', p_body, 'message_id', p_message_id), 'high',
         'fermi.message:' || p_message_id::text)
    RETURNING id INTO _id;
    RETURN _id;
END;
$function$;
REVOKE ALL ON FUNCTION public.shop_message_deliver(bigint, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_message_deliver(bigint, uuid, uuid, text) TO service_role;

-- Step 1: the words go to the super admin's own phone (the shop he works in),
-- and the message waits there for his send.
CREATE OR REPLACE FUNCTION public.admin_shop_message_test(
    p_actor uuid, p_body text, p_group_key text, p_group_label text, p_tenant_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _body text := btrim(coalesce(p_body, ''));
    _ids uuid[];
    _closed integer;
    _own uuid;
    _own_name text;
    _id bigint;
    _owners integer;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shop_message_test is service-role only' USING ERRCODE = '42501';
    END IF;
    IF NOT public.plan_control_actor_ok(p_actor) THEN
        RAISE EXCEPTION 'not_super_admin' USING ERRCODE = '42501';
    END IF;
    IF char_length(_body) NOT BETWEEN 1 AND 300 THEN
        RAISE EXCEPTION 'body_length' USING ERRCODE = '22023';
    END IF;
    IF char_length(btrim(coalesce(p_group_key, ''))) NOT BETWEEN 1 AND 40
       OR char_length(btrim(coalesce(p_group_label, ''))) NOT BETWEEN 1 AND 80 THEN
        RAISE EXCEPTION 'group_required' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(array_agg(DISTINCT x), '{}') INTO _ids FROM unnest(p_tenant_ids) x WHERE x IS NOT NULL;
    IF cardinality(_ids) = 0 THEN
        RAISE EXCEPTION 'no_shops' USING ERRCODE = '22023';
    END IF;
    IF cardinality(_ids) > 1000 THEN
        RAISE EXCEPTION 'too_many_shops' USING ERRCODE = '22023';
    END IF;
    SELECT count(*) INTO _closed FROM unnest(_ids) x
     WHERE NOT EXISTS (SELECT 1 FROM public.plan_control_shops() s WHERE s.tenant_id = x);
    IF _closed > 0 THEN
        RAISE EXCEPTION 'shop_not_open' USING ERRCODE = '22023', DETAIL = _closed::text;
    END IF;

    SELECT tm.tenant_id, t.business_name INTO _own, _own_name
      FROM public.tenant_members tm
      JOIN public.tenants t ON t.id = tm.tenant_id
     WHERE tm.user_id = p_actor AND tm.status = 'active'
     ORDER BY (tm.role = 'admin') DESC, t.is_demo, tm.joined_at NULLS LAST, tm.tenant_id
     LIMIT 1;
    IF _own IS NULL THEN
        RAISE EXCEPTION 'no_own_shop' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.shop_messages (body, group_key, group_label, tenant_ids, created_by, test_tenant_id, tested_at)
    VALUES (_body, btrim(p_group_key), btrim(p_group_label), _ids, p_actor, _own, clock_timestamp())
    RETURNING id INTO _id;
    PERFORM public.shop_message_deliver(_id, _own, p_actor, _body);

    SELECT count(*) INTO _owners FROM unnest(_ids) x WHERE public.shop_message_owner(x) IS NOT NULL;
    RETURN jsonb_build_object('id', _id, 'shops', cardinality(_ids), 'owners', _owners,
                              'test_shop', jsonb_build_object('tenant_id', _own, 'name', _own_name));
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_shop_message_test(uuid, text, text, text, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_message_test(uuid, text, text, text, uuid[]) TO service_role;

-- When the next group message may go: the next Baghdad midnight after the
-- last one sent today, or now.
CREATE OR REPLACE FUNCTION public.shop_message_next_at(p_now timestamptz)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT CASE
        WHEN EXISTS (SELECT 1 FROM public.shop_messages m
                      WHERE m.sent_at IS NOT NULL
                        AND (m.sent_at AT TIME ZONE 'Asia/Baghdad')::date = (p_now AT TIME ZONE 'Asia/Baghdad')::date)
        THEN (((p_now AT TIME ZONE 'Asia/Baghdad')::date + 1)::timestamp) AT TIME ZONE 'Asia/Baghdad'
        ELSE p_now
    END;
$function$;
REVOKE ALL ON FUNCTION public.shop_message_next_at(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_message_next_at(timestamptz) TO service_role;

-- Step 2: send the tested message to each shop's owner. Only the person who
-- saw it on his phone, within two hours of that, once, and one a day.
CREATE OR REPLACE FUNCTION public.admin_shop_message_send(p_actor uuid, p_message_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _now timestamptz := clock_timestamp();
    _m public.shop_messages;
    _tenant uuid;
    _owner uuid;
    _note uuid;
    _reached integer := 0;
    _skipped integer := 0;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_shop_message_send is service-role only' USING ERRCODE = '42501';
    END IF;
    IF NOT public.plan_control_actor_ok(p_actor) THEN
        RAISE EXCEPTION 'not_super_admin' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('public.shop_messages'));

    SELECT * INTO _m FROM public.shop_messages WHERE id = p_message_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'not_found' USING ERRCODE = '22023';
    END IF;
    IF _m.sent_at IS NOT NULL THEN
        RAISE EXCEPTION 'already_sent' USING ERRCODE = '22023';
    END IF;
    IF _m.created_by <> p_actor THEN
        RAISE EXCEPTION 'not_your_test' USING ERRCODE = '22023';
    END IF;
    IF _m.tested_at < _now - interval '2 hours' THEN
        RAISE EXCEPTION 'test_too_old' USING ERRCODE = '22023';
    END IF;
    IF public.shop_message_next_at(_now) > _now THEN
        RAISE EXCEPTION 'one_a_day' USING ERRCODE = '22023',
              DETAIL = public.shop_message_next_at(_now)::text;
    END IF;

    FOREACH _tenant IN ARRAY _m.tenant_ids LOOP
        _owner := public.shop_message_owner(_tenant);
        IF _owner IS NULL OR NOT EXISTS (SELECT 1 FROM public.plan_control_shops() s WHERE s.tenant_id = _tenant) THEN
            _skipped := _skipped + 1;
            CONTINUE;
        END IF;
        _note := public.shop_message_deliver(_m.id, _tenant, _owner, _m.body);
        IF _note IS NULL THEN
            _skipped := _skipped + 1;
            CONTINUE;
        END IF;
        INSERT INTO public.shop_message_recipients (message_id, tenant_id, user_id, notification_id)
        VALUES (_m.id, _tenant, _owner, _note);
        _reached := _reached + 1;
    END LOOP;

    UPDATE public.shop_messages
       SET sent_at = _now, sent_by = p_actor, shops_reached = _reached
     WHERE id = _m.id;
    RETURN jsonb_build_object('id', _m.id, 'reached', _reached, 'skipped', _skipped, 'sent_at', _now);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_shop_message_send(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_message_send(uuid, bigint) TO service_role;

-- 3. The Grow page in one read ----------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_grow_board()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    _now constant timestamptz := now();
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_grow_board is service-role only' USING ERRCODE = '42501';
    END IF;

    RETURN (
        WITH paid AS (
            SELECT p.tenant_id, p.paid_at, p.paid_until FROM public.paid_plan_months() p
        ),
        open_shops AS (
            SELECT s.tenant_id, s.status, s.plan FROM public.plan_control_shops() s
        ),
        every_shop AS (
            SELECT t.id, t.created_at, t.signup_source, t.signup_detail,
                   CASE WHEN EXISTS (SELECT 1 FROM public.leads l WHERE l.converted_tenant_id = t.id) THEN 'staff'
                        ELSE coalesce(t.signup_source, 'unknown') END AS door,
                   EXISTS (SELECT 1 FROM paid p WHERE p.tenant_id = t.id) AS ever_paid,
                   (SELECT count(*) FROM public.orders o
                     WHERE o.tenant_id = t.id AND NOT coalesce(o.is_test, false)
                       AND o.deleted_at IS NULL AND o.status::text <> 'pending_checkout') AS orders
              FROM public.tenants t
             WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
        )
        SELECT jsonb_build_object(
            'read_at', _now,
            'next_send_at', public.shop_message_next_at(_now),
            'paying_now', (SELECT count(DISTINCT p.tenant_id) FROM paid p WHERE p.paid_at <= _now AND p.paid_until > _now),
            'paying_4w_ago', (SELECT count(DISTINCT p.tenant_id) FROM paid p
                               WHERE p.paid_at <= _now - interval '28 days' AND p.paid_until > _now - interval '28 days'),
            'shops', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'tenant_id', t.id,
                           'display_id', t.display_id,
                           'name', t.business_name,
                           'status', o.status,
                           'plan', o.plan,
                           'trial_ends_at', t.trial_ends_at,
                           'created_at', t.created_at,
                           'paying', EXISTS (SELECT 1 FROM paid p WHERE p.tenant_id = t.id
                                               AND p.paid_at <= _now AND p.paid_until > _now),
                           'has_owner', public.shop_message_owner(t.id) IS NOT NULL
                       ) ORDER BY t.created_at DESC, t.id)
                  FROM open_shops o JOIN public.tenants t ON t.id = o.tenant_id
            ), '[]'::jsonb),
            'doors', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'door', d.door, 'shops', d.shops, 'paid', d.paid, 'orders', d.orders,
                           'details', d.details) ORDER BY d.shops DESC, d.door)
                  FROM (
                        SELECT e.door, count(*)::integer AS shops,
                               count(*) FILTER (WHERE e.ever_paid)::integer AS paid,
                               coalesce(sum(e.orders), 0)::integer AS orders,
                               coalesce((SELECT jsonb_agg(jsonb_build_object('detail', x.signup_detail, 'shops', x.n)
                                                          ORDER BY x.n DESC, x.signup_detail)
                                           FROM (SELECT e2.signup_detail, count(*)::integer AS n
                                                   FROM every_shop e2
                                                  WHERE e2.door = e.door AND e2.signup_detail IS NOT NULL
                                                  GROUP BY e2.signup_detail
                                                  ORDER BY count(*) DESC, e2.signup_detail
                                                  LIMIT 5) x), '[]'::jsonb) AS details
                          FROM every_shop e
                         GROUP BY e.door
                  ) d
            ), '[]'::jsonb),
            'messages', coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                           'id', m.id, 'body', m.body, 'group_label', m.group_label,
                           'shops', cardinality(m.tenant_ids),
                           'tested_at', m.tested_at, 'sent_at', m.sent_at,
                           'by', coalesce(a.display_name, a.email),
                           'reached', m.shops_reached,
                           'opened', (SELECT count(*) FROM public.shop_message_recipients r
                                        JOIN public.notifications n ON n.id = r.notification_id
                                       WHERE r.message_id = m.id
                                         AND (EXISTS (SELECT 1 FROM public.notification_user_state us
                                                       WHERE us.notification_id = r.notification_id
                                                         AND us.user_id = r.user_id AND us.read_at IS NOT NULL)
                                              OR EXISTS (SELECT 1 FROM public.notification_feed_state fs
                                                          WHERE fs.user_id = r.user_id
                                                            AND fs.read_before >= n.created_at)))
                       ) ORDER BY m.id DESC)
                  FROM (SELECT * FROM public.shop_messages ORDER BY id DESC LIMIT 20) m
                  LEFT JOIN public.admin_users a ON a.user_id = m.created_by
            ), '[]'::jsonb)
        )
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_grow_board() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_grow_board() TO service_role;
