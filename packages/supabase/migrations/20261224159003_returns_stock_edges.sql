-- Returns desk: stock stays right at the edges (order path audit round 1).
--
-- C2. A refund order scanned at the desk was rejected: its piece never reached
--     the shelf and the refund was forgotten. Orders with after-sale lines are
--     refused here; their pieces come in through receive_after_sale_item. A
--     replacement still on its way may come back whole, like any parcel.
-- C3. Damaged and open-box pieces were taken off with GREATEST(0, ...), which
--     wiped a shortage (stock can be below 0) and broke the ledger's sum.
-- C4. A line sold as open box counts against the open-box pile, not new stock.
-- C8. A product deleted since the sale has no stock to move: its line is
--     skipped instead of blocking the whole return.
-- C9. An order sent again after a take-in can be taken in again.
-- F8. reason_id follows the reason the desk saved; an old one stayed before.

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
REVOKE ALL ON FUNCTION public.process_return(uuid, uuid, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_return(uuid, uuid, text, text, text, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.undo_return(_order_id uuid, _tenant_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_prev_status text;
    v_order_tenant uuid;
    v_cutoff timestamptz;
    v_back_to text;
    v_desk_at timestamptz;
    v_prev_reason text;
    r RECORD;
BEGIN
    -- >>> SEC-4 GUARD
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: tenant membership required'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    -- <<< SEC-4 GUARD

    SELECT status, tenant_id INTO v_prev_status, v_order_tenant
      FROM public.orders WHERE id = _order_id AND tenant_id = _tenant_id
       FOR UPDATE;

    IF v_prev_status IS NULL THEN
        RAISE EXCEPTION 'order % not found', _order_id;
    END IF;

    IF v_order_tenant IS DISTINCT FROM _tenant_id THEN
        RAISE EXCEPTION 'order not found in this store' USING ERRCODE = 'P0002';
    END IF;

    IF v_prev_status <> 'rejected' THEN
        RAISE EXCEPTION 'undo_return: order % is not in rejected state (status=%)', _order_id, v_prev_status;
    END IF;

    -- Where the order was before the return: the newest move into 'rejected'.
    SELECT h.from_status, h.changed_at INTO v_back_to, v_desk_at
      FROM public.order_status_history h
     WHERE h.order_id = _order_id
       AND h.tenant_id = _tenant_id
       AND h.to_status = 'rejected'
       AND h.notes IS DISTINCT FROM 'undo_return'
     ORDER BY h.changed_at DESC
     LIMIT 1;
    v_back_to := coalesce(nullif(btrim(v_back_to), ''), 'confirmed');

    IF v_back_to = 'rejected' THEN
        SELECT h.notes INTO v_prev_reason
          FROM public.order_status_history h
         WHERE h.order_id = _order_id
           AND h.tenant_id = _tenant_id
           AND h.to_status = 'rejected'
           AND h.changed_at < v_desk_at
           AND nullif(btrim(h.notes), '') IS NOT NULL
           AND h.notes <> 'undo_return'
         ORDER BY h.changed_at DESC
         LIMIT 1;
    END IF;

    SELECT MAX(created_at) INTO v_cutoff
      FROM public.inventory_ledger
     WHERE order_id = _order_id
       AND tenant_id = _tenant_id
       AND reason LIKE 'return:%';

    -- An order that stays rejected passes the status check again, so a second
    -- undo must not give the same stock back twice: judged by the ledger, as
    -- process_return judges «already processed».
    IF v_cutoff IS NOT NULL AND coalesce(
           (SELECT max(created_at) FROM public.inventory_ledger
             WHERE order_id = _order_id AND tenant_id = _tenant_id AND reason LIKE 'undo_return:%'),
           '-infinity'::timestamptz
       ) >= v_cutoff THEN
        RAISE EXCEPTION 'undo_return: order % has no return to undo', _order_id
            USING ERRCODE = 'P0001';
    END IF;

    IF v_cutoff IS NOT NULL THEN
        FOR r IN
            SELECT product_id, variant_id, delta_stock, delta_open_box, reason
              FROM public.inventory_ledger
             WHERE order_id = _order_id
               AND tenant_id = _tenant_id
               AND reason LIKE 'return:%'
               AND created_at >= v_cutoff - INTERVAL '1 second'
        LOOP
            -- F-001: a ledger row written before this fix may name another
            -- tenant's product; never move it, and record nothing for it.
            IF r.variant_id IS NOT NULL THEN
                PERFORM 1 FROM public.product_variants WHERE id = r.variant_id AND tenant_id = _tenant_id;
                IF NOT FOUND THEN CONTINUE; END IF;
            ELSIF r.product_id IS NOT NULL THEN
                PERFORM 1 FROM public.products WHERE id = r.product_id AND tenant_id = _tenant_id;
                IF NOT FOUND THEN CONTINUE; END IF;
            END IF;

            IF r.delta_stock <> 0 OR r.delta_open_box <> 0 THEN
                IF r.variant_id IS NOT NULL THEN
                    UPDATE public.product_variants
                       SET stock_quantity    = coalesce(stock_quantity, 0) - r.delta_stock,
                           open_box_quantity = coalesce(open_box_quantity, 0) - r.delta_open_box
                     WHERE id = r.variant_id AND tenant_id = _tenant_id;
                ELSIF r.product_id IS NOT NULL THEN
                    UPDATE public.products
                       SET stock_quantity    = coalesce(stock_quantity, 0) - r.delta_stock,
                           open_box_quantity = coalesce(open_box_quantity, 0) - r.delta_open_box
                     WHERE id = r.product_id AND tenant_id = _tenant_id;
                END IF;
            END IF;

            INSERT INTO public.inventory_ledger(tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
            VALUES (_tenant_id, r.product_id, r.variant_id, _order_id, 0, -r.delta_stock, -r.delta_open_box, 'undo_return:' || r.reason);
        END LOOP;
    END IF;

    IF v_back_to = 'rejected' THEN
        UPDATE public.orders
           SET rejection_reason = coalesce(v_prev_reason, rejection_reason),
               reason_id = CASE WHEN v_prev_reason IS NULL OR v_prev_reason = rejection_reason THEN reason_id END,
               updated_at = now()
         WHERE id = _order_id;
    ELSE
        UPDATE public.orders
           SET status = v_back_to,
               rejection_reason = NULL,
               reason_id = NULL,
               updated_at = now()
         WHERE id = _order_id;
    END IF;

    INSERT INTO public.order_status_history(order_id, from_status, to_status, changed_at, notes, changed_by, tenant_id)
    VALUES (_order_id, 'rejected', v_back_to, now(), 'undo_return', NULL, _tenant_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.undo_return(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.undo_return(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_after_sale_order(_tenant_id uuid, _original_order_id uuid, _kind text, _lines jsonb, _out_lines jsonb DEFAULT '[]'::jsonb, _fee_kept integer DEFAULT NULL::integer, _charge_fee boolean DEFAULT true, _reason text DEFAULT NULL::text, _notes text DEFAULT NULL::text, _changed_by_name text DEFAULT NULL::text, _reason_id uuid DEFAULT NULL::uuid, _set_amount integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _orig        public.orders%ROWTYPE;
    _items       jsonb;
    _n           integer;
    _paid_total  integer;
    _value_total numeric := 0;
    _alloc       integer := 0;
    _paid        integer[] := '{}';
    _line_qty    integer[] := '{}';
    _done_qty    integer[];
    _done_amt    integer[];
    _seen        integer[] := '{}';
    _i           integer;
    _l           jsonb;
    _idx         integer;
    _qty         integer;
    _remaining   integer;
    _amount      integer;
    _item        jsonb;
    _back        jsonb := '[]'::jsonb;
    _out         jsonb := '[]'::jsonb;
    _credit      integer := 0;
    _out_total   integer := 0;
    _fee         integer;
    _settings    jsonb;
    _pid         uuid;
    _vid         uuid;
    _price       integer;
    _name        text;
    _image       text;
    _tag         text;
    _vname       text;
    _prefix      text;
    _base        text;
    _seq         integer;
    _order_no    text;
    _child       jsonb;
    _child_id    uuid;
    _child_price integer;
BEGIN
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'create_after_sale_order: tenant_id is required' USING ERRCODE = '22023';
    END IF;
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'Unauthorized: tenant membership required' USING ERRCODE = '42501';
    END IF;
    IF _kind NOT IN ('refund', 'replacement') THEN
        RAISE EXCEPTION 'kind must be refund or replacement' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(_lines) = 0 THEN
        RAISE EXCEPTION 'at least one original line is required' USING ERRCODE = '22023';
    END IF;
    _out_lines := coalesce(_out_lines, '[]'::jsonb);
    IF jsonb_typeof(_out_lines) <> 'array' THEN
        RAISE EXCEPTION 'out lines must be an array' USING ERRCODE = '22023';
    END IF;
    IF _kind = 'replacement' AND jsonb_array_length(_out_lines) = 0 THEN
        RAISE EXCEPTION 'a replacement needs at least one new item' USING ERRCODE = '22023';
    END IF;
    IF _kind = 'refund' AND jsonb_array_length(_out_lines) > 0 THEN
        RAISE EXCEPTION 'a refund has no new items' USING ERRCODE = '22023';
    END IF;
    IF _reason_id IS NOT NULL THEN
        PERFORM 1 FROM public.order_reasons
         WHERE id = _reason_id AND (tenant_id = _tenant_id OR tenant_id IS NULL) AND kind = _kind;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'reason % is not a % reason of this store', _reason_id, _kind USING ERRCODE = '22023';
        END IF;
    END IF;
    IF _fee_kept IS NOT NULL AND _fee_kept < 0 THEN
        RAISE EXCEPTION 'fee kept cannot be negative' USING ERRCODE = '22023';
    END IF;

    -- The row lock serialises concurrent refunds/replacements of one original,
    -- so two of them can never both take the last unit of a line.
    SELECT * INTO _orig FROM public.orders
     WHERE id = _original_order_id AND tenant_id = _tenant_id
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'original order % is not an order of this tenant', _original_order_id USING ERRCODE = '23503';
    END IF;
    IF _orig.status NOT IN ('delivered', 'completed') THEN
        RAISE EXCEPTION 'only a delivered order can be refunded or replaced (status %)', _orig.status USING ERRCODE = '22023';
    END IF;
    IF _orig.is_return OR _orig.is_replacement THEN
        RAISE EXCEPTION 'start from the original sale, not from a refund or replacement order' USING ERRCODE = '22023';
    END IF;

    _items := CASE WHEN jsonb_typeof(_orig.items) = 'array' THEN _orig.items ELSE '[]'::jsonb END;
    _n := jsonb_array_length(_items);
    IF _n = 0 THEN
        RAISE EXCEPTION 'the original order has no items' USING ERRCODE = '22023';
    END IF;

    -- What the customer paid per line (arrays are 1-based; line index i is i+1).
    _paid_total := greatest(0, round(coalesce(_orig.price, 0))::integer);
    FOR _i IN 0 .. _n - 1 LOOP
        _item := _items->_i;
        _line_qty := _line_qty || greatest(0, round(coalesce((_item->>'quantity')::numeric, 0))::integer);
        _value_total := _value_total
            + greatest(0, coalesce((_item->>'price')::numeric, 0)) * _line_qty[_i + 1];
    END LOOP;
    FOR _i IN 0 .. _n - 1 LOOP
        _item := _items->_i;
        IF _i = _n - 1 THEN
            _amount := _paid_total - _alloc;
        ELSIF _value_total = 0 THEN
            _amount := 0;
        ELSE
            _amount := round(_paid_total
                * greatest(0, coalesce((_item->>'price')::numeric, 0)) * _line_qty[_i + 1]
                / _value_total)::integer;
        END IF;
        _alloc := _alloc + _amount;
        _paid := _paid || _amount;
    END LOOP;

    -- Units and money already taken back per line, by live children. A child
    -- that was cancelled, failed, rejected or trashed moved no goods and no money (F9).
    _done_qty := array_fill(0, ARRAY[_n]);
    _done_amt := array_fill(0, ARRAY[_n]);
    FOR _l IN
        SELECT jsonb_build_object('i', a.original_line_index, 'q', sum(a.qty), 'a', sum(a.amount))
          FROM public.after_sale_items a
          JOIN public.orders c ON c.id = a.order_id
         WHERE a.original_order_id = _orig.id AND a.direction = 'back'
           AND c.status NOT IN ('cancelled', 'refund_failed', 'rejected')
           AND c.deleted_at IS NULL
         GROUP BY a.original_line_index
    LOOP
        _idx := (_l->>'i')::integer;
        IF _idx < _n THEN
            _done_qty[_idx + 1] := (_l->>'q')::integer;
            _done_amt[_idx + 1] := (_l->>'a')::integer;
        END IF;
    END LOOP;
    -- Children created before these tables have only their items: count their
    -- units against the matching line, valued at that line's unit share.
    FOR _l IN
        SELECT e
          FROM public.orders c
          CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.items) = 'array' THEN c.items ELSE '[]'::jsonb END) e
         WHERE c.original_order_id = _orig.id AND c.tenant_id = _tenant_id
           AND c.status NOT IN ('cancelled', 'refund_failed', 'rejected')
           AND c.deleted_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM public.after_sale_items a WHERE a.order_id = c.id)
           AND (c.is_return OR c.is_replacement)
    LOOP
        FOR _i IN 0 .. _n - 1 LOOP
            _item := _items->_i;
            IF coalesce(nullif(_l->>'variant_id', ''), nullif(_l->>'product_id', ''), _l->>'name')
               = coalesce(nullif(_item->>'variant_id', ''), nullif(_item->>'product_id', ''), _item->>'name') THEN
                _qty := least(greatest(0, round(coalesce((_l->>'quantity')::numeric, 0))::integer),
                              _line_qty[_i + 1] - _done_qty[_i + 1]);
                IF _qty > 0 THEN
                    _done_amt[_i + 1] := _done_amt[_i + 1]
                        + round(_paid[_i + 1]::numeric * _qty / _line_qty[_i + 1])::integer;
                    _done_qty[_i + 1] := _done_qty[_i + 1] + _qty;
                END IF;
                EXIT;
            END IF;
        END LOOP;
    END LOOP;

    -- Lines coming back.
    FOR _l IN SELECT value FROM jsonb_array_elements(_lines) LOOP
        _idx := (_l->>'original_line')::integer;
        _qty := (_l->>'qty')::integer;
        IF _idx IS NULL OR _idx < 0 OR _idx >= _n THEN
            RAISE EXCEPTION 'original line % does not exist', _l->>'original_line' USING ERRCODE = '22023';
        END IF;
        IF _idx = ANY(_seen) THEN
            RAISE EXCEPTION 'original line % is listed twice', _idx USING ERRCODE = '22023';
        END IF;
        _seen := _seen || _idx;
        _remaining := _line_qty[_idx + 1] - _done_qty[_idx + 1];
        IF _qty IS NULL OR _qty <= 0 OR _qty > _remaining THEN
            RAISE EXCEPTION 'line % : % unit(s) asked, % left to take back', _idx, coalesce(_qty, 0), _remaining
                USING ERRCODE = '22023';
        END IF;
        _amount := CASE WHEN _qty = _remaining
                        THEN _paid[_idx + 1] - _done_amt[_idx + 1]
                        ELSE round(_paid[_idx + 1]::numeric * _qty / _line_qty[_idx + 1])::integer END;
        _item := _items->_idx;
        _credit := _credit + _amount;
        _back := _back || jsonb_build_object(
            'idx', _idx, 'qty', _qty, 'amount', _amount,
            'expects_back', coalesce((_l->>'expects_back')::boolean, true),
            'product_id', nullif(_item->>'product_id', ''), 'variant_id', nullif(_item->>'variant_id', ''),
            'name', coalesce(nullif(_item->>'name', ''), 'Item'),
            'variant_name', nullif(btrim(_item->>'variant_name'), ''),
            'unit_price', greatest(0, round(coalesce((_item->>'price')::numeric, 0))::integer),
            'is_open_box', coalesce((_item->>'is_open_box')::boolean, false),
            'image_url', coalesce(_item->>'image_url', ''), 'tag_color', coalesce(_item->>'tag_color', '#22c55e'));
    END LOOP;

    -- New items going out: priced from this tenant's catalog, never the client.
    FOR _l IN SELECT value FROM jsonb_array_elements(_out_lines) LOOP
        _qty := (_l->>'qty')::integer;
        IF _qty IS NULL OR _qty <= 0 THEN
            RAISE EXCEPTION 'new item quantity must be at least 1' USING ERRCODE = '22023';
        END IF;
        _vid := nullif(_l->>'variant_id', '')::uuid;
        _pid := nullif(_l->>'product_id', '')::uuid;
        IF _vid IS NOT NULL THEN
            SELECT v.product_id, round(coalesce(v.price, p.price, 0))::integer,
                   coalesce(nullif(btrim(p.short_name), ''), p.name), nullif(btrim(v.name), ''),
                   coalesce(nullif(v.image_url, ''), p.image_url, ''), coalesce(p.tag_color, '#22c55e')
              INTO _pid, _price, _name, _vname, _image, _tag
              FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
             WHERE v.id = _vid AND v.tenant_id = _tenant_id AND p.tenant_id = _tenant_id;
        ELSIF _pid IS NOT NULL THEN
            -- A product sold in sizes or colours goes out as one of them: the
            -- packer needs the size, and its stock lives on the variant.
            IF EXISTS (SELECT 1 FROM public.product_variants v
                        WHERE v.product_id = _pid AND v.tenant_id = _tenant_id
                          AND v.is_enabled IS DISTINCT FROM false) THEN
                RAISE EXCEPTION 'pick the size or colour of the new item' USING ERRCODE = '22023';
            END IF;
            SELECT round(coalesce(p.price, 0))::integer, coalesce(nullif(btrim(p.short_name), ''), p.name),
                   coalesce(p.image_url, ''), coalesce(p.tag_color, '#22c55e')
              INTO _price, _name, _image, _tag
              FROM public.products p WHERE p.id = _pid AND p.tenant_id = _tenant_id;
        END IF;
        IF _price IS NULL THEN
            RAISE EXCEPTION 'new item is not a product of this store' USING ERRCODE = '42501';
        END IF;
        _out_total := _out_total + _price * _qty;
        _out := _out || jsonb_build_object('product_id', _pid, 'variant_id', _vid, 'name', _name,
                                           'variant_name', _vname,
                                           'unit_price', _price, 'qty', _qty,
                                           'image_url', _image, 'tag_color', _tag);
        _price := NULL;
        _vname := NULL;
    END LOOP;

    -- Fee kept: the tenant's default unless the merchant set one. A refund never
    -- goes below zero; a replacement keeps it only when the customer pays it.
    SELECT coalesce(settings->'after_sale', '{}'::jsonb) INTO _settings FROM public.tenants WHERE id = _tenant_id;
    _fee := coalesce(_fee_kept, (_settings->>'default_fee_kept')::integer, 0);
    IF _kind = 'refund' THEN
        _fee := least(_fee, _credit);
    ELSIF NOT _charge_fee THEN
        _fee := 0;
    END IF;

    -- The amount staff set by hand (Ali, 14 Dec 2026): on a refund what the
    -- customer gets back, on a replacement what the courier collects (below
    -- zero: hands to the customer). Never more back than the customer paid
    -- for the items coming back, never more than the new items cost.
    _child_price := _out_total - _credit;
    IF _set_amount IS NOT NULL THEN
        IF _kind = 'refund' THEN
            IF _set_amount < 0 OR _set_amount > _credit - _fee THEN
                RAISE EXCEPTION 'refund amount must be between 0 and %', _credit - _fee USING ERRCODE = '22023';
            END IF;
            _child_price := -(_set_amount + _fee);
        ELSE
            IF _set_amount - _fee < -_credit OR _set_amount - _fee > _out_total THEN
                RAISE EXCEPTION 'replacement amount must be between % and %', _fee - _credit, _out_total + _fee
                    USING ERRCODE = '22023';
            END IF;
            _child_price := _set_amount - _fee;
        END IF;
    END IF;

    -- RTN-/RPL-<original number>-<n>. sequence_number is per tenant but
    -- orders_order_id_key is UNIQUE(order_id) across ALL tenants, so the free
    -- n is looked for across all tenants. The lock makes two stores building
    -- the same base at once take turns instead of both picking the same n;
    -- only the number is read from other tenants' rows, nothing is returned.
    _prefix := CASE _kind WHEN 'refund' THEN 'RTN' ELSE 'RPL' END;
    _base := _prefix || '-' || coalesce(_orig.sequence_number::text, _orig.order_id) || '-';
    PERFORM pg_advisory_xact_lock(hashtextextended('create_after_sale_order:' || _base, 0));
    _seq := 1;
    WHILE EXISTS (SELECT 1 FROM public.orders WHERE order_id = _base || _seq) LOOP
        _seq := _seq + 1;
    END LOOP;
    _order_no := _base || _seq;

    _child := public.create_order_atomic(jsonb_build_object(
        'order_id', _order_no,
        'customer_name', _orig.customer_name,
        'phone', _orig.phone,
        'secondary_phone', _orig.secondary_phone,
        'city', _orig.city,
        'address_details', _orig.address_details,
        'governorate_code', _orig.governorate_code,
        'validated_governorate_code', _orig.validated_governorate_code,
        'source', coalesce(_orig.source, 'manual'),
        'items', CASE _kind
            WHEN 'refund' THEN (SELECT coalesce(jsonb_agg(jsonb_build_object(
                    'product_id', b->'product_id', 'variant_id', b->'variant_id', 'name', b->'name',
                    'variant_name', b->'variant_name',
                    'price', b->'unit_price', 'quantity', b->'qty', 'is_open_box', b->'is_open_box',
                    'image_url', b->'image_url', 'tag_color', b->'tag_color')), '[]'::jsonb)
                  FROM jsonb_array_elements(_back) b)
            ELSE (SELECT coalesce(jsonb_agg(jsonb_build_object(
                    'product_id', o->'product_id', 'variant_id', o->'variant_id', 'name', o->'name',
                    'variant_name', o->'variant_name',
                    'price', o->'unit_price', 'quantity', o->'qty',
                    'image_url', o->'image_url', 'tag_color', o->'tag_color')), '[]'::jsonb)
                  FROM jsonb_array_elements(_out) o)
            END,
        'price', _child_price,
        'delivery_fee', _fee,
        'status', CASE _kind WHEN 'refund' THEN 'return_pending' ELSE 'confirmed' END,
        'priority', 'high',
        'payment_status', 'cod',
        'is_return', _kind = 'refund',
        'is_replacement', _kind = 'replacement',
        'original_order_id', _orig.id,
        'notes', _notes,
        'rejection_reason', _reason,
        'last_status_changed_by_name', _changed_by_name
    ), _tenant_id);
    _child_id := (_child->>'id')::uuid;
    IF _reason_id IS NOT NULL THEN
        -- create_order_atomic does not take reason_id; Settings counts reason usage from it.
        UPDATE public.orders SET reason_id = _reason_id WHERE id = _child_id;
        _child := _child || jsonb_build_object('reason_id', _reason_id);
    END IF;

    INSERT INTO public.after_sale_items
        (tenant_id, order_id, original_order_id, direction, original_line_index, product_id, variant_id,
         name, variant_name, unit_price, qty, amount, expects_back)
    SELECT _tenant_id, _child_id, _orig.id, 'back', (b->>'idx')::integer,
           (b->>'product_id')::uuid, (b->>'variant_id')::uuid, b->>'name', b->>'variant_name',
           (b->>'unit_price')::integer, (b->>'qty')::integer, (b->>'amount')::integer,
           (b->>'expects_back')::boolean
      FROM jsonb_array_elements(_back) b;

    INSERT INTO public.after_sale_items
        (tenant_id, order_id, original_order_id, direction, original_line_index, product_id, variant_id,
         name, variant_name, unit_price, qty, amount, expects_back)
    SELECT _tenant_id, _child_id, _orig.id, 'out', NULL,
           (o->>'product_id')::uuid, (o->>'variant_id')::uuid, o->>'name', o->>'variant_name',
           (o->>'unit_price')::integer, (o->>'qty')::integer,
           (o->>'unit_price')::integer * (o->>'qty')::integer, false
      FROM jsonb_array_elements(_out) o;

    IF _fee > 0 THEN
        INSERT INTO public.after_sale_adjustments (tenant_id, order_id, kind, amount)
        VALUES (_tenant_id, _child_id, 'delivery_fee_kept', _fee);
    END IF;

    -- A hand-set amount shows in the order's history like an edit of its price.
    IF _child_price <> _out_total - _credit THEN
        INSERT INTO public.order_events (tenant_id, order_id, kind, actor_id, actor_name, data)
        VALUES (_tenant_id, _child_id, 'edit', NULL, coalesce(_changed_by_name, 'System'),
                jsonb_build_object('fields', jsonb_build_array(jsonb_build_object(
                    'f', 'price', 'old', _out_total - _credit, 'new', _child_price))));
        _child := _child || jsonb_build_object('price', _child_price);
    END IF;

    RETURN _child || jsonb_build_object(
        'after_sale', jsonb_build_object(
            'kind', _kind, 'credit', _credit, 'out_total', _out_total, 'fee_kept', _fee,
            'courier_amount', _child_price + _fee));
END;
$function$;
REVOKE ALL ON FUNCTION public.create_after_sale_order(uuid, uuid, text, jsonb, jsonb, integer, boolean, text, text, text, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_after_sale_order(uuid, uuid, text, jsonb, jsonb, integer, boolean, text, text, text, uuid, integer) TO service_role;

-- C6. Trashed and practice orders hold nothing (the trigger already knows).
CREATE OR REPLACE FUNCTION public.recompute_inventory(p_tenant_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF coalesce(auth.role(), '') IN ('authenticated', 'anon')
       AND (p_tenant_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'products.manage')) THEN
        RAISE EXCEPTION 'not allowed to manage this tenant''s inventory' USING ERRCODE = '42501';
    END IF;

    IF p_tenant_id IS NULL THEN
        UPDATE public.products         SET reserved_quantity = 0;
        UPDATE public.product_variants SET reserved_quantity = 0;
    ELSE
        UPDATE public.products         SET reserved_quantity = 0 WHERE tenant_id = p_tenant_id;
        UPDATE public.product_variants SET reserved_quantity = 0 WHERE tenant_id = p_tenant_id;
    END IF;

    UPDATE public.products p SET reserved_quantity = sub.qty
      FROM (
        SELECT pid, SUM(qty) AS qty FROM (
            SELECT (e->>'product_id')::uuid AS pid,
                   round((e->>'quantity')::numeric)::integer AS qty
              FROM public.orders o CROSS JOIN LATERAL jsonb_array_elements(o.items) e
             WHERE o.status = 'confirmed'
               AND NOT COALESCE(o.is_return, false)
               AND o.deleted_at IS NULL
               AND NOT COALESCE(o.guide_practice, false)
               AND (p_tenant_id IS NULL OR o.tenant_id = p_tenant_id)
               AND nullif(e->>'variant_id','') IS NULL
               AND COALESCE((e->>'is_open_box')::boolean, false) = false
               AND nullif(e->>'product_id','') IS NOT NULL
               AND (e->>'product_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
            UNION ALL
            SELECT h.product_id, h.quantity
              FROM public.till_holds h
             WHERE h.ended_at IS NULL AND h.variant_id IS NULL
               AND (p_tenant_id IS NULL OR h.tenant_id = p_tenant_id)
        ) x GROUP BY pid
      ) sub
     WHERE p.id = sub.pid AND (p_tenant_id IS NULL OR p.tenant_id = p_tenant_id);

    UPDATE public.product_variants pv SET reserved_quantity = sub.qty
      FROM (
        SELECT vid, SUM(qty) AS qty FROM (
            SELECT (e->>'variant_id')::uuid AS vid,
                   round((e->>'quantity')::numeric)::integer AS qty
              FROM public.orders o CROSS JOIN LATERAL jsonb_array_elements(o.items) e
             WHERE o.status = 'confirmed'
               AND NOT COALESCE(o.is_return, false)
               AND o.deleted_at IS NULL
               AND NOT COALESCE(o.guide_practice, false)
               AND (p_tenant_id IS NULL OR o.tenant_id = p_tenant_id)
               AND COALESCE((e->>'is_open_box')::boolean, false) = false
               AND nullif(e->>'variant_id','') IS NOT NULL
               AND (e->>'variant_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
            UNION ALL
            SELECT h.variant_id, h.quantity
              FROM public.till_holds h
             WHERE h.ended_at IS NULL AND h.variant_id IS NOT NULL
               AND (p_tenant_id IS NULL OR h.tenant_id = p_tenant_id)
        ) x GROUP BY vid
      ) sub
     WHERE pv.id = sub.vid AND (p_tenant_id IS NULL OR pv.tenant_id = p_tenant_id);

    INSERT INTO public.inventory_ledger(tenant_id, product_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
    VALUES (p_tenant_id, NULL, NULL, 0, 0, 0, 'recompute:reserved');
END;
$function$;
REVOKE ALL ON FUNCTION public.recompute_inventory(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recompute_inventory(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_counted_open_box(
    p_product_id uuid,
    p_counted integer,
    p_variant_id uuid DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_tenant uuid;
    v_before integer;
    v_held   integer;
    v_after  integer;
BEGIN
    IF p_counted IS NULL OR p_counted < 0 THEN
        RAISE EXCEPTION 'counted stock must be zero or more' USING ERRCODE = '22023';
    END IF;

    SELECT tenant_id INTO v_tenant FROM public.products WHERE id = p_product_id;
    IF v_tenant IS NULL OR NOT public.has_tenant_permission(v_tenant, 'products.edit') THEN
        RAISE EXCEPTION 'not allowed to change this product''s stock' USING ERRCODE = '42501';
    END IF;

    -- Lock the row first so no confirmation moves the pile between the
    -- held-units read and the write.
    IF p_variant_id IS NULL THEN
        SELECT COALESCE(open_box_quantity, 0) INTO v_before
          FROM public.products WHERE id = p_product_id FOR UPDATE;
    ELSE
        SELECT COALESCE(open_box_quantity, 0) INTO v_before
          FROM public.product_variants
         WHERE id = p_variant_id AND product_id = p_product_id AND tenant_id = v_tenant
           FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'variant not found on this product' USING ERRCODE = 'P0002';
        END IF;
    END IF;

    SELECT COALESCE(sum(GREATEST(COALESCE(round((e->>'quantity')::numeric)::integer, 0), 0)), 0)
      INTO v_held
      FROM public.orders o
     CROSS JOIN LATERAL jsonb_array_elements(o.items) e
     WHERE o.tenant_id = v_tenant
       AND o.status = 'confirmed'
       AND NOT COALESCE(o.is_return, false)
       AND o.deleted_at IS NULL
       AND NOT COALESCE(o.guide_practice, false)
       AND jsonb_typeof(o.items) = 'array'
       AND jsonb_typeof(e) = 'object'
       AND COALESCE((e->>'is_open_box')::boolean, false)
       AND CASE
               WHEN p_variant_id IS NOT NULL THEN e->>'variant_id' = p_variant_id::text
               ELSE NULLIF(e->>'variant_id', '') IS NULL AND e->>'product_id' = p_product_id::text
           END;

    v_after := p_counted - v_held;
    IF v_after = v_before THEN RETURN v_after; END IF;

    IF p_variant_id IS NULL THEN
        UPDATE public.products SET open_box_quantity = v_after WHERE id = p_product_id;
    ELSE
        UPDATE public.product_variants SET open_box_quantity = v_after WHERE id = p_variant_id;
    END IF;

    INSERT INTO public.inventory_history (product_id, tenant_id, change_type, quantity_change, quantity_before, quantity_after, notes, changed_by)
    VALUES (p_product_id, v_tenant, 'open_box_count', v_after - v_before, v_before, v_after, p_notes, auth.uid()::text);

    INSERT INTO public.inventory_ledger (tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
    VALUES (v_tenant, p_product_id, p_variant_id, NULL, 0, 0, v_after - v_before, 'manual:open_box_count');

    RETURN v_after;
END;
$function$;
REVOKE ALL ON FUNCTION public.set_counted_open_box(uuid, integer, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_counted_open_box(uuid, integer, uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_stock_today(p_tenant_id uuid)
RETURNS TABLE (
    product_id          uuid,
    variant_id          uuid,
    name                text,
    short_name          text,
    variant_name        text,
    sku                 text,
    image_url           text,
    is_filler           boolean,
    low_stock_threshold integer,
    on_hand             integer,
    reserved            integer,
    ob_left             integer,
    ob_reserved         integer,
    today_new           integer,
    today_ob            integer,
    waiting_new         integer,
    waiting_ob          integer
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_today_start timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'not a member of this tenant' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    WITH lines AS (
        SELECT o.status,
               o.created_at >= v_today_start AS is_today,
               COALESCE(o.deleted_at IS NULL AND NOT COALESCE(o.is_archived, false)
                        AND NOT COALESCE(o.is_test, false), false) AS is_live,
               CASE WHEN (e->>'variant_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                    THEN (e->>'variant_id')::uuid END AS vid,
               CASE WHEN (e->>'product_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                    THEN (e->>'product_id')::uuid END AS pid,
               COALESCE((e->>'is_open_box')::boolean, false) AS is_ob,
               GREATEST(COALESCE(round((e->>'quantity')::numeric)::integer, 0), 0) AS qty
          FROM public.orders o
         CROSS JOIN LATERAL jsonb_array_elements(o.items) e
         WHERE o.tenant_id = p_tenant_id
           AND NOT COALESCE(o.is_return, false)
           AND o.deleted_at IS NULL
           AND NOT COALESCE(o.guide_practice, false)
           AND jsonb_typeof(o.items) = 'array'
           AND jsonb_typeof(e) = 'object'
           AND (   o.status IN ('confirmed', 'new', 'contacted')
                OR o.created_at >= v_today_start)
    ), per_unit AS (
        -- A line counts against its variant when it names one, else its
        -- product: the same target inv_apply moves.
        SELECT l.pid,
               l.vid,
               sum(l.qty) FILTER (WHERE l.is_ob AND l.status = 'confirmed') AS ob_reserved,
               sum(l.qty) FILTER (WHERE NOT l.is_ob AND l.is_today AND l.is_live
                                    AND l.status NOT IN ('cancelled', 'rejected', 'pending_checkout')) AS today_new,
               sum(l.qty) FILTER (WHERE l.is_ob AND l.is_today AND l.is_live
                                    AND l.status NOT IN ('cancelled', 'rejected', 'pending_checkout')) AS today_ob,
               sum(l.qty) FILTER (WHERE NOT l.is_ob AND l.is_live AND l.status IN ('new', 'contacted')) AS waiting_new,
               sum(l.qty) FILTER (WHERE l.is_ob AND l.is_live AND l.status IN ('new', 'contacted')) AS waiting_ob
          FROM lines l
         WHERE l.qty > 0 AND (l.pid IS NOT NULL OR l.vid IS NOT NULL)
         GROUP BY l.pid, l.vid
    ), units AS (
        SELECT p.id AS product_id,
               NULL::uuid AS variant_id,
               p.name,
               NULLIF(btrim(p.short_name), '') AS short_name,
               NULL::text AS variant_name,
               p.sku,
               p.image_url,
               p.is_filler,
               p.low_stock_threshold,
               p.stock_quantity,
               p.reserved_quantity,
               p.open_box_quantity,
               p.display_order
          FROM public.products p
         WHERE p.tenant_id = p_tenant_id
           AND NOT COALESCE(p.is_archived, false)
           AND NOT p.is_supply
        UNION ALL
        SELECT p.id,
               v.id,
               p.name,
               NULLIF(btrim(p.short_name), ''),
               v.name,
               COALESCE(v.sku, p.sku),
               COALESCE(v.image_url, p.image_url),
               p.is_filler,
               COALESCE(v.low_stock_threshold, p.low_stock_threshold),
               v.stock_quantity,
               v.reserved_quantity,
               v.open_box_quantity,
               p.display_order
          FROM public.product_variants v
          JOIN public.products p ON p.id = v.product_id AND p.tenant_id = p_tenant_id
         WHERE v.tenant_id = p_tenant_id
           AND COALESCE(v.is_enabled, true)
           AND NOT COALESCE(p.is_archived, false)
           AND NOT p.is_supply
    )
    SELECT u.product_id,
           u.variant_id,
           u.name,
           u.short_name,
           u.variant_name,
           u.sku,
           u.image_url,
           u.is_filler,
           COALESCE(u.low_stock_threshold, 5),
           COALESCE(u.stock_quantity, 0),
           COALESCE(u.reserved_quantity, 0),
           COALESCE(u.open_box_quantity, 0),
           COALESCE(pu.ob_reserved, 0)::integer,
           COALESCE(pu.today_new, 0)::integer,
           COALESCE(pu.today_ob, 0)::integer,
           COALESCE(pu.waiting_new, 0)::integer,
           COALESCE(pu.waiting_ob, 0)::integer
      FROM units u
      LEFT JOIN per_unit pu
        ON (u.variant_id IS NOT NULL AND pu.vid = u.variant_id)
        OR (u.variant_id IS NULL AND pu.vid IS NULL AND pu.pid = u.product_id)
     ORDER BY u.display_order, u.name, u.variant_name NULLS FIRST;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_stock_today(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_stock_today(uuid) TO authenticated, service_role;
