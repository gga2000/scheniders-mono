-- Order path, round 7: moves made at the same moment no longer get stuck on
-- each other. 6 to 12 people on the same few orders (9,800 random moves) kept
-- every count right, but 1 to 2 moves in 100 were refused as a deadlock, new
-- orders included. Two causes, both an order of locking:
--   1. Splitting an order and making a refund or swap held pieces or orders
--      and then waited for the shop's order-number lock, while a new order
--      held that lock and waited for the pieces. They take it first now.
--   2. An edit locked the old lines' pieces, then the new ones'. It now locks
--      all of them first, in one order.
-- Nothing else in the three functions changed.

SET lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.inv_order_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_old_counts boolean;
    v_new_counts boolean;
    v_unit text;
BEGIN
    IF coalesce(new.guide_practice, old.guide_practice) THEN
        RETURN coalesce(new, old);
    END IF;
    IF tg_op = 'INSERT' THEN
        IF NOT COALESCE(new.is_return, false) AND new.deleted_at IS NULL THEN
            PERFORM public.inv_apply(new.id, new.items, new.status, 1, new.tenant_id);
        END IF;
        RETURN new;
    ELSIF tg_op = 'DELETE' THEN
        IF NOT COALESCE(old.is_return, false) AND old.deleted_at IS NULL THEN
            PERFORM public.inv_apply(NULL, old.items, old.status, -1, old.tenant_id);
        END IF;
        RETURN old;
    ELSIF tg_op = 'UPDATE' THEN
        IF old.status IS DISTINCT FROM new.status OR old.items IS DISTINCT FROM new.items
           OR old.is_return IS DISTINCT FROM new.is_return
           OR (old.deleted_at IS NULL) IS DISTINCT FROM (new.deleted_at IS NULL) THEN
            v_old_counts := NOT COALESCE(old.is_return, false) AND old.deleted_at IS NULL;
            v_new_counts := NOT COALESCE(new.is_return, false) AND new.deleted_at IS NULL;
            -- An edit gives the old lines back, then takes the new ones. Lock
            -- all its pieces first, in inv_apply's order, or two edits of
            -- different orders can each hold the piece the other waits for.
            IF v_old_counts AND v_new_counts AND old.items IS DISTINCT FROM new.items THEN
                FOR v_unit IN
                    SELECT DISTINCT u.id FROM (
                        SELECT coalesce(nullif(e->>'variant_id', ''), e->>'product_id') AS id
                          FROM unnest(ARRAY[old.items, new.items]) AS l(items)
                         CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(l.items) = 'array' THEN l.items ELSE '[]'::jsonb END) e
                    ) u
                     WHERE u.id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
                     ORDER BY u.id
                LOOP
                    PERFORM 1 FROM public.product_variants WHERE id = v_unit::uuid AND tenant_id = new.tenant_id FOR NO KEY UPDATE;
                    IF NOT FOUND THEN
                        PERFORM 1 FROM public.products WHERE id = v_unit::uuid AND tenant_id = new.tenant_id FOR NO KEY UPDATE;
                    END IF;
                END LOOP;
            END IF;
            IF v_old_counts THEN
                PERFORM public.inv_apply(old.id, old.items, old.status, -1, old.tenant_id);
            END IF;
            IF v_new_counts THEN
                PERFORM public.inv_apply(new.id, new.items, new.status,  1, new.tenant_id);
            END IF;
        END IF;
        RETURN new;
    END IF;
    RETURN NULL;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.split_order_atomic(_original_order_id uuid, _kept_items jsonb, _returned_items jsonb, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _original_order record;
    _kept_total numeric := 0;
    _returned_total numeric := 0;
    _total_original numeric;
    _kept_ratio numeric;
    _new_discount numeric;
    _return_discount numeric;
    _new_price numeric;
    _return_price numeric;
    _return_order_data jsonb;
    _item jsonb;
    _created_return_order jsonb;
    _split_log_id uuid;
    _mismatch boolean;
    _off numeric;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    -- create_order_atomic's lock of the shop, before any order or piece: it
    -- takes the same one first, so the two never wait for each other.
    PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || o.tenant_id::text, 0))
       FROM public.orders o WHERE o.id = _original_order_id AND (_tenant_id IS NULL OR o.tenant_id = _tenant_id);

    SELECT * INTO _original_order
    FROM public.orders
    WHERE id = _original_order_id
      AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Original order not found';
    END IF;

    -- F10: the states the order details offer a split in. Delivered stays in:
    -- a courier often marks a partial delivery delivered before the merchant
    -- records which pieces came back.
    IF _original_order.deleted_at IS NOT NULL
       OR _original_order.status NOT IN ('confirmed', 'in_transit', 'delivered') THEN
        RAISE EXCEPTION 'Only a confirmed, in-transit or delivered order can be split (this one is %)', _original_order.status
            USING ERRCODE = '22023';
    END IF;
    -- One split per order until it is undone: a second one would split the
    -- kept part again and make a second return order.
    IF EXISTS (
        SELECT 1 FROM public.order_split_log l
         WHERE l.original_order_id = _original_order_id AND l.undone_at IS NULL
    ) THEN
        RAISE EXCEPTION 'This order was already split; undo that split first' USING ERRCODE = '22023';
    END IF;

    IF jsonb_typeof(_kept_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_kept_items) = 0
       OR jsonb_typeof(_returned_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_returned_items) = 0 THEN
        RAISE EXCEPTION 'A split needs at least one kept and one returned item' USING ERRCODE = '22023';
    END IF;

    -- F10: the kept and returned lines must add up to exactly the order's own
    -- lines, piece for piece and at the order's own prices. A request cannot
    -- change a price or invent a piece.
    WITH original AS (
        SELECT coalesce(i->>'product_id', '') pid, coalesce(i->>'variant_id', '') vid,
               coalesce(i->>'name', '') nm, coalesce(i->>'sku', '') sku,
               (i->>'price')::numeric price, sum((i->>'quantity')::numeric) qty
        FROM jsonb_array_elements(coalesce(_original_order.items, '[]'::jsonb)) i
        GROUP BY 1, 2, 3, 4, 5
    ), requested AS (
        SELECT coalesce(i->>'product_id', '') pid, coalesce(i->>'variant_id', '') vid,
               coalesce(i->>'name', '') nm, coalesce(i->>'sku', '') sku,
               (i->>'price')::numeric price, sum((i->>'quantity')::numeric) qty,
               bool_or((i->>'quantity')::numeric <= 0 OR (i->>'quantity')::numeric <> trunc((i->>'quantity')::numeric)) bad_qty
        FROM jsonb_array_elements(_kept_items || _returned_items) i
        GROUP BY 1, 2, 3, 4, 5
    )
    SELECT EXISTS (
        SELECT 1 FROM original o
        FULL JOIN requested r USING (pid, vid, nm, sku, price)
        WHERE o.qty IS DISTINCT FROM r.qty OR coalesce(r.bad_qty, false)
    ) INTO _mismatch;
    IF _mismatch THEN
        RAISE EXCEPTION 'Kept and returned items do not match the order''s items' USING ERRCODE = '22023';
    END IF;

    FOR _item IN SELECT * FROM jsonb_array_elements(_kept_items)
    LOOP
        _kept_total := _kept_total + ((_item->>'price')::numeric * (_item->>'quantity')::numeric);
    END LOOP;
    FOR _item IN SELECT * FROM jsonb_array_elements(_returned_items)
    LOOP
        _returned_total := _returned_total + ((_item->>'price')::numeric * (_item->>'quantity')::numeric);
    END LOOP;

    _total_original := _kept_total + _returned_total;
    IF _total_original > 0 THEN
        _kept_ratio := _kept_total / _total_original;
    ELSE
        _kept_ratio := 1;
    END IF;

    -- What is off the lines is what the order's price says, not only what
    -- discount_amount recorded: a courier's accepted price is kept in the split.
    -- A price above the lines is below zero here: the rise is shared the same way.
    _off := (_total_original - COALESCE(_original_order.price, _total_original - COALESCE(_original_order.discount_amount, 0)));
    _new_discount := ROUND(_off * _kept_ratio);
    _return_discount := _off - _new_discount;
    -- COR-9: delivery is NOT part of `price` (it stays in delivery_fee).
    _new_price := _kept_total - _new_discount;
    _return_price := _returned_total - _return_discount;

    UPDATE public.orders
    SET items = _kept_items,
        price = _new_price,
        discount_amount = greatest(0, _new_discount),
        status = 'delivered',
        -- An order already delivered keeps its delivery day (money reports
        -- count revenue on it); one Prime already finished was delivered that
        -- day, however late the split is written; else it is delivered now.
        delivered_at = coalesce(_original_order.delivered_at, (
            SELECT max(ps.status_changed_at) FROM public.prime_shipments ps
             WHERE ps.order_id = _original_order_id AND ps.cancelled_at IS NULL
               AND ps.shipment_status IN ('DELIVERED', 'PART_DELIVERED', 'DELIVERED_CHANGE_PRICE')
               AND ps.status_changed_at <= now()
        ), now())
    WHERE id = _original_order_id;

    _return_order_data := (to_jsonb(_original_order)
        || jsonb_build_object(
            'items', _returned_items,
            'price', _return_price,
            'discount_amount', greatest(0, _return_discount),
            'status', 'rejected',
            'is_return', true,
            'original_order_id', _original_order.id,
            'rejection_reason', 'Partial Return'
        ))
        - 'id' - 'created_at' - 'updated_at' - 'order_id'
        - 'last_batch_id' - 'delivery_order_id' - 'sequence_number'
        - 'delivered_at' - 'cancelled_at' - 'printed_at' - 'print_count'
        - 'tenant_id' - 'idempotency_key';

    -- PKG-02: the return order belongs to the original's tenant (equal to
    -- _tenant_id when one was given; the only tenant there is when not).
    _created_return_order := create_order_atomic(_return_order_data, _original_order.tenant_id);

    -- WF-2: record exactly what this rewrote on the original, plus which return
    -- order it created, so the split can be reversed while that return is
    -- still untouched.
    INSERT INTO public.order_split_log
        (tenant_id, original_order_id, return_order_id, original_before)
    VALUES (
        _original_order.tenant_id,
        _original_order_id,
        (_created_return_order->>'id')::uuid,
        jsonb_build_object(
            'items', _original_order.items,
            'price', _original_order.price,
            'discount_amount', _original_order.discount_amount,
            'status', _original_order.status,
            'delivered_at', _original_order.delivered_at
        )
    )
    RETURNING id INTO _split_log_id;

    RETURN _created_return_order || jsonb_build_object('split_log_id', _split_log_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_after_sale_order(_tenant_id uuid, _original_order_id uuid, _kind text, _lines jsonb, _out_lines jsonb DEFAULT '[]'::jsonb, _fee_kept integer DEFAULT NULL::integer, _charge_fee boolean DEFAULT true, _reason text DEFAULT NULL::text, _notes text DEFAULT NULL::text, _changed_by_name text DEFAULT NULL::text, _reason_id uuid DEFAULT NULL::uuid, _set_amount integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _last_priced integer;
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
    _unit        text;
    _unit_step   numeric;
    _prefix      text;
    _base        text;
    _seq         integer;
    _order_no    text;
    _child       jsonb;
    _child_id    uuid;
    _child_price integer;
    _root_id     uuid;
    _root_no     text;
    _brought     integer;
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

    -- create_order_atomic's lock of the shop, before any order or piece: it
    -- takes the same one first, so the two never wait for each other.
    PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || _tenant_id::text, 0));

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
    IF _orig.is_return THEN
        RAISE EXCEPTION 'start from the original sale, not from a refund order' USING ERRCODE = '22023';
    END IF;

    -- What the customer has paid for the pieces of this order. For a sale its
    -- price; for a replacement what they had paid for the pieces it took back
    -- plus the difference (below zero: handed back to them). A replacement of
    -- a replacement carries the first amounts along in its own lines.
    _paid_total := round(coalesce(_orig.price, 0))::integer;
    _root_id := _orig.id;
    _root_no := coalesce(_orig.sequence_number::text, _orig.order_id);
    IF _orig.is_replacement THEN
        SELECT sum(a.amount) INTO _brought
          FROM public.after_sale_items a
         WHERE a.order_id = _orig.id AND a.tenant_id = _tenant_id AND a.direction = 'back';
        IF _brought IS NULL THEN
            RAISE EXCEPTION 'this replacement has no record of what was paid for it' USING ERRCODE = '22023';
        END IF;
        -- A split moves part of the price to another order: the sum above
        -- would then count money that is no longer in this one.
        IF EXISTS (SELECT 1 FROM public.order_split_log l
                    WHERE l.original_order_id = _orig.id AND l.undone_at IS NULL) THEN
            RAISE EXCEPTION 'undo the split of this replacement first' USING ERRCODE = '22023';
        END IF;
        _paid_total := _paid_total + _brought;
        -- The first sale owns the whole chain: its number is the one the
        -- courier knows, and its refund state and pay follow every refund.
        SELECT o.id, coalesce(o.sequence_number::text, o.order_id) INTO _root_id, _root_no
          FROM public.orders o
         WHERE o.id = _orig.original_order_id AND o.tenant_id = _tenant_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'the first sale of this replacement was not found' USING ERRCODE = '23503';
        END IF;
    END IF;
    _paid_total := greatest(0, _paid_total);

    _items := CASE WHEN jsonb_typeof(_orig.items) = 'array' THEN _orig.items ELSE '[]'::jsonb END;
    _n := jsonb_array_length(_items);
    IF _n = 0 THEN
        RAISE EXCEPTION 'the original order has no items' USING ERRCODE = '22023';
    END IF;

    -- What the customer paid per line (arrays are 1-based; line index i is i+1).
    FOR _i IN 0 .. _n - 1 LOOP
        _item := _items->_i;
        _line_qty := _line_qty || greatest(0, round(coalesce((_item->>'quantity')::numeric, 0))::integer);
        _value_total := _value_total
            + greatest(0, coalesce((_item->>'price')::numeric, 0)) * _line_qty[_i + 1];
        IF greatest(0, coalesce((_item->>'price')::numeric, 0)) * _line_qty[_i + 1] > 0 THEN
            _last_priced := _i;
        END IF;
    END LOOP;
    -- The last priced line takes the rounding: a free gift after it would go below zero.
    _last_priced := coalesce(_last_priced, _n - 1);
    FOR _i IN 0 .. _n - 1 LOOP
        _item := _items->_i;
        IF _i = _last_priced THEN
            _amount := _paid_total - _alloc;
        ELSIF _value_total = 0 OR _i > _last_priced THEN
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
    -- that was cancelled, failed, rejected or put in the trash moved no goods
    -- and no money (the refund sheet, lib/after-sale/state.ts, reads the same).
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
            'image_url', coalesce(_item->>'image_url', ''), 'tag_color', coalesce(_item->>'tag_color', '#22c55e'),
            'unit', _item->'unit', 'unit_step', _item->'unit_step');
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
                   coalesce(nullif(v.image_url, ''), p.image_url, ''), coalesce(p.tag_color, '#22c55e'),
                   p.sell_unit, p.unit_step
              INTO _pid, _price, _name, _vname, _image, _tag, _unit, _unit_step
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
                   coalesce(p.image_url, ''), coalesce(p.tag_color, '#22c55e'), p.sell_unit, p.unit_step
              INTO _price, _name, _image, _tag, _unit, _unit_step
              FROM public.products p WHERE p.id = _pid AND p.tenant_id = _tenant_id;
        END IF;
        IF _price IS NULL THEN
            RAISE EXCEPTION 'new item is not a product of this store' USING ERRCODE = '42501';
        END IF;
        _out_total := _out_total + _price * _qty;
        _out := _out || jsonb_build_object('product_id', _pid, 'variant_id', _vid, 'name', _name,
                                           'variant_name', _vname,
                                           'unit_price', _price, 'qty', _qty,
                                           'image_url', _image, 'tag_color', _tag,
                                           'unit', _unit, 'unit_step', _unit_step);
        _price := NULL;
        _vname := NULL;
        _unit := NULL;
        _unit_step := NULL;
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
    _base := _prefix || '-' || _root_no || '-';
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
                    'image_url', b->'image_url', 'tag_color', b->'tag_color')
                    -- Sold by an amount: the quantity is steps of unit_step.
                    || jsonb_strip_nulls(jsonb_build_object('unit', b->'unit', 'unit_step', b->'unit_step'))), '[]'::jsonb)
                  FROM jsonb_array_elements(_back) b)
            ELSE (SELECT coalesce(jsonb_agg(jsonb_build_object(
                    'product_id', o->'product_id', 'variant_id', o->'variant_id', 'name', o->'name',
                    'variant_name', o->'variant_name',
                    'price', o->'unit_price', 'quantity', o->'qty',
                    'image_url', o->'image_url', 'tag_color', o->'tag_color')
                    -- Sold by an amount: the quantity is steps of unit_step.
                    || jsonb_strip_nulls(jsonb_build_object('unit', o->'unit', 'unit_step', o->'unit_step'))), '[]'::jsonb)
                  FROM jsonb_array_elements(_out) o)
            END,
        'price', _child_price,
        'delivery_fee', _fee,
        'status', CASE _kind WHEN 'refund' THEN 'return_pending' ELSE 'confirmed' END,
        'priority', 'high',
        'payment_status', 'cod',
        'is_return', _kind = 'refund',
        'is_replacement', _kind = 'replacement',
        'original_order_id', _root_id,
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

RESET lock_timeout;
