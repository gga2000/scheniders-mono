-- Taking in a returned piece can be undone (order path audit, F7).
--
-- receive_after_sale_item was one way: a wrong tap on "sealed" left a broken
-- piece on the shelf for good, and a wrong "damaged" or "not returned" put a
-- warning on the customer that nobody could take back.
--
--   settled_at                     when the line was closed, whatever came
--                                  back. received_at stays empty for a piece
--                                  that never arrived, so it could not say.
--   undo_receive_after_sale_item   takes out of the stock what the intake put
--                                  in and puts the line back in waiting. No
--                                  time limit: a piece marked "not returned"
--                                  can turn up weeks later. Stock may go below
--                                  0: the piece was sold meanwhile, and that is
--                                  the real shortage. The server only.
--   piece_received, piece_undone   both leave a line in the history of the
--                                  refund or replacement, with who did it.

SET LOCAL lock_timeout = '3s';

ALTER TABLE public.after_sale_items ADD COLUMN settled_at timestamptz;
COMMENT ON COLUMN public.after_sale_items.settled_at IS
    'When the line was closed: received, or marked as never sent back. Empty while it waits.';

UPDATE public.after_sale_items
   SET settled_at = coalesce(received_at, created_at)
 WHERE disposition IS NOT NULL;

ALTER TABLE public.after_sale_items
    ADD CONSTRAINT after_sale_items_settled_shape CHECK ((disposition IS NULL) = (settled_at IS NULL));

CREATE INDEX idx_after_sale_items_settled ON public.after_sale_items(tenant_id, settled_at DESC)
    WHERE settled_at IS NOT NULL;

-- Every kind live has on 25 Dec 2026, plus the two new ones.
ALTER TABLE public.order_events DROP CONSTRAINT order_events_kind_check;
ALTER TABLE public.order_events ADD CONSTRAINT order_events_kind_check CHECK (kind IN (
    'edit', 'flag', 'label_printed',
    'courier_submitted', 'courier_status', 'courier_synced',
    'courier_sync_failed', 'courier_cancelled', 'courier_resent',
    'payment_checked', 'payment_unchecked', 'refund_status',
    'self_confirmed', 'shopper_request', 'shopper_request_answered',
    'repeat_stopped', 'piece_received', 'piece_undone'));

CREATE OR REPLACE FUNCTION public.receive_after_sale_item(_tenant_id uuid, _item_id uuid, _condition text, _note text DEFAULT NULL::text, _received_by text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _row   public.after_sale_items%ROWTYPE;
    _disp  text;
    _actor text := nullif(btrim(_received_by), '');
    _child_status     text;
    _child_deleted_at timestamptz;
BEGIN
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'receive_after_sale_item: tenant_id is required' USING ERRCODE = '22023';
    END IF;
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids())
           OR NOT public.has_tenant_permission(_tenant_id, 'orders.edit') THEN
            RAISE EXCEPTION 'Unauthorized: orders.edit permission required' USING ERRCODE = '42501';
        END IF;
        -- Only the server may say who it was; a signed-in person signs as themselves.
        _actor := public.order_event_actor_name(auth.uid());
    END IF;
    _disp := CASE _condition
        WHEN 'sealed' THEN 'restock'
        WHEN 'opened_usable' THEN 'open_box'
        WHEN 'damaged' THEN 'write_off'
        WHEN 'missing' THEN 'not_returned'
    END;
    IF _disp IS NULL THEN
        RAISE EXCEPTION 'condition must be sealed, opened_usable, damaged or missing' USING ERRCODE = '22023';
    END IF;

    -- The refund or swap itself first, as a status change locks it: one that is
    -- called off at this moment either waits for the piece or is seen here.
    SELECT o.status, o.deleted_at INTO _child_status, _child_deleted_at
      FROM public.orders o
      JOIN public.after_sale_items a ON a.order_id = o.id
     WHERE a.id = _item_id AND a.tenant_id = _tenant_id AND o.tenant_id = _tenant_id
       FOR NO KEY UPDATE OF o;
    SELECT * INTO _row FROM public.after_sale_items
     WHERE id = _item_id AND tenant_id = _tenant_id
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'after-sale line % not found', _item_id USING ERRCODE = '23503';
    END IF;
    IF _child_deleted_at IS NOT NULL OR _child_status IN ('cancelled', 'refund_failed', 'rejected') THEN
        RAISE EXCEPTION 'this refund or replacement was called off, so its piece is not expected' USING ERRCODE = '22023';
    END IF;
    IF _row.direction <> 'back' OR NOT _row.expects_back THEN
        RAISE EXCEPTION 'this line is not expected back' USING ERRCODE = '22023';
    END IF;
    IF _row.disposition IS NOT NULL THEN
        RAISE EXCEPTION 'this line was already received' USING ERRCODE = '22023';
    END IF;

    IF _disp IN ('restock', 'open_box') AND coalesce(_row.variant_id, _row.product_id) IS NOT NULL THEN
        IF _row.variant_id IS NOT NULL THEN
            UPDATE public.product_variants
               SET stock_quantity    = stock_quantity + CASE WHEN _disp = 'restock' THEN _row.qty ELSE 0 END,
                   open_box_quantity = coalesce(open_box_quantity, 0) + CASE WHEN _disp = 'open_box' THEN _row.qty ELSE 0 END
             WHERE id = _row.variant_id AND tenant_id = _tenant_id;
        ELSE
            UPDATE public.products
               SET stock_quantity    = stock_quantity + CASE WHEN _disp = 'restock' THEN _row.qty ELSE 0 END,
                   open_box_quantity = coalesce(open_box_quantity, 0) + CASE WHEN _disp = 'open_box' THEN _row.qty ELSE 0 END
             WHERE id = _row.product_id AND tenant_id = _tenant_id;
        END IF;
        IF FOUND THEN
            INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
            VALUES (_tenant_id, CASE WHEN _row.variant_id IS NULL THEN _row.product_id END, _row.variant_id, _row.order_id, 0,
                    CASE WHEN _disp = 'restock' THEN _row.qty ELSE 0 END,
                    CASE WHEN _disp = 'open_box' THEN _row.qty ELSE 0 END,
                    'after_sale:' || _disp);
        END IF;
    END IF;

    UPDATE public.after_sale_items
       SET condition = CASE WHEN _disp = 'not_returned' THEN NULL ELSE _condition END,
           disposition = _disp,
           received_at = CASE WHEN _disp = 'not_returned' THEN NULL ELSE now() END,
           settled_at = now(),
           received_by = _actor,
           inspected_note = _note
     WHERE id = _item_id
    RETURNING * INTO _row;

    INSERT INTO public.order_events (tenant_id, order_id, kind, actor_id, actor_name, data)
    VALUES (_tenant_id, _row.order_id, 'piece_received', auth.uid(), coalesce(_actor, 'System'),
            jsonb_build_object('name', _row.name, 'variant', _row.variant_name, 'qty', _row.qty,
                               'condition', _condition, 'note', _note));

    RETURN to_jsonb(_row);
END;
$function$;

CREATE FUNCTION public.undo_receive_after_sale_item(_tenant_id uuid, _item_id uuid, _undone_by text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _was public.after_sale_items%ROWTYPE;
    _row public.after_sale_items%ROWTYPE;
BEGIN
    -- The locks receive_after_sale_item takes, in the same order: a second undo
    -- waits, then finds nothing to undo.
    PERFORM 1
      FROM public.orders o
      JOIN public.after_sale_items a ON a.order_id = o.id
     WHERE a.id = _item_id AND a.tenant_id = _tenant_id AND o.tenant_id = _tenant_id
       FOR NO KEY UPDATE OF o;
    SELECT * INTO _was FROM public.after_sale_items
     WHERE id = _item_id AND tenant_id = _tenant_id
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'after-sale line % not found', _item_id USING ERRCODE = '23503';
    END IF;
    IF _was.disposition IS NULL THEN
        RAISE EXCEPTION 'this line is not received' USING ERRCODE = '22023';
    END IF;

    IF _was.disposition IN ('restock', 'open_box') AND coalesce(_was.variant_id, _was.product_id) IS NOT NULL THEN
        IF _was.variant_id IS NOT NULL THEN
            UPDATE public.product_variants
               SET stock_quantity    = stock_quantity - CASE WHEN _was.disposition = 'restock' THEN _was.qty ELSE 0 END,
                   open_box_quantity = coalesce(open_box_quantity, 0) - CASE WHEN _was.disposition = 'open_box' THEN _was.qty ELSE 0 END
             WHERE id = _was.variant_id AND tenant_id = _tenant_id;
        ELSE
            UPDATE public.products
               SET stock_quantity    = stock_quantity - CASE WHEN _was.disposition = 'restock' THEN _was.qty ELSE 0 END,
                   open_box_quantity = coalesce(open_box_quantity, 0) - CASE WHEN _was.disposition = 'open_box' THEN _was.qty ELSE 0 END
             WHERE id = _was.product_id AND tenant_id = _tenant_id;
        END IF;
        IF FOUND THEN
            INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
            VALUES (_tenant_id, CASE WHEN _was.variant_id IS NULL THEN _was.product_id END, _was.variant_id, _was.order_id, 0,
                    CASE WHEN _was.disposition = 'restock' THEN -_was.qty ELSE 0 END,
                    CASE WHEN _was.disposition = 'open_box' THEN -_was.qty ELSE 0 END,
                    'undo_after_sale:' || _was.disposition);
        END IF;
    END IF;

    UPDATE public.after_sale_items
       SET condition = NULL,
           disposition = NULL,
           received_at = NULL,
           settled_at = NULL,
           received_by = NULL,
           inspected_note = NULL
     WHERE id = _item_id
    RETURNING * INTO _row;

    INSERT INTO public.order_events (tenant_id, order_id, kind, actor_name, data)
    VALUES (_tenant_id, _was.order_id, 'piece_undone', coalesce(nullif(btrim(_undone_by), ''), 'System'),
            jsonb_build_object('name', _was.name, 'variant', _was.variant_name, 'qty', _was.qty,
                               'condition', coalesce(_was.condition, 'missing'), 'note', _was.inspected_note));

    RETURN to_jsonb(_row);
END;
$function$;

REVOKE ALL ON FUNCTION public.undo_receive_after_sale_item(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.undo_receive_after_sale_item(uuid, uuid, text) TO service_role;
