-- =====================================================================
-- The shopper's private order page
-- =====================================================================
-- A shopper opens their own order (signed link, never the phone alone) and
-- can confirm it, fix it until it is packed, cancel it, or ask the shop for
-- something: not at home, an exchange, something is wrong, or a cancel after
-- the shop already confirmed.
--
--   orders.self_confirmed_at   the shopper pressed "my details are right".
--                              It moves no status and proves no number: the
--                              orders page shows it as its own mark, and the
--                              merchant still decides whether to call.
--   orders.shopper_request     the kind of the oldest request still waiting
--                              for the shop, kept by a trigger, so the order
--                              card shows it without a second read.
--   orders.shopper_edited      what the shopper changed on the order themselves
--                              (phone, address, items), so staff who already
--                              read the order see that it is not the same.
--   order_shopper_requests     the requests and what the shop answered.
--
-- Every shopper write goes through a function here, called by the storefront
-- server with the service role after it verified the signed link. The rules on
-- WHEN are in these functions, not in the route: one UPDATE decides, so an
-- order packed a second ago cannot be changed by a page that is still open.
-- The changes are logged under the actor name 'Customer',
-- which the order history already draws as the customer.
-- =====================================================================

-- lock_timeout: fail fast rather than queue live order traffic behind the orders lock.
SET LOCAL lock_timeout = '3s';

ALTER TABLE public.orders
    ADD COLUMN self_confirmed_at timestamptz,
    ADD COLUMN shopper_request text
        CONSTRAINT orders_shopper_request_check CHECK (shopper_request IN ('not_home', 'exchange', 'problem', 'cancel')),
    ADD COLUMN shopper_edited text[]
        CONSTRAINT orders_shopper_edited_check CHECK (shopper_edited <@ ARRAY['phone', 'address', 'items']);

COMMENT ON COLUMN public.orders.self_confirmed_at IS
    'When the shopper confirmed their own details on the store page. Not proof of the phone number. Cleared when the phone changes. Written by shopper_confirm_order only.';
COMMENT ON COLUMN public.orders.shopper_request IS
    'Kind of the oldest open order_shopper_requests row, or NULL. Kept by order_shopper_requests_mark.';

COMMENT ON COLUMN public.orders.shopper_edited IS
    'What the shopper changed on their order page: phone, address, items. Written by shopper_edit_order only.';

GRANT SELECT (self_confirmed_at, shopper_request, shopper_edited) ON public.orders TO authenticated;

-- None of the three is the browser's to write, and a new phone was not confirmed
-- by anyone. Kept rather than refused: a restored backup sends whole rows.
CREATE FUNCTION public.orders_keep_shopper_marks()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF current_user = 'authenticated' THEN
        NEW.self_confirmed_at := CASE WHEN TG_OP = 'UPDATE' THEN OLD.self_confirmed_at END;
        NEW.shopper_request := CASE WHEN TG_OP = 'UPDATE' THEN OLD.shopper_request END;
        NEW.shopper_edited := CASE WHEN TG_OP = 'UPDATE' THEN OLD.shopper_edited END;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.phone IS DISTINCT FROM OLD.phone THEN
        NEW.self_confirmed_at := NULL;
    END IF;
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.orders_keep_shopper_marks() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_orders_keep_shopper_marks
    BEFORE INSERT OR UPDATE OF self_confirmed_at, shopper_request, shopper_edited, phone ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.orders_keep_shopper_marks();

-- ---------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------

CREATE TABLE public.order_shopper_requests (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    order_id         uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    kind             text NOT NULL CHECK (kind IN ('not_home', 'exchange', 'problem', 'cancel')),
    details          jsonb NOT NULL DEFAULT '{}'::jsonb
                     CHECK (jsonb_typeof(details) = 'object' AND pg_column_size(details) <= 8192),
    status           text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'declined')),
    -- What the shop answered; the shopper reads it on the page.
    reply            text CHECK (char_length(reply) <= 300),
    -- Exchange: the replacement order the shop made for it.
    result_order_id  uuid REFERENCES public.orders(id) ON DELETE SET NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    resolved_at      timestamptz,
    resolved_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    CONSTRAINT order_shopper_requests_resolved CHECK ((status = 'open') = (resolved_at IS NULL))
);

COMMENT ON TABLE public.order_shopper_requests IS
    'What a shopper asked the shop from their private order page, and the answer. Rows are written by shopper_send_request (storefront server) and resolve_shopper_request (staff).';

-- One open request of a kind per order: sending again changes the open one.
CREATE UNIQUE INDEX order_shopper_requests_one_open ON public.order_shopper_requests (order_id, kind) WHERE status = 'open';
CREATE INDEX order_shopper_requests_order_idx ON public.order_shopper_requests (order_id, created_at);
-- The order cards read the shop's last weeks in one go, newest first.
CREATE INDEX order_shopper_requests_recent_idx ON public.order_shopper_requests (tenant_id, created_at DESC);
CREATE INDEX order_shopper_requests_result_idx ON public.order_shopper_requests (result_order_id) WHERE result_order_id IS NOT NULL;
CREATE INDEX order_shopper_requests_resolved_by_idx ON public.order_shopper_requests (resolved_by) WHERE resolved_by IS NOT NULL;

ALTER TABLE public.order_shopper_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "order_shopper_requests_select" ON public.order_shopper_requests
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));

REVOKE ALL ON public.order_shopper_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.order_shopper_requests TO authenticated;
GRANT ALL ON public.order_shopper_requests TO service_role;

CREATE FUNCTION public.order_shopper_requests_mark()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_kind text;
BEGIN
    SELECT r.kind INTO v_kind
      FROM public.order_shopper_requests r
     WHERE r.order_id = NEW.order_id AND r.status = 'open'
     ORDER BY r.created_at
     LIMIT 1;
    UPDATE public.orders o
       SET shopper_request = v_kind
     WHERE o.id = NEW.order_id
       AND o.shopper_request IS DISTINCT FROM v_kind;
    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.order_shopper_requests_mark() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER order_shopper_requests_mark
    AFTER INSERT OR UPDATE OF status ON public.order_shopper_requests
    FOR EACH ROW EXECUTE FUNCTION public.order_shopper_requests_mark();

-- Cancelling the order is the answer to "please cancel it": nobody has to
-- close that request by hand as well.
CREATE FUNCTION public.orders_answer_cancel_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    UPDATE public.order_shopper_requests r
       SET status = 'done', resolved_at = now(), resolved_by = auth.uid()
     WHERE r.order_id = NEW.id AND r.kind = 'cancel' AND r.status = 'open';
    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.orders_answer_cancel_request() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_orders_answer_cancel_request
    AFTER UPDATE OF status ON public.orders
    FOR EACH ROW
    WHEN (NEW.status = 'cancelled' AND NEW.shopper_request IS NOT NULL AND OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION public.orders_answer_cancel_request();

-- The order history names what the shopper did.
ALTER TABLE public.order_events DROP CONSTRAINT order_events_kind_check;
ALTER TABLE public.order_events ADD CONSTRAINT order_events_kind_check CHECK (kind IN (
    'edit', 'flag', 'label_printed', 'courier_submitted', 'courier_status', 'courier_synced', 'courier_sync_failed',
    'courier_cancelled', 'courier_resent', 'payment_checked', 'payment_unchecked', 'refund_status',
    'self_confirmed', 'shopper_request', 'shopper_request_answered'
));

-- ---------------------------------------------------------------------
-- Until when the shopper may change the order: before anyone packed it,
-- printed its label or handed it to a courier.
-- ---------------------------------------------------------------------

CREATE FUNCTION public.shopper_order_editable(_order_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (
        SELECT 1
          FROM public.orders o
         WHERE o.id = _order_id
           AND o.tenant_id = _tenant_id
           AND o.deleted_at IS NULL
           AND o.status IN ('new', 'contacted', 'no_response', 'confirmed')
           AND o.printed_at IS NULL
           AND o.delivery_order_id IS NULL
           AND o.waseet_submitted_at IS NULL
           AND o.waseet_submit_started_at IS NULL
           AND NOT coalesce(o.is_return, false)
           AND NOT coalesce(o.is_replacement, false)
           AND o.take_kind IS NULL
           AND NOT EXISTS (SELECT 1 FROM public.order_packs p WHERE p.order_id = o.id)
           AND NOT EXISTS (SELECT 1 FROM public.prime_shipments s WHERE s.order_id = o.id AND s.cancelled_at IS NULL)
    );
$function$;

REVOKE ALL ON FUNCTION public.shopper_order_editable(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shopper_order_editable(uuid, uuid) TO service_role;

-- The shopper says their number and address are right. Returns when they
-- first said it, or no row when the order is past that step.
CREATE FUNCTION public.shopper_confirm_order(_order_id uuid, _tenant_id uuid)
 RETURNS timestamptz
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_at timestamptz;
BEGIN
    UPDATE public.orders o
       SET self_confirmed_at = now()
     WHERE o.id = _order_id
       AND o.tenant_id = _tenant_id
       AND o.deleted_at IS NULL
       AND o.status IN ('new', 'contacted', 'no_response')
       AND o.self_confirmed_at IS NULL
    RETURNING o.self_confirmed_at INTO v_at;
    IF FOUND THEN
        INSERT INTO public.order_events (tenant_id, order_id, kind, actor_name, data)
        VALUES (_tenant_id, _order_id, 'self_confirmed', 'Customer', '{}'::jsonb);
        RETURN v_at;
    END IF;
    SELECT o.self_confirmed_at INTO v_at
      FROM public.orders o
     WHERE o.id = _order_id AND o.tenant_id = _tenant_id AND o.deleted_at IS NULL;
    RETURN v_at;
END;
$function$;

REVOKE ALL ON FUNCTION public.shopper_confirm_order(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shopper_confirm_order(uuid, uuid) TO service_role;

-- One change from the page, on the version the server read. The server prices
-- it; this decides whether the order may still change. Only the keys below
-- are read from the patch. Returns the new version, or NULL when the order
-- changed meanwhile or is closed to the shopper.
CREATE FUNCTION public.shopper_edit_order(_order_id uuid, _tenant_id uuid, _version integer, _patch jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_version integer;
BEGIN
    IF jsonb_typeof(_patch) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'shopper_edit_order: _patch must be a JSON object' USING ERRCODE = '22023';
    END IF;
    IF _patch ? 'items' AND (jsonb_typeof(_patch -> 'items') <> 'array' OR jsonb_array_length(_patch -> 'items') = 0) THEN
        RAISE EXCEPTION 'shopper_edit_order: items must be a non-empty array' USING ERRCODE = '22023';
    END IF;
    PERFORM set_config('fermi.order_event_actor', 'Customer', true);

    UPDATE public.orders o
       SET phone            = CASE WHEN _patch ? 'phone' THEN _patch ->> 'phone' ELSE o.phone END,
           governorate_code = CASE WHEN _patch ? 'governorate_code' THEN _patch ->> 'governorate_code' ELSE o.governorate_code END,
           validated_governorate_code = CASE WHEN _patch ? 'governorate_code' THEN NULL ELSE o.validated_governorate_code END,
           prime_district   = CASE WHEN _patch ?| ARRAY['governorate_code', 'city', 'address_details'] THEN NULL ELSE o.prime_district END,
           city             = CASE WHEN _patch ? 'city' THEN _patch ->> 'city' ELSE o.city END,
           address_details  = CASE WHEN _patch ? 'address_details' THEN _patch ->> 'address_details' ELSE o.address_details END,
           items            = CASE WHEN _patch ? 'items' THEN _patch -> 'items' ELSE o.items END,
           price            = CASE WHEN _patch ? 'price' THEN (_patch ->> 'price')::numeric ELSE o.price END,
           delivery_fee     = CASE WHEN _patch ? 'delivery_fee' THEN (_patch ->> 'delivery_fee')::numeric ELSE o.delivery_fee END,
           risk_metadata    = CASE WHEN _patch ? 'risk_metadata' THEN _patch -> 'risk_metadata' ELSE o.risk_metadata END,
           -- A change can add a reason to look at the order, never take one off.
           needs_attention  = o.needs_attention OR coalesce((_patch ->> 'needs_attention')::boolean, false),
           attention_reasons = CASE WHEN jsonb_typeof(_patch -> 'attention_reasons') = 'array'
                THEN (SELECT array_agg(DISTINCT r) FROM unnest(
                        coalesce(o.attention_reasons, '{}')
                        || ARRAY(SELECT jsonb_array_elements_text(_patch -> 'attention_reasons'))) AS r)
                ELSE o.attention_reasons END,
           shopper_edited   = (SELECT array_agg(DISTINCT e.part ORDER BY e.part)
                FROM (SELECT unnest(o.shopper_edited) AS part
                      UNION ALL SELECT 'phone'   WHERE _patch ? 'phone'
                      UNION ALL SELECT 'address' WHERE _patch ?| ARRAY['governorate_code', 'city', 'address_details']
                      UNION ALL SELECT 'items'   WHERE _patch ? 'items') AS e)
     WHERE o.id = _order_id
       AND o.tenant_id = _tenant_id
       AND o.version = _version
       AND public.shopper_order_editable(o.id, o.tenant_id)
       -- After the shop confirmed on the phone, the number it reached stays.
       AND (NOT _patch ? 'phone' OR o.status <> 'confirmed')
    RETURNING o.version INTO v_version;
    RETURN v_version;
END;
$function$;

REVOKE ALL ON FUNCTION public.shopper_edit_order(uuid, uuid, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shopper_edit_order(uuid, uuid, integer, jsonb) TO service_role;

-- Cancel with a reason, while the shop has not confirmed the order yet. After
-- that a cancel is a request the shop answers (shopper_send_request), the same
-- rule a cancel by WhatsApp reply follows. The reason links to the shop's own
-- row when it has one with that label; the label is what Shield reads.
CREATE FUNCTION public.shopper_cancel_order(_order_id uuid, _tenant_id uuid, _reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF coalesce(btrim(_reason), '') = '' OR char_length(_reason) > 200 THEN
        RAISE EXCEPTION 'shopper_cancel_order: a reason is needed' USING ERRCODE = '22023';
    END IF;
    PERFORM set_config('fermi.order_event_actor', 'Customer', true);
    UPDATE public.orders o
       SET status = 'cancelled',
           cancelled_at = now(),
           rejection_reason = btrim(_reason),
           reason_id = (SELECT r.id FROM public.order_reasons r
                         WHERE r.tenant_id = _tenant_id AND r.kind = 'cancel' AND r.is_active AND r.label_ar = btrim(_reason)
                         LIMIT 1),
           last_status_changed_by_name = 'Customer',
           last_status_changed_by_avatar = NULL
     WHERE o.id = _order_id
       AND o.tenant_id = _tenant_id
       AND o.status <> 'confirmed'
       AND public.shopper_order_editable(o.id, o.tenant_id);
    RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.shopper_cancel_order(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shopper_cancel_order(uuid, uuid, text) TO service_role;

-- Ask the shop for something. 'sent', or why not: 'closed' (the order is not
-- at that step) or 'limit' (ten requests on one order is enough).
CREATE FUNCTION public.shopper_send_request(_order_id uuid, _tenant_id uuid, _kind text, _details jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_number text;
    v_status text;
    v_new boolean;
BEGIN
    SELECT o.order_id::text, o.status INTO v_number, v_status
      FROM public.orders o
     WHERE o.id = _order_id AND o.tenant_id = _tenant_id AND o.deleted_at IS NULL
       AND NOT coalesce(o.is_return, false) AND o.take_kind IS NULL
       FOR UPDATE;
    IF NOT FOUND OR NOT (CASE _kind
            WHEN 'not_home' THEN v_status = 'in_transit'
            WHEN 'cancel'   THEN v_status = 'confirmed' AND public.shopper_order_editable(_order_id, _tenant_id)
            WHEN 'exchange' THEN v_status IN ('delivered', 'completed')
            WHEN 'problem'  THEN v_status IN ('in_transit', 'delivered', 'completed')
            ELSE false END) THEN
        RETURN 'closed';
    END IF;

    UPDATE public.order_shopper_requests r
       SET details = _details, created_at = now()
     WHERE r.order_id = _order_id AND r.kind = _kind AND r.status = 'open';
    v_new := NOT FOUND;
    IF v_new THEN
        IF (SELECT count(*) FROM public.order_shopper_requests r WHERE r.order_id = _order_id) >= 10 THEN
            RETURN 'limit';
        END IF;
        INSERT INTO public.order_shopper_requests (tenant_id, order_id, kind, details)
        VALUES (_tenant_id, _order_id, _kind, _details);
        INSERT INTO public.order_events (tenant_id, order_id, kind, actor_name, data)
        VALUES (_tenant_id, _order_id, 'shopper_request', 'Customer', jsonb_build_object('request', _kind));
        INSERT INTO public.notifications (tenant_id, type, category, audience, actor_name, entity_type, entity_id, entity_label, payload, group_key)
        VALUES (_tenant_id, 'order.shopper_request', 'orders', 'tenant', 'Customer', 'order', _order_id, '#' || v_number,
                jsonb_build_object('request', _kind), 'order:' || _order_id::text);
    END IF;
    RETURN 'sent';
END;
$function$;

REVOKE ALL ON FUNCTION public.shopper_send_request(uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shopper_send_request(uuid, uuid, text, jsonb) TO service_role;

-- Staff answer a request. False when someone answered it first.
CREATE FUNCTION public.resolve_shopper_request(p_request_id uuid, p_done boolean, p_reply text DEFAULT NULL, p_result_order_id uuid DEFAULT NULL)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid;
    v_order uuid;
    v_kind text;
BEGIN
    SELECT r.tenant_id, r.order_id, r.kind INTO v_tenant, v_order, v_kind
      FROM public.order_shopper_requests r WHERE r.id = p_request_id;
    IF v_tenant IS NULL
       OR (NOT public.has_tenant_permission(v_tenant, 'orders.edit') AND coalesce(auth.role(), '') <> 'service_role') THEN
        RAISE EXCEPTION 'not allowed to answer this request' USING ERRCODE = '42501';
    END IF;
    IF p_result_order_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.orders o
         WHERE o.id = p_result_order_id AND o.tenant_id = v_tenant AND o.original_order_id = v_order) THEN
        RAISE EXCEPTION 'that order is not the replacement of this one' USING ERRCODE = '22023';
    END IF;
    UPDATE public.order_shopper_requests r
       SET status = CASE WHEN p_done THEN 'done' ELSE 'declined' END,
           reply = nullif(btrim(p_reply), ''),
           result_order_id = p_result_order_id,
           resolved_at = now(),
           resolved_by = auth.uid()
     WHERE r.id = p_request_id AND r.status = 'open';
    IF NOT FOUND THEN
        RETURN false;
    END IF;
    INSERT INTO public.order_events (tenant_id, order_id, kind, actor_id, actor_name, data)
    VALUES (v_tenant, v_order, 'shopper_request_answered', auth.uid(),
            coalesce(public.order_event_actor_name(auth.uid()), 'System'),
            jsonb_build_object('request', v_kind, 'done', p_done));
    RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_shopper_request(uuid, boolean, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_shopper_request(uuid, boolean, text, uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------
-- Notifications: a request waits for someone, and a change the shopper made
-- says so instead of "Automation".
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.notification_kind(p_type text, p_category text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
    SELECT CASE
        WHEN p_type IN (
            'inventory.out_of_stock', 'inventory.low_stock', 'inventory.low', 'inventory.bulk_low',
            'order.sla_breached', 'order.customer_reply', 'order.shopper_request',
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

-- «يحتاجك»: as in 20261207024726, plus one rule. A shopper's request stays
-- until someone answers it, not until someone reads the line about it, and is
-- not hidden by a newer line about the same order.
CREATE OR REPLACE FUNCTION public.notification_attention()
RETURNS TABLE(
    key text, type text, id uuid, entity_type text, entity_id uuid,
    entity_label text, payload jsonb, priority text, created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid    UUID := auth.uid();
    v_tenant UUID;
    v_read   TIMESTAMPTZ;
    v_money  BOOLEAN;
    v_off    TEXT[];
BEGIN
    IF v_uid IS NULL THEN RETURN; END IF;

    v_tenant := public.get_current_tenant_id();
    IF v_tenant IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.get_user_tenant_ids() t WHERE t = v_tenant
    ) THEN
        RETURN;
    END IF;

    SELECT f.read_before INTO v_read FROM public.notification_feed_state f WHERE f.user_id = v_uid;
    v_money := public.has_tenant_permission(v_tenant, 'system.financials.view');
    v_off := public.notification_hidden_categories(v_uid, ARRAY[v_tenant]);

    RETURN QUERY
    WITH waiting AS (
        -- New orders waiting, counted now.
        SELECT count(*)::integer AS c, min(o.created_at) AS oldest
        FROM public.orders o
        WHERE o.tenant_id = v_tenant
          AND o.status = 'new'
          AND NOT coalesce(o.is_archived, false)
          AND NOT coalesce(o.is_test, false)
          AND o.deleted_at IS NULL
          AND o.created_at < now() - interval '2 hours'
          AND o.created_at > now() - interval '24 hours'
    ),
    candidates AS (
        SELECT n.*
        FROM public.notifications n
        WHERE n.tenant_id = v_tenant
          AND (n.audience = 'tenant' OR n.recipient_id = v_uid)
          AND n.created_at > now() - interval '14 days'
          AND public.notification_kind(n.type, n.category) = 'attention'
          AND n.type NOT IN ('order.sla_breached', 'inventory.bulk_low')
          AND (n.category <> 'finance' OR v_money)
          AND NOT ((n.tenant_id::text || ':' || n.category) = ANY (v_off))
          AND NOT EXISTS (
                  SELECT 1 FROM public.notification_mutes m
                  WHERE m.user_id = v_uid
                    AND m.entity_type = n.entity_type
                    AND m.entity_id = n.entity_id
                    AND n.created_at > m.created_at)
    ),
    -- One line per thing: the newest about each product, parcel or wallet.
    latest AS (
        SELECT DISTINCT ON (
                   CASE WHEN c.type IN ('finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed')
                        THEN 'wallet'
                        WHEN c.type = 'order.shopper_request' THEN 'asked:' || c.entity_id::text
                        ELSE coalesce(c.entity_id::text, c.id::text) END)
               c.*
        FROM candidates c
        ORDER BY CASE WHEN c.type IN ('finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed')
                      THEN 'wallet'
                        WHEN c.type = 'order.shopper_request' THEN 'asked:' || c.entity_id::text
                        ELSE coalesce(c.entity_id::text, c.id::text) END,
                 c.created_at DESC
    ),
    lines AS (
        SELECT 'orders.waiting'::text AS key, 'orders.waiting'::text AS type, NULL::uuid AS id,
               NULL::text AS entity_type, NULL::uuid AS entity_id, NULL::text AS entity_label,
               jsonb_build_object('count', w.c, 'oldest', w.oldest, 'hours', 2) AS payload,
               'high'::text AS priority, w.oldest AS created_at
        FROM waiting w
        WHERE w.c > 0
          AND NOT (v_tenant::text || ':orders') = ANY (v_off)
        UNION ALL
        SELECT l.id::text, l.type, l.id, l.entity_type, l.entity_id, l.entity_label,
               CASE WHEN p.id IS NOT NULL THEN l.payload || jsonb_build_object('stock', p.stock_quantity)
                    ELSE l.payload END,
               l.priority, l.created_at
        FROM latest l
        LEFT JOIN public.products p
               ON l.type LIKE 'inventory.%' AND p.id = l.entity_id AND p.tenant_id = v_tenant
        -- Hidden by this reader: judged on the newest line, so an older line
        -- about the same thing cannot come back in its place.
        WHERE NOT EXISTS (
                  SELECT 1 FROM public.notification_user_state s
                  WHERE s.notification_id = l.id AND s.user_id = v_uid
                    AND s.dismissed_at IS NOT NULL)
          AND CASE
            WHEN l.type IN ('inventory.out_of_stock', 'inventory.low_stock', 'inventory.low') THEN
                p.id IS NOT NULL
                AND NOT coalesce(p.is_archived, false)
                AND p.stock_quantity <= CASE WHEN l.type = 'inventory.out_of_stock' THEN 0
                                             ELSE greatest(coalesce(p.low_stock_threshold, 0), 0) END
            WHEN l.type IN ('prime.returning', 'prime.cancelled', 'prime.price_changed', 'prime.partial') THEN
                EXISTS (
                    SELECT 1
                    FROM public.prime_shipments ps
                    JOIN public.orders o ON o.id = ps.order_id AND o.tenant_id = v_tenant
                    WHERE ps.order_id = l.entity_id
                      AND (ps.problem_checked_at IS NULL OR ps.problem_checked_at < l.created_at)
                      AND o.deleted_at IS NULL
                      AND o.status IN ('in_transit', 'suspended', 'return_pending'))
            WHEN l.type = 'order.shopper_request' THEN
                EXISTS (
                    SELECT 1
                    FROM public.order_shopper_requests r
                    JOIN public.orders o ON o.id = r.order_id
                    WHERE r.order_id = l.entity_id AND r.tenant_id = v_tenant AND r.status = 'open'
                      AND o.deleted_at IS NULL)
            WHEN l.type IN ('finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed') THEN
                EXISTS (
                    SELECT 1 FROM public.wallet w
                    WHERE w.tenant_id = v_tenant
                      AND w.balance_iqd <= CASE WHEN l.type = 'finance.wallet_empty' THEN 0
                                                ELSE greatest(coalesce(w.threshold_iqd, 0), 0) END)
            ELSE
                l.created_at > now() - interval '7 days'
                AND NOT (
                    (v_read IS NOT NULL AND l.created_at <= v_read)
                    OR EXISTS (
                        SELECT 1 FROM public.notification_user_state s
                        WHERE s.notification_id = l.id AND s.user_id = v_uid
                          AND s.read_at IS NOT NULL))
        END
    )
    SELECT x.key, x.type, x.id, x.entity_type, x.entity_id, x.entity_label, x.payload, x.priority, x.created_at
    FROM lines x
    ORDER BY CASE x.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, x.created_at DESC
    LIMIT 20;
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
    WHERE n.tenant_id IS NOT NULL AND o.status IS DISTINCT FROM n.status;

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
        WHERE n.tenant_id IS NOT NULL AND o.status IS DISTINCT FROM n.status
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
    WHERE n.tenant_id IS NOT NULL AND o.status IS DISTINCT FROM n.status;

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
    WHERE n.tenant_id IS NOT NULL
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
