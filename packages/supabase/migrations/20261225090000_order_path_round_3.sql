-- Order path, round 3: the holes an independent review made happen on a copy
-- (25 Dec 2026). Every function below starts from its live body of that day.
--
--  1. A refund or swap whose piece is back in the shop cannot be called off:
--     that freed the piece to be refunded and restocked a second time.
--  2. A sale that was refunded keeps the lines, the money and the status its
--     refund points at. A refund line names a position in the sale's lines.
--  3. Undoing a split after the desk wrote the returned half off lost a piece.
--  4. Prime hears about every way an order stops being wanted, and about a
--     change made while the parcel was being created.
--  5. The store's repeat guard stops only the same order again. A second gift to
--     somebody else, or a corrected address, was thrown away as "arrived".
--  6. Unfinished checkouts: a real order can no longer become one (the next order
--     of that phone put it in the trash), a shopper whose order was cancelled is
--     a lead again, and a half-filled cart is not a "first order".
--  7. A customer who wrote back is not "no answer".
--  8. The short number staff type is the server's, as order_id is.

SET LOCAL lock_timeout = '3s';

-- 1 and 2 ---------------------------------------------------------------------

CREATE FUNCTION public.orders_keep_taken_piece()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_order public.orders := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
BEGIN
    -- The trash is emptied and a whole shop is deleted without asking.
    IF OLD.deleted_at IS NOT NULL
       OR (TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = OLD.tenant_id)) THEN
        RETURN v_order;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.deleted_at IS NULL
       AND (NEW.status NOT IN ('cancelled', 'refund_failed', 'rejected')
            OR OLD.status IN ('cancelled', 'refund_failed', 'rejected')) THEN
        RETURN v_order;
    END IF;
    IF EXISTS (SELECT 1 FROM public.after_sale_items a
                WHERE a.order_id = OLD.id AND a.direction = 'back' AND a.received_at IS NOT NULL) THEN
        RAISE EXCEPTION 'the returned piece of order % is already taken in: undo that first', OLD.order_id
            USING ERRCODE = '23514';
    END IF;
    RETURN v_order;
END;
$function$;
REVOKE ALL ON FUNCTION public.orders_keep_taken_piece() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_orders_keep_taken_piece
    BEFORE DELETE OR UPDATE OF status, deleted_at ON public.orders
    FOR EACH ROW WHEN (OLD.is_return OR OLD.is_replacement)
    EXECUTE FUNCTION public.orders_keep_taken_piece();

CREATE FUNCTION public.orders_keep_refunded_lines()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_given  bigint;
    v_paid   numeric;
BEGIN
    -- Refunds and swaps that took pieces of this order and still count, as
    -- create_after_sale_order counts them.
    IF NEW.items IS DISTINCT FROM OLD.items AND EXISTS (
        SELECT 1
          FROM (SELECT a.original_line_index AS idx, sum(a.qty) AS qty
                  FROM public.after_sale_items a
                  JOIN public.orders c ON c.id = a.order_id
                 WHERE a.original_order_id = NEW.id AND a.tenant_id = NEW.tenant_id AND a.direction = 'back'
                   AND c.deleted_at IS NULL AND c.status NOT IN ('cancelled', 'refund_failed', 'rejected')
                 GROUP BY a.original_line_index) t
         WHERE (SELECT coalesce(nullif(l->>'variant_id', ''), nullif(l->>'product_id', ''), l->>'name')
                  FROM (SELECT OLD.items->t.idx AS l) was)
               IS DISTINCT FROM
               (SELECT coalesce(nullif(l->>'variant_id', ''), nullif(l->>'product_id', ''), l->>'name')
                  FROM (SELECT NEW.items->t.idx AS l) is_now)
            OR coalesce((NEW.items->t.idx->>'quantity')::numeric, 0) < t.qty
    ) THEN
        RAISE EXCEPTION 'a piece of order % was refunded or swapped: its line stays as it was sold', NEW.order_id
            USING ERRCODE = '23514';
    END IF;

    IF NEW.price < OLD.price THEN
        SELECT sum(a.amount) INTO v_given
          FROM public.after_sale_items a
          JOIN public.orders c ON c.id = a.order_id
         WHERE a.original_order_id = NEW.id AND a.tenant_id = NEW.tenant_id AND a.direction = 'back'
           AND c.deleted_at IS NULL AND c.status NOT IN ('cancelled', 'refund_failed', 'rejected');
        IF v_given > 0 THEN
            -- For a swap: what was paid for the pieces it took back, plus its difference.
            SELECT NEW.price + coalesce(sum(b.amount), 0) INTO v_paid
              FROM public.after_sale_items b
             WHERE NEW.is_replacement AND b.order_id = NEW.id AND b.tenant_id = NEW.tenant_id AND b.direction = 'back';
            IF v_paid < v_given THEN
                RAISE EXCEPTION 'order % already gave % IQD back: its price cannot go below that', NEW.order_id, v_given
                    USING ERRCODE = '23514';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.orders_keep_refunded_lines() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_orders_keep_refunded_lines
    BEFORE UPDATE OF items, price ON public.orders
    FOR EACH ROW WHEN (OLD.status IN ('delivered', 'completed')
                       AND (NEW.items IS DISTINCT FROM OLD.items OR NEW.price < OLD.price))
    EXECUTE FUNCTION public.orders_keep_refunded_lines();
CREATE OR REPLACE FUNCTION public.orders_guard_exchanged_original_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
    IF NOT COALESCE(OLD.is_return, false)
       AND NEW.status::text IN ('rejected', 'no_response', 'cancelled')
       AND (OLD.status::text IN ('delivered', 'completed')
            OR public.order_was_delivered(OLD.id, OLD.delivered_at))
       AND (EXISTS (SELECT 1 FROM public.orders c
                     WHERE c.original_order_id = OLD.id
                       AND c.tenant_id = OLD.tenant_id
                       AND c.deleted_at IS NULL)
            -- A replacement whose pieces were refunded or swapped again.
            OR EXISTS (SELECT 1 FROM public.after_sale_items a
                         JOIN public.orders c ON c.id = a.order_id
                        WHERE a.original_order_id = OLD.id
                          AND a.tenant_id = OLD.tenant_id
                          AND c.deleted_at IS NULL)) THEN
        RAISE EXCEPTION 'This order was delivered and has an exchange or return. Keep it delivered and record the outcome on the exchange or return order.'
            USING ERRCODE = '23514';
    END IF;
    -- Any other way out of "delivered" gives all its pieces back to the shelf,
    -- the ones a refund or swap already put there included.
    IF NOT COALESCE(OLD.is_return, false)
       AND OLD.status::text IN ('delivered', 'completed')
       AND NEW.status::text NOT IN ('delivered', 'completed')
       AND EXISTS (SELECT 1 FROM public.after_sale_items a
                     JOIN public.orders c ON c.id = a.order_id
                    WHERE a.original_order_id = OLD.id
                      AND a.tenant_id = OLD.tenant_id
                      AND a.direction = 'back'
                      AND a.received_at IS NOT NULL
                      AND c.deleted_at IS NULL) THEN
        RAISE EXCEPTION 'This order was delivered and has an exchange or return. Keep it delivered and record the outcome on the exchange or return order.'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$function$;

-- 3 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.unsplit_order_atomic(_split_log_id uuid, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _log record;
    _ret record;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _log FROM public.order_split_log
     WHERE id = _split_log_id
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Split record not found in this tenant' USING ERRCODE = '22023';
    END IF;

    IF _log.undone_at IS NOT NULL THEN
        RAISE EXCEPTION 'This split has already been undone' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _ret FROM public.orders WHERE id = _log.return_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The return order created by this split no longer exists' USING ERRCODE = '22023';
    END IF;

    IF _ret.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'The return order has been deleted; undo would not restore it' USING ERRCODE = '22023';
    END IF;
    IF _ret.status <> 'rejected' THEN
        RAISE EXCEPTION 'The return order has moved on to %, so this split can no longer be undone', _ret.status
            USING ERRCODE = '22023';
    END IF;
    IF _ret.waseet_qr_id IS NOT NULL THEN
        RAISE EXCEPTION 'The return order has already been sent to the courier' USING ERRCODE = '22023';
    END IF;
    IF coalesce(_ret.refund_status, 'none') <> 'none' THEN
        RAISE EXCEPTION 'The return order has a refund recorded against it' USING ERRCODE = '22023';
    END IF;

    -- The desk wrote pieces of the returned half off, or opened them: the undo
    -- would count them as delivered again without giving that back.
    IF EXISTS (
        SELECT 1 FROM public.inventory_ledger r
         WHERE r.order_id = _ret.id AND r.tenant_id = _ret.tenant_id AND r.reason LIKE 'return:%'
           AND (r.delta_stock <> 0 OR r.delta_open_box <> 0)
           AND r.created_at > coalesce(
                   (SELECT max(d.created_at) FROM public.inventory_ledger d
                     WHERE d.order_id = _ret.id AND d.tenant_id = _ret.tenant_id AND d.reason LIKE 'undo_return:%'),
                   '-infinity'::timestamptz)
    ) THEN
        RAISE EXCEPTION 'The returned part was already taken in at the returns desk: undo that first' USING ERRCODE = '22023';
    END IF;

    -- Undo writes the lines and price from before the split back: refuse when
    -- somebody changed them since.
    IF EXISTS (
        SELECT 1 FROM public.order_events e
         CROSS JOIN LATERAL jsonb_array_elements(e.data->'fields') f
         WHERE e.order_id = _log.original_order_id
           AND e.kind = 'edit'
           AND e.created_at > _log.split_at
           AND f->>'f' IN ('items', 'price', 'discount')
    ) THEN
        RAISE EXCEPTION 'The order was edited after the split, so undoing it would lose that edit' USING ERRCODE = '22023';
    END IF;

    UPDATE public.orders
       SET items           = (_log.original_before->'items'),
           price           = NULLIF(_log.original_before->>'price','')::numeric,
           discount_amount = NULLIF(_log.original_before->>'discount_amount','')::numeric,
           status          = _log.original_before->>'status',
           delivered_at    = NULLIF(_log.original_before->>'delivered_at','')::timestamptz
     WHERE id = _log.original_order_id;

    -- Soft-delete, matching how the app deletes orders everywhere else.
    UPDATE public.orders SET deleted_at = now() WHERE id = _log.return_order_id;

    UPDATE public.order_split_log SET undone_at = now() WHERE id = _split_log_id;

    RETURN jsonb_build_object(
        'success', true,
        'original_order_id', _log.original_order_id,
        'return_order_id', _log.return_order_id
    );
END;
$function$;

-- 4 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prime_queue_order_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
    IF (NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled')
        OR (NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL)
        OR (NEW.status IN ('new', 'contacted', 'no_response', 'suspended', 'rejected', 'pending_checkout', 'refund_failed') AND OLD.status IN ('confirmed', 'in_transit')) THEN
        UPDATE public.prime_shipments
           SET cancel_needed_at = now()
         WHERE order_id = NEW.id
           AND tenant_id = NEW.tenant_id
           AND cancelled_at IS NULL
           AND cancel_refused_at IS NULL;
    ELSE
        UPDATE public.prime_shipments
           SET push_needed_at = now()
         WHERE order_id = NEW.id
           AND tenant_id = NEW.tenant_id
           AND cancelled_at IS NULL;
    END IF;
    RETURN NULL;
END;
$function$;

-- The order changes that Prime must hear about. Beside the statuses above: how
-- many boxes there are, and who receives and who pays for a gift.
DROP TRIGGER trg_orders_prime_queue ON public.orders;
CREATE TRIGGER trg_orders_prime_queue
    AFTER UPDATE OF customer_name, phone, secondary_phone, city, governorate_code, validated_governorate_code,
        address_details, items, notes, price, delivery_fee, discount_amount, payment_status, prime_district,
        parcel_count, is_gift, payer, recipient_name, recipient_phone, status, deleted_at
    ON public.orders
    FOR EACH ROW WHEN (
        (NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled')
        OR (NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL)
        OR (NEW.status IN ('new', 'contacted', 'no_response', 'suspended', 'rejected', 'pending_checkout', 'refund_failed')
            AND OLD.status IN ('confirmed', 'in_transit'))
        OR (NEW.status IN ('confirmed', 'in_transit') AND NEW.deleted_at IS NULL
            AND OLD.status NOT IN ('confirmed', 'in_transit', 'return_pending'))
        OR (NEW.status IN ('confirmed', 'in_transit') AND NEW.deleted_at IS NULL
            AND (NEW.customer_name, NEW.phone, NEW.secondary_phone, NEW.city, NEW.governorate_code,
                 NEW.validated_governorate_code, NEW.address_details, NEW.items, NEW.notes, NEW.price,
                 NEW.delivery_fee, NEW.discount_amount, NEW.payment_status, NEW.prime_district,
                 NEW.parcel_count, NEW.is_gift, NEW.payer, NEW.recipient_name, NEW.recipient_phone)
                IS DISTINCT FROM
                (OLD.customer_name, OLD.phone, OLD.secondary_phone, OLD.city, OLD.governorate_code,
                 OLD.validated_governorate_code, OLD.address_details, OLD.items, OLD.notes, OLD.price,
                 OLD.delivery_fee, OLD.discount_amount, OLD.payment_status, OLD.prime_district,
                 OLD.parcel_count, OLD.is_gift, OLD.payer, OLD.recipient_name, OLD.recipient_phone))
    )
    EXECUTE FUNCTION public.prime_queue_order_change();

-- Prime takes a second to make a parcel, up to a minute when it is slow. What
-- happened to the order meanwhile found no parcel to queue itself on.
CREATE FUNCTION public.prime_shipment_catches_up()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_status  text;
    v_deleted timestamptz;
BEGIN
    SELECT o.status, o.deleted_at INTO v_status, v_deleted
      FROM public.orders o
     WHERE o.id = NEW.order_id AND o.tenant_id = NEW.tenant_id
       FOR SHARE;
    IF v_deleted IS NOT NULL
       OR v_status IN ('cancelled', 'new', 'contacted', 'no_response', 'suspended', 'rejected', 'pending_checkout', 'refund_failed') THEN
        NEW.cancel_needed_at := coalesce(NEW.cancel_needed_at, now());
    ELSE
        -- The push compares first: an order nobody touched costs no call.
        NEW.push_needed_at := coalesce(NEW.push_needed_at, now());
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.prime_shipment_catches_up() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_prime_shipment_catches_up
    BEFORE INSERT ON public.prime_shipments
    FOR EACH ROW EXECUTE FUNCTION public.prime_shipment_catches_up();

CREATE OR REPLACE FUNCTION public.process_return(_order_id uuid, _tenant_id uuid, _reason_label text, _changed_by_name text, _changed_by_avatar text, _destinations jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_prev_status text;
    v_order_tenant uuid;
    d    jsonb;
    pid  uuid;
    vid  uuid;
    qty  integer;
    dest text;
    is_ob boolean;
    d_stock integer;
    d_open_box integer;
    owner_tenant uuid;
    v_order public.orders%ROWTYPE;
    v_key text;
    v_ordered integer;
    v_routed jsonb := '{}'::jsonb;
BEGIN

    -- >>> SEC-4 GUARD
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    -- <<< SEC-4 GUARD
    SELECT * INTO v_order
      FROM public.orders WHERE id = _order_id AND tenant_id = _tenant_id
       FOR UPDATE;
    v_prev_status := v_order.status;
    v_order_tenant := v_order.tenant_id;

    IF v_prev_status IS NULL THEN
        RAISE EXCEPTION 'order % not found', _order_id;
    END IF;

    IF v_order_tenant IS DISTINCT FROM _tenant_id THEN
        RAISE EXCEPTION 'order not found in this store' USING ERRCODE = 'P0002';
    END IF;

    IF (v_order.is_return OR (v_order.is_replacement AND v_prev_status IN ('delivered', 'completed')))
       AND EXISTS (SELECT 1 FROM public.after_sale_items a WHERE a.order_id = _order_id) THEN
        RAISE EXCEPTION 'process_return: after-sale order %, take its pieces in on their after-sale lines', _order_id
            USING ERRCODE = 'P0001';
    END IF;

    -- Already processed? The order row is locked above, so a concurrent second call
    -- waits here and then sees the first call's ledger rows. Judged by the ledger, not
    -- by status: an order can be 'rejected' for other reasons, and undo_return leaves
    -- the original return:% rows in place and adds undo_return:% rows after them.
    -- Goods that left the shop again after the take-in can come back again.
    IF coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'return:%'),
           '-infinity'::timestamptz
       ) > coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id
               AND (reason LIKE 'undo_return:%' OR reason = 'trigger:FULFILLED:apply')),
           '-infinity'::timestamptz
       ) THEN
        RAISE EXCEPTION 'process_return: order % already processed', _order_id
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.orders
       SET status = 'rejected',
           rejection_reason = _reason_label,
           reason_id = (
               SELECT r.id FROM public.order_reasons r
                WHERE r.kind NOT IN ('refund', 'replacement')
                  AND (r.tenant_id = _tenant_id OR r.tenant_id IS NULL)
                  AND nullif(btrim(_reason_label), '') IN (r.label_ar, r.label_en)
                ORDER BY r.tenant_id NULLS LAST, r.is_active DESC, r.sort_order
                LIMIT 1),
           last_status_changed_by_name = _changed_by_name,
           last_status_changed_by_avatar = _changed_by_avatar,
           updated_at = now()
     WHERE id = _order_id;

    -- The parcel is in the shop: there is nothing left for Prime to stop.
    UPDATE public.prime_shipments
       SET cancel_needed_at = NULL
     WHERE order_id = _order_id AND tenant_id = _tenant_id AND cancel_needed_at IS NOT NULL;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, v_prev_status, 'rejected', now(), _reason_label, _changed_by_name, _tenant_id);

    IF _destinations IS NOT NULL AND jsonb_typeof(_destinations) = 'array' THEN
        FOR d IN SELECT value FROM jsonb_array_elements(_destinations)
        LOOP
            qty  := COALESCE(round((d->>'quantity')::numeric)::integer, 0);
            dest := d->>'dest';
            IF qty <= 0 THEN CONTINUE; END IF;

            vid := NULL; pid := NULL;
            IF nullif(d->>'variant_id','') IS NOT NULL
               AND (d->>'variant_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
                vid := (d->>'variant_id')::uuid;
            ELSIF nullif(d->>'product_id','') IS NOT NULL
                  AND (d->>'product_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
                pid := (d->>'product_id')::uuid;
            ELSE
                CONTINUE;
            END IF;

            -- F-001: the goods being routed must be this tenant's. Raising
            -- rolls back the whole return, status change included. A product
            -- deleted since the sale has no stock left to move.
            owner_tenant := NULL;
            IF vid IS NOT NULL THEN
                SELECT tenant_id INTO owner_tenant FROM public.product_variants WHERE id = vid;
            ELSE
                SELECT tenant_id INTO owner_tenant FROM public.products WHERE id = pid;
            END IF;
            IF NOT FOUND THEN CONTINUE; END IF;
            IF owner_tenant IS DISTINCT FROM _tenant_id THEN
                RAISE EXCEPTION 'process_return: % % does not belong to tenant %',
                    CASE WHEN vid IS NOT NULL THEN 'variant' ELSE 'product' END,
                    coalesce(vid, pid), _tenant_id
                    USING ERRCODE = '42501';
            END IF;

            -- No more pieces than the order holds of it, all lines together.
            -- A line with a variant counts for the variant, as in inv_apply.
            v_key := coalesce(vid, pid)::text;
            SELECT coalesce(sum(round((it->>'quantity')::numeric)), 0)::integer INTO v_ordered
              FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_order.items) = 'array' THEN v_order.items ELSE '[]'::jsonb END) it
             WHERE lower(coalesce(nullif(it->>'variant_id', ''), it->>'product_id')) = v_key;
            v_routed := jsonb_set(v_routed, ARRAY[v_key], to_jsonb(coalesce((v_routed->>v_key)::integer, 0) + qty));
            IF (v_routed->>v_key)::integer > v_ordered THEN
                RAISE EXCEPTION 'process_return: more pieces came back than order % holds', _order_id
                    USING ERRCODE = '22023';
            END IF;

            -- The status change above already put the piece back where it was
            -- sold from: new stock, or the open-box pile for an open-box line.
            is_ob := coalesce((d->>'is_open_box')::boolean, false);
            d_stock := 0;
            d_open_box := 0;
            IF dest = 'write_off' THEN
                IF is_ob THEN d_open_box := -qty; ELSE d_stock := -qty; END IF;
            ELSIF dest = 'open_box' AND NOT is_ob THEN
                d_stock := -qty;
                d_open_box := qty;
            END IF;

            IF d_stock <> 0 OR d_open_box <> 0 THEN
                IF vid IS NOT NULL THEN
                    UPDATE public.product_variants
                       SET stock_quantity    = coalesce(stock_quantity, 0) + d_stock,
                           open_box_quantity = coalesce(open_box_quantity, 0) + d_open_box
                     WHERE id = vid AND tenant_id = _tenant_id;
                ELSE
                    UPDATE public.products
                       SET stock_quantity    = coalesce(stock_quantity, 0) + d_stock,
                           open_box_quantity = coalesce(open_box_quantity, 0) + d_open_box
                     WHERE id = pid AND tenant_id = _tenant_id;
                END IF;
            END IF;
            INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
            VALUES (_tenant_id, pid, vid, _order_id, 0, d_stock, d_open_box,
                    'return:' || CASE WHEN dest IN ('write_off', 'open_box') THEN dest ELSE 'restock' END);
        END LOOP;
    END IF;
END;
$function$;

-- 5 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_storefront_order(_order_data jsonb, _tenant_id uuid, _paid_product_ids uuid[], _duplicate_window_minutes integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _idem text := NULLIF(_order_data->>'idempotency_key', '');
  _phone_key text := public.loyalty_phone_key(_order_data->>'phone');
  _existing jsonb;
  -- The applied coupon and its limits, from the server's published config
  -- (discountRedemption in packages/shared/src/discount.ts). Absent = no coupon.
  _coupon jsonb := NULLIF(_order_data->'coupon', 'null'::jsonb);
  _coupon_code text;
  _coupon_once boolean;
  _coupon_max integer;
  _coupon_used integer;
  -- The friend's code the checkout priced in ({code}), when it gave one.
  -- Absent = no referral.
  _referral jsonb := NULLIF(_order_data->'referral', 'null'::jsonb);
  _referral_ok boolean;
  -- The code or link that brought this order ({code_id, saved_iqd}): saved is
  -- what its own offer took off, 0 when it only marks who sent the shopper.
  _key jsonb := NULLIF(_order_data->'offer_key', 'null'::jsonb);
  _key_saved integer;
  _key_live boolean;
  _key_record boolean := false;
  _key_code record;
  -- The offers that lowered this order ([{offer_id, kind, saved_iqd}]).
  _offer_rows jsonb := NULLIF(_order_data->'offer_rows', 'null'::jsonb);
  _offer record;
  _referrer_phone text;
  -- The points the checkout's discount cost, taken with the order.
  _points jsonb := NULLIF(_order_data->'redeem_points', 'null'::jsonb);
  -- What create_order_atomic does not save itself: {scheduled_date, gift,
  -- is_test}, each optional.
  _on_create jsonb := NULLIF(_order_data->'on_create', 'null'::jsonb);
  _paid_lines jsonb;
  _result jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: storefront checkout only' USING ERRCODE = '42501';
  END IF;
  IF _tenant_id IS NULL THEN
    RAISE EXCEPTION 'create_storefront_order: _tenant_id is required' USING ERRCODE = '22004';
  END IF;
  IF _duplicate_window_minutes IS NULL OR _duplicate_window_minutes <= 0 THEN
    RAISE EXCEPTION 'create_storefront_order: _duplicate_window_minutes must be positive' USING ERRCODE = '22023';
  END IF;

  -- These are this function's to check and record; create_order_atomic has
  -- no place for them.
  _order_data := _order_data - 'coupon' - 'referral' - 'offer_key' - 'offer_rows' - 'redeem_points' - 'on_create';
  IF _coupon IS NOT NULL THEN
    IF jsonb_typeof(_coupon) <> 'object'
       OR jsonb_typeof(_coupon->'code_lower') IS DISTINCT FROM 'string'
       OR jsonb_typeof(_coupon->'once_per_phone') IS DISTINCT FROM 'boolean'
       OR coalesce(jsonb_typeof(_coupon->'max_uses'), 'null') NOT IN ('null', 'number') THEN
      RAISE EXCEPTION 'create_storefront_order: coupon must be {code_lower, once_per_phone, max_uses}'
        USING ERRCODE = '22023';
    END IF;
    _coupon_code := _coupon->>'code_lower';
    IF _coupon_code = '' OR length(_coupon_code) > 64 OR _coupon_code <> btrim(_coupon_code) THEN
      RAISE EXCEPTION 'create_storefront_order: coupon code_lower must be a trimmed code' USING ERRCODE = '22023';
    END IF;
    _coupon_once := (_coupon->>'once_per_phone')::boolean;
    IF jsonb_typeof(_coupon->'max_uses') = 'number' THEN
      IF (_coupon->>'max_uses') !~ '^[0-9]{1,9}$' THEN
        RAISE EXCEPTION 'create_storefront_order: coupon max_uses must be a whole number up to 999999999' USING ERRCODE = '22023';
      END IF;
      _coupon_max := (_coupon->>'max_uses')::integer;
    END IF;
    -- Every use is recorded against the buyer's phone, so a coupon order needs
    -- one (the storefront only sends Iraqi mobiles).
    IF _phone_key IS NULL THEN
      RAISE EXCEPTION 'create_storefront_order: a coupon order needs an Iraqi mobile number' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF _referral IS NOT NULL THEN
    IF jsonb_typeof(_referral) <> 'object'
       OR jsonb_typeof(_referral->'code') IS DISTINCT FROM 'string'
       OR btrim(_referral->>'code') = '' THEN
      RAISE EXCEPTION 'create_storefront_order: referral must be {code}' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF _key IS NOT NULL THEN
    IF jsonb_typeof(_key) <> 'object'
       OR jsonb_typeof(_key->'code_id') IS DISTINCT FROM 'string'
       OR coalesce(_key->>'saved_iqd', '') !~ '^[0-9]{1,9}$' THEN
      RAISE EXCEPTION 'create_storefront_order: offer_key must be {code_id, saved_iqd}' USING ERRCODE = '22023';
    END IF;
    _key_saved := (_key->>'saved_iqd')::integer;
  END IF;
  IF _offer_rows IS NOT NULL AND jsonb_typeof(_offer_rows) <> 'array' THEN
    RAISE EXCEPTION 'create_storefront_order: offer_rows must be a list' USING ERRCODE = '22023';
  END IF;
  IF _points IS NOT NULL AND (jsonb_typeof(_points) <> 'number' OR (_points #>> '{}') !~ '^[1-9][0-9]{0,8}$') THEN
    RAISE EXCEPTION 'create_storefront_order: redeem_points must be a positive whole number' USING ERRCODE = '22023';
  END IF;
  IF _on_create IS NOT NULL AND jsonb_typeof(_on_create) <> 'object' THEN
    RAISE EXCEPTION 'create_storefront_order: on_create must be an object' USING ERRCODE = '22023';
  END IF;

  -- The same per-tenant lock create_order_atomic takes (re-entrant in this
  -- transaction), so the duplicate check, the coupon count, the referral's
  -- first-order check and the inserts stay one critical section without
  -- serialising other stores' checkouts.
  PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || _tenant_id::text, 0));

  -- A key this tenant has seen is create_order_atomic's to answer: a same-key
  -- resend must get ITS order back as a replay, never a "duplicate". Its
  -- coupon use was recorded when it was placed.
  IF _idem IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.orders WHERE tenant_id = _tenant_id AND idempotency_key = _idem
  ) THEN
    RETURN public.create_order_atomic(_order_data, _tenant_id);
  END IF;

  -- A repeat is the SAME order again: the same paid lines (product, variant,
  -- quantity and, for a box, its pieces) to the same place, receiver and
  -- delivery day, for the same money. A shopper who corrects one of those, or
  -- sends the same gift to somebody else, is placing the order they meant,
  -- and it goes through (the duplicate_order risk flag still tells staff). A
  -- bigger discount is a code added on the second try; a smaller one is only
  -- what a once-per-phone offer leaves for the repeat itself. On the earlier order, a free gift (price 0) and an
  -- add-on taken after the order do not count: the shopper's form never sent
  -- them. With no paid lines there is nothing to compare.
  IF _phone_key IS NOT NULL AND coalesce(array_length(_paid_product_ids, 1), 0) > 0 THEN
    _paid_lines := public.storefront_order_lines_key(_order_data->'items');
    SELECT to_jsonb(o.*) INTO _existing
      FROM public.orders o
     WHERE o.tenant_id = _tenant_id
       AND public.loyalty_phone_key(o.phone) = _phone_key
       AND o.deleted_at IS NULL
       AND coalesce(o.is_test, false) = false
       AND o.status NOT IN ('pending_checkout', 'cancelled', 'rejected')
       AND o.created_at > now() - make_interval(mins => _duplicate_window_minutes)
       AND o.governorate_code IS NOT DISTINCT FROM (_order_data->>'governorate_code')
       AND regexp_replace(coalesce(o.address_details, ''), '\s+', '', 'g')
           = regexp_replace(coalesce(_order_data->>'address_details', ''), '\s+', '', 'g')
       AND public.loyalty_phone_key(o.recipient_phone)
           IS NOT DISTINCT FROM public.loyalty_phone_key(_on_create->'gift'->>'recipient_phone')
       AND o.scheduled_date IS NOT DISTINCT FROM (_on_create->>'scheduled_date')::date
       AND nullif(o.delivery_slot, '') IS NOT DISTINCT FROM nullif(_order_data->>'delivery_slot', '')
       AND coalesce((_order_data->>'discount_amount')::numeric, 0) <= coalesce(o.discount_amount, 0)
       AND _paid_lines <> '[]'::jsonb
       AND public.storefront_order_lines_key(o.items) = _paid_lines
     ORDER BY o.created_at DESC
     LIMIT 1;

    IF _existing IS NOT NULL THEN
      RETURN _existing || jsonb_build_object('idempotent_replay', true, 'duplicate_guard', true);
    END IF;
  END IF;

  -- An unpaid shop's storefront takes its lock allowance, then pauses. The
  -- shopper's phone is already kept by the abandoned-cart capture.
  IF NOT public.take_lock_order_slot(_tenant_id) THEN
    RAISE EXCEPTION 'This store is not taking new orders right now'
      USING ERRCODE = 'P0001', HINT = 'BILLING_PAUSED';
  END IF;

  -- Coupon limits. A refusal rolls back the whole call (the lock slot above
  -- included); the checkout shows the shopper why (COUPON_* hints). Nested
  -- under the coupon test so a checkout without a code never plans a query
  -- on the uses.
  IF _coupon IS NOT NULL THEN
    IF _coupon_once AND EXISTS (
      SELECT 1
        FROM public.coupon_redemptions_counted c
       WHERE c.tenant_id = _tenant_id
         AND c.code_lower = _coupon_code
         AND c.phone_normalized = _phone_key
    ) THEN
      RAISE EXCEPTION 'This phone has already used this coupon'
        USING ERRCODE = 'P0001', HINT = 'COUPON_USED_BY_PHONE';
    END IF;
    -- The total is counted only for a capped code, and only up to the cap:
    -- past it, more rows change nothing.
    IF _coupon_max IS NOT NULL THEN
      SELECT count(*) INTO _coupon_used
        FROM (SELECT 1
                FROM public.coupon_redemptions_counted c
               WHERE c.tenant_id = _tenant_id
                 AND c.code_lower = _coupon_code
               LIMIT _coupon_max) capped;
      IF _coupon_used >= _coupon_max THEN
        RAISE EXCEPTION 'This coupon has no uses left'
          USING ERRCODE = 'P0001', HINT = 'COUPON_USED_UP';
      END IF;
    END IF;
  END IF;

  -- The friend's discount, asked again under the lock: the same rule the
  -- checkout asked before it (the code is this store's, not the buyer's own,
  -- and this phone has no live order here yet), now seeing every order placed
  -- before this one took the lock. A refusal rolls back the whole call, as a
  -- coupon's does.
  IF _referral IS NOT NULL THEN
    SELECT rc.ok, rc.referrer_phone INTO _referral_ok, _referrer_phone
      FROM public.referral_check(_tenant_id, _referral->>'code', _order_data->>'phone') rc;
    IF _referral_ok IS NOT TRUE THEN
      RAISE EXCEPTION 'This referral code is for this phone''s first order only'
        USING ERRCODE = 'P0001', HINT = 'REFERRAL_NOT_ELIGIBLE';
    END IF;
  END IF;

  -- The code's own rules, read here from its row under the lock, never taken
  -- from the caller. They guard the saving: a code that took nothing off this
  -- order (its condition was not met, or it carries no offer) only marks who
  -- sent the shopper, uses nothing up and is never a reason to refuse.
  IF _key IS NOT NULL THEN
    SELECT c.id, c.code_lower, c.once_per_phone, c.max_uses, c.partner_id,
           p.commission_kind, p.commission_value, p.phone_key AS partner_phone,
           (c.is_active AND (c.ends_at IS NULL OR c.ends_at > now()) AND coalesce(p.is_active, true)) AS live
      INTO _key_code
      FROM public.offer_codes c
      LEFT JOIN public.offer_partners p ON p.id = c.partner_id
     WHERE c.id = (_key->>'code_id')::uuid AND c.tenant_id = _tenant_id;
    _key_live := FOUND AND _key_code.live;
    IF _key_saved > 0 THEN
      IF NOT _key_live OR _phone_key IS NULL THEN
        RAISE EXCEPTION 'This code is no longer running' USING ERRCODE = 'P0001', HINT = 'OFFER_KEY_ENDED';
      END IF;
      IF _key_code.once_per_phone
         AND public.offer_code_used(_tenant_id, _key_code.id, _phone_key, 1) > 0 THEN
        RAISE EXCEPTION 'This phone has already used this code'
          USING ERRCODE = 'P0001', HINT = 'COUPON_USED_BY_PHONE';
      END IF;
      IF _key_code.max_uses IS NOT NULL
         AND public.offer_code_used(_tenant_id, _key_code.id, NULL, _key_code.max_uses) >= _key_code.max_uses THEN
        RAISE EXCEPTION 'This code has no uses left' USING ERRCODE = 'P0001', HINT = 'COUPON_USED_UP';
      END IF;
    END IF;
    _key_record := _key_live AND _phone_key IS NOT NULL;
  END IF;

  -- The limits of the offers themselves (first N orders, once per phone).
  IF _offer_rows IS NOT NULL THEN
    FOR _offer IN
      SELECT f.id, f.max_orders, f.once_per_phone
        FROM public.offers f
       WHERE f.tenant_id = _tenant_id
         AND (f.max_orders IS NOT NULL OR f.once_per_phone)
         AND f.id IN (SELECT (r.item->>'offer_id')::uuid FROM jsonb_array_elements(_offer_rows) AS r(item))
       ORDER BY f.id
    LOOP
      IF _offer.once_per_phone AND _phone_key IS NOT NULL
         AND public.offer_used(_tenant_id, _offer.id, _phone_key, 1) > 0 THEN
        RAISE EXCEPTION 'This phone has already used this offer'
          USING ERRCODE = 'P0001', HINT = 'OFFER_USED_BY_PHONE', DETAIL = _offer.id::text;
      END IF;
      IF _offer.max_orders IS NOT NULL
         AND public.offer_used(_tenant_id, _offer.id, NULL, _offer.max_orders) >= _offer.max_orders THEN
        RAISE EXCEPTION 'This offer has no orders left'
          USING ERRCODE = 'P0001', HINT = 'OFFER_USED_UP', DETAIL = _offer.id::text;
      END IF;
    END LOOP;
  END IF;

  _result := public.create_order_atomic(_order_data, _tenant_id);

  IF _key_record AND NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    -- The partner's terms are copied onto the order: a rate changed later
    -- never changes what an order already placed earns.
    INSERT INTO public.coupon_redemptions
      (tenant_id, code_lower, phone_normalized, order_id, saved_iqd,
       code_id, partner_id, commission_kind, commission_value, own_order)
    VALUES
      (_tenant_id, _key_code.code_lower, _phone_key, (_result->>'id')::uuid, _key_saved,
       _key_code.id, _key_code.partner_id, _key_code.commission_kind, _key_code.commission_value,
       _key_code.partner_phone IS NOT NULL AND _key_code.partner_phone = _phone_key);
  END IF;

  IF _offer_rows IS NOT NULL AND NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    INSERT INTO public.order_offers (tenant_id, order_id, offer_id, kind, saved_iqd, phone_normalized)
    SELECT _tenant_id, (_result->>'id')::uuid, (r.item->>'offer_id')::uuid, r.item->>'kind',
           (r.item->>'saved_iqd')::integer, _phone_key
      FROM jsonb_array_elements(_offer_rows) AS r(item)
    ON CONFLICT (order_id, offer_id, kind) DO NOTHING;
  END IF;

  IF _coupon IS NOT NULL AND NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    INSERT INTO public.coupon_redemptions (tenant_id, code_lower, phone_normalized, order_id)
    VALUES (_tenant_id, _coupon_code, _phone_key, (_result->>'id')::uuid);
  END IF;

  IF NOT coalesce((_result->>'idempotent_replay')::boolean, false) THEN
    -- Raises insufficient_points when the balance no longer covers it, which
    -- rolls the order back too.
    IF _points IS NOT NULL THEN
      PERFORM public.adjust_customer_points(
        _tenant_id, _order_data->>'phone', -((_points #>> '{}')::integer), 'redeem', (_result->>'id')::uuid);
    END IF;

    -- Who referred this buyer (trg_referral_order_changed pays from it on
    -- delivery). Only a checkout that states the discount it gave has it
    -- recorded here; an older one writes the row itself.
    IF _referral ? 'discount_iqd' THEN
      INSERT INTO public.referrals (tenant_id, order_id, code, referrer_phone, referee_phone, discount_iqd)
      VALUES (_tenant_id, (_result->>'id')::uuid, _referral->>'code', _referrer_phone,
              _order_data->>'phone', round((_referral->>'discount_iqd')::numeric)::integer);
    END IF;

    IF _on_create IS NOT NULL THEN
      UPDATE public.orders o
         SET scheduled_date  = CASE WHEN _on_create ? 'scheduled_date' THEN (_on_create->>'scheduled_date')::date ELSE o.scheduled_date END,
             is_test         = CASE WHEN _on_create->>'is_test' = 'true' THEN true ELSE o.is_test END,
             is_gift         = CASE WHEN _on_create ? 'gift' THEN true ELSE o.is_gift END,
             gift_message    = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'gift_message' ELSE o.gift_message END,
             gift_anonymous  = CASE WHEN _on_create ? 'gift' THEN (_on_create->'gift'->>'gift_anonymous')::boolean ELSE o.gift_anonymous END,
             gift_surprise   = CASE WHEN _on_create ? 'gift' THEN (_on_create->'gift'->>'gift_surprise')::boolean ELSE o.gift_surprise END,
             recipient_name  = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'recipient_name' ELSE o.recipient_name END,
             recipient_phone = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'recipient_phone' ELSE o.recipient_phone END,
             payer           = CASE WHEN _on_create ? 'gift' THEN _on_create->'gift'->>'payer' ELSE o.payer END
       WHERE o.id = (_result->>'id')::uuid
         AND o.tenant_id = _tenant_id;
    END IF;
  END IF;

  RETURN _result;
END;
$function$;

-- 6 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.referral_check(_tenant_id uuid, _code text, _phone text)
 RETURNS TABLE(ok boolean, reason text, referrer_phone text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _referrer text;
    _buyer    text := public.loyalty_phone_key(_phone);
BEGIN
    SELECT rc.phone INTO _referrer
    FROM public.referral_codes rc
    WHERE rc.tenant_id = _tenant_id AND rc.code = upper(regexp_replace(coalesce(_code, ''), '\s', '', 'g'));
    IF _referrer IS NULL THEN
        RETURN QUERY SELECT false, 'unknown'::text, NULL::text; RETURN;
    END IF;
    IF _buyer IS NOT NULL AND _buyer = _referrer THEN
        RETURN QUERY SELECT false, 'self'::text, _referrer; RETURN;
    END IF;
    IF _buyer IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.tenant_id = _tenant_id
          AND o.deleted_at IS NULL
          AND public.loyalty_phone_key(o.phone) = _buyer
          AND o.status NOT IN ('cancelled', 'rejected', 'pending_checkout')
    ) THEN
        RETURN QUERY SELECT false, 'not_first_order'::text, _referrer; RETURN;
    END IF;
    RETURN QUERY SELECT true, 'ok'::text, _referrer;
END;
$function$;

CREATE OR REPLACE FUNCTION public.orders_abandoned_cart_before_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _junk text;
    _real uuid;
BEGIN
    -- Never trust caller-supplied values for these columns.
    NEW.abandoned_cart_at := NULL;
    NEW.abandoned_cart_outcome := NULL;
    NEW.abandoned_cart_resolved_at := NULL;
    NEW.abandoned_cart_resolved_by_name := NULL;
    NEW.abandoned_cart_order_id := NULL;

    IF NEW.status IS DISTINCT FROM 'pending_checkout' OR NEW.tenant_id IS NULL THEN
        RETURN NEW;
    END IF;

    NEW.abandoned_cart_at := coalesce(NEW.created_at, now());
    IF NEW.deleted_at IS NOT NULL THEN
        RETURN NEW;
    END IF;

    _junk := public.abandoned_cart_junk_reason(
        NEW.phone, NEW.governorate_code, NEW.city, NEW.address_details, NEW.source);
    IF _junk IS NOT NULL THEN
        NEW.deleted_at := now();
        NEW.abandoned_cart_outcome := _junk;
        NEW.abandoned_cart_resolved_at := now();
        RETURN NEW;
    END IF;

    -- The customer ordered within 24 h of this checkout: it is the leftover
    -- of that order, not a lead. An order that was cancelled or refused leaves
    -- them without one: that is a customer to call. Measured from the checkout's own time, so a
    -- LightFunnels sync importing old checkouts applies the same rule.
    SELECT o.id INTO _real
    FROM public.orders o
    WHERE o.tenant_id = NEW.tenant_id
      AND o.deleted_at IS NULL
      AND public.normalize_phone(o.phone) = public.normalize_phone(NEW.phone)
      AND o.status NOT IN ('pending_checkout', 'cancelled', 'rejected')
      AND o.created_at BETWEEN NEW.abandoned_cart_at - interval '24 hours'
                           AND NEW.abandoned_cart_at + interval '24 hours'
    ORDER BY o.created_at DESC
    LIMIT 1;

    IF _real IS NOT NULL THEN
        NEW.deleted_at := now();
        NEW.abandoned_cart_outcome := 'already_ordered';
        NEW.abandoned_cart_resolved_at := now();
        NEW.abandoned_cart_order_id := _real;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.orders_abandoned_cart_before_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _name text;
BEGIN
    IF current_setting('app.abandoned_cart_internal', true) = 'on' THEN
        RETURN NEW;
    END IF;

    NEW.abandoned_cart_at := OLD.abandoned_cart_at;
    NEW.abandoned_cart_outcome := OLD.abandoned_cart_outcome;
    NEW.abandoned_cart_resolved_at := OLD.abandoned_cart_resolved_at;
    NEW.abandoned_cart_resolved_by_name := OLD.abandoned_cart_resolved_by_name;
    NEW.abandoned_cart_order_id := OLD.abandoned_cart_order_id;

    -- Staff took the cart out of Abandoned.
    IF OLD.status = 'pending_checkout'
       AND NEW.status IS DISTINCT FROM 'pending_checkout'
       AND NEW.deleted_at IS NULL THEN
        _name := NULLIF(btrim(coalesce(NEW.last_status_changed_by_name, '')), '');
        IF _name IS NULL AND auth.uid() IS NOT NULL THEN
            SELECT NULLIF(btrim(coalesce(up.display_name, '')), '') INTO _name
            FROM public.user_profiles up WHERE up.id = auth.uid();
        END IF;
        NEW.abandoned_cart_at := coalesce(OLD.abandoned_cart_at, OLD.created_at);
        NEW.abandoned_cart_outcome := 'contacted';
        NEW.abandoned_cart_resolved_at := now();
        NEW.abandoned_cart_resolved_by_name := _name;
        RETURN NEW;
    END IF;

    -- An order moved back into Abandoned is an open cart again.
    IF NEW.status = 'pending_checkout'
       AND OLD.status IS DISTINCT FROM 'pending_checkout' THEN
        -- An order that never was a cart stays an order: as a cart, the next
        -- order of this phone would put it in the trash.
        IF OLD.abandoned_cart_at IS NULL THEN
            RAISE EXCEPTION 'order % is a real order, not an unfinished checkout', OLD.order_id
                USING ERRCODE = '23514';
        END IF;
        NEW.abandoned_cart_at := OLD.abandoned_cart_at;
        NEW.abandoned_cart_outcome := NULL;
        NEW.abandoned_cart_resolved_at := NULL;
        NEW.abandoned_cart_resolved_by_name := NULL;
        RETURN NEW;
    END IF;

    -- Restored from the trash: staff want it, so the sweep leaves it alone.
    IF NEW.status = 'pending_checkout'
       AND OLD.deleted_at IS NOT NULL
       AND NEW.deleted_at IS NULL THEN
        NEW.abandoned_cart_at := coalesce(OLD.abandoned_cart_at, OLD.created_at);
        NEW.abandoned_cart_outcome := 'kept';
        NEW.abandoned_cart_resolved_at := NULL;
        NEW.abandoned_cart_resolved_by_name := NULL;
        NEW.abandoned_cart_order_id := NULL;
    END IF;

    RETURN NEW;
END;
$function$;

-- 7 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auto_move_to_no_response(p_hours integer DEFAULT 48)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_moved integer := 0;
    r record;
BEGIN
    IF p_hours IS NULL OR p_hours < 1 THEN
        RAISE EXCEPTION 'p_hours must be at least 1';
    END IF;

    FOR r IN
        SELECT o.id, o.order_id
        FROM public.orders o
        WHERE o.status = 'contacted'
          AND o.deleted_at IS NULL
          AND o.tenant_id IS NOT NULL
          AND o.last_contacted_at IS NOT NULL
          AND o.last_contacted_at < now() - make_interval(hours => p_hours)
          AND NOT EXISTS (
              SELECT 1 FROM public.order_status_history h
               WHERE h.order_id = o.id
                 AND h.to_status = 'contacted'
                 AND h.from_status IS DISTINCT FROM 'contacted'
                 AND h.changed_at >= now() - make_interval(hours => p_hours))
          -- They wrote back: staff read it, the timer does not.
          AND NOT EXISTS (
              SELECT 1 FROM public.whatsapp_logs l
               WHERE l.order_uuid = o.id
                 AND l.tenant_id = o.tenant_id
                 AND l.direction = 'inbound'
                 AND l.created_at > o.last_contacted_at)
          AND (o.scheduled_date IS NULL OR o.scheduled_date <= (now() AT TIME ZONE 'Asia/Baghdad')::date)
    LOOP
        BEGIN
            UPDATE public.orders
            SET status = 'no_response',
                last_status_changed_by_name = 'System',
                last_status_changed_by_avatar = NULL
            WHERE id = r.id
              AND status = 'contacted'
              AND last_contacted_at < now() - make_interval(hours => p_hours);

            IF FOUND THEN
                v_moved := v_moved + 1;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'auto_move_to_no_response: order % skipped: %', r.order_id, SQLERRM;
        END;
    END LOOP;

    RETURN v_moved;
END;
$function$;

-- 8 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.orders_order_id_server_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'orders are created through the server (create_order_atomic); order_id is assigned by the server'
        USING ERRCODE = '42501';
    ELSIF NEW.order_id IS DISTINCT FROM OLD.order_id THEN
      RAISE EXCEPTION 'order_id can only be changed through the server'
        USING ERRCODE = '42501';
    ELSIF NEW.sequence_number IS DISTINCT FROM OLD.sequence_number THEN
      RAISE EXCEPTION 'the short order number can only be changed through the server'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER trg_orders_order_id_server_only ON public.orders;
CREATE TRIGGER trg_orders_order_id_server_only
    BEFORE INSERT OR UPDATE OF order_id, sequence_number ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.orders_order_id_server_only();

-- 9 ---------------------------------------------------------------------------
-- "The customer wrote" is done once staff move the order. The bot's own moves
-- keep it: nobody has read the message yet.
CREATE FUNCTION public.orders_drop_read_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user = 'authenticated' THEN
    NEW.attention_reasons := array_remove(NEW.attention_reasons, 'reply_wrote');
    NEW.needs_attention := COALESCE(cardinality(NEW.attention_reasons), 0) > 0;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.orders_drop_read_reply() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_orders_drop_read_reply
    BEFORE UPDATE OF status ON public.orders
    FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status AND 'reply_wrote' = ANY (NEW.attention_reasons))
    EXECUTE FUNCTION public.orders_drop_read_reply();
