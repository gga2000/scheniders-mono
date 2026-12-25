-- Order path, round 6.
--   1. A size or product that an open or shipped order names cannot be deleted
--      by staff: such a line moves no stock, and nobody is told.
--   2. A refund whose last line is a free gift no longer fails when the
--      discount's shares round up: the last priced line takes the rounding.
--   3. The unfinished-checkout and no-answer jobs count as failed when every
--      row failed, instead of reporting a good run that did nothing.
--   4. Two rare ways to count a piece twice are closed: an order whose pieces
--      moved to another order (a merge, or a split that was undone) cannot come
--      back to life, and a sale cannot come back whole while a refund or swap
--      of it still waits for its piece. A sale that is back on its way keeps
--      its refunded lines as a delivered one does.

SET lock_timeout = '5s';

-- 1 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_variant_delete_reserved()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF current_user IN ('authenticated', 'anon') THEN
        IF coalesce(OLD.reserved_quantity, 0) > 0 THEN
            RAISE EXCEPTION 'variant % is reserved by open orders', OLD.id USING ERRCODE = '23503';
        END IF;
        IF EXISTS (SELECT 1 FROM public.orders o
                    WHERE o.tenant_id = coalesce(OLD.tenant_id, (SELECT p.tenant_id FROM public.products p WHERE p.id = OLD.product_id))
                      AND o.deleted_at IS NULL
                      AND o.status IN ('new', 'contacted', 'no_response', 'suspended', 'confirmed', 'in_transit', 'return_pending')
                      AND o.items @> jsonb_build_array(jsonb_build_object('variant_id', OLD.id))) THEN
            RAISE EXCEPTION 'variant % is named by open orders', OLD.id USING ERRCODE = '23503';
        END IF;
    END IF;
    RETURN OLD;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_product_delete_reserved()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF current_user IN ('authenticated', 'anon') THEN
        IF coalesce(OLD.reserved_quantity, 0) > 0
           OR EXISTS (SELECT 1 FROM public.product_variants v
                       WHERE v.product_id = OLD.id AND coalesce(v.reserved_quantity, 0) > 0) THEN
            RAISE EXCEPTION 'product % is reserved by open orders', OLD.id USING ERRCODE = '23503';
        END IF;
        IF EXISTS (SELECT 1 FROM public.orders o
                    WHERE o.tenant_id = OLD.tenant_id
                      AND o.deleted_at IS NULL
                      AND o.status IN ('new', 'contacted', 'no_response', 'suspended', 'confirmed', 'in_transit', 'return_pending')
                      AND o.items @> jsonb_build_array(jsonb_build_object('product_id', OLD.id))) THEN
            RAISE EXCEPTION 'product % is named by open orders', OLD.id USING ERRCODE = '23503';
        END IF;
    END IF;
    RETURN OLD;
END;
$function$;

-- 2 ---------------------------------------------------------------------------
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

-- 3 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.promote_abandoned_carts(_idle_minutes integer DEFAULT 5)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _cart record;
    _existing uuid;
    _items jsonb;
    _order jsonb;
    _linked integer := 0;
    _refreshed integer := 0;
    _failed integer := 0;
    _last_error text;
BEGIN
    IF _idle_minutes IS NULL OR _idle_minutes < 1 THEN
        RAISE EXCEPTION 'promote_abandoned_carts: _idle_minutes must be at least 1'
            USING ERRCODE = '22023';
    END IF;

    FOR _cart IN
        SELECT c.*
          FROM public.abandoned_carts c
         WHERE c.recovered_at IS NULL
           AND c.order_id IS NULL
           AND c.updated_at <= now() - make_interval(mins => _idle_minutes)
           -- An old cart is not a new lead: its card was swept or trashed, and
           -- the purge that deleted the card emptied order_id.
           AND c.updated_at > now() - interval '14 days'
           -- A shop that takes no orders now (enforce_order_tenant_lifecycle)
           -- keeps its carts until it does.
           AND EXISTS (
               SELECT 1 FROM public.tenants t
                WHERE t.id = c.tenant_id
                  AND (t.plan::text = 'internal'
                       OR (t.status::text NOT IN ('suspended', 'cancelled')
                           AND NOT public.tenant_block_active(t.id, 'new_orders')))
           )
           AND jsonb_typeof(c.items) = 'array'
           AND jsonb_array_length(c.items) > 0
         ORDER BY c.updated_at
         LIMIT 50
         FOR UPDATE SKIP LOCKED
    LOOP
        BEGIN
            -- One live card per phone: a capture whose customer already has an
            -- open abandoned checkout joins it instead of adding a second card.
            SELECT o.id INTO _existing
              FROM public.orders o
             WHERE o.tenant_id = _cart.tenant_id
               AND o.status = 'pending_checkout'
               AND o.deleted_at IS NULL
               AND public.normalize_phone(o.phone) = public.normalize_phone(_cart.phone)
             ORDER BY o.created_at DESC
             LIMIT 1;

            IF _existing IS NULL THEN
                _items := public.abandoned_cart_order_items(_cart.tenant_id, _cart.items);

                _order := public.create_order_atomic(
                    jsonb_build_object(
                        -- orders.customer_name is required; a shopper who left
                        -- before typing a name is shown as such.
                        'customer_name', coalesce(_cart.customer_name, 'بدون اسم'),
                        'phone', _cart.phone,
                        'governorate_code', _cart.governorate,
                        'city', _cart.city,
                        'address_details', _cart.address,
                        'items', _items,
                        'price', _cart.subtotal_iqd,
                        'discount_amount', _cart.discount_iqd,
                        'delivery_fee', coalesce(_cart.delivery_fee_iqd, 0),
                        'status', 'pending_checkout',
                        'payment_status', 'cod',
                        'priority', 'normal',
                        'source', 'storefront',
                        'notes', '[سلة متروكة]'
                    ),
                    _cart.tenant_id
                );
                _existing := (_order->>'id')::uuid;
            END IF;

            UPDATE public.abandoned_carts SET order_id = _existing WHERE id = _cart.id;
            _linked := _linked + 1;
        EXCEPTION WHEN OTHERS THEN
            -- One bad cart must not hold up every other shop's leads.
            _failed := _failed + 1;
            _last_error := SQLERRM;
            RAISE WARNING 'promote_abandoned_carts: cart % skipped: %', _cart.id, SQLERRM;
        END;
    END LOOP;

    -- The shopper came back and typed more after the card was made: an open
    -- card nobody has worked on follows the cart. A card staff edited, called
    -- or moved is theirs and stays as they left it.
    FOR _cart IN
        SELECT c.id, c.order_id, c.subtotal_iqd, c.discount_iqd, c.delivery_fee_iqd, c.governorate, c.customer_name, c.city, c.address,
               public.abandoned_cart_order_items(c.tenant_id, c.items) AS lines
          FROM public.abandoned_carts c
          JOIN public.orders o ON o.id = c.order_id AND o.tenant_id = c.tenant_id
         WHERE c.recovered_at IS NULL
           AND c.updated_at <= now() - make_interval(mins => _idle_minutes)
           AND c.updated_at > o.updated_at
           AND jsonb_typeof(c.items) = 'array'
           AND jsonb_array_length(c.items) > 0
           AND o.status = 'pending_checkout'
           AND o.source = 'storefront'
           AND o.deleted_at IS NULL
           AND coalesce(o.contact_count, 0) = 0
           AND o.last_contacted_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM public.order_events e
                            WHERE e.order_id = o.id AND e.kind = 'edit' AND e.actor_id IS NOT NULL)
         ORDER BY c.updated_at
         LIMIT 50
         FOR UPDATE OF c, o SKIP LOCKED
    LOOP
        BEGIN
            UPDATE public.orders o
               SET items            = _cart.lines,
                   price            = _cart.subtotal_iqd,
                   discount_amount  = _cart.discount_iqd,
                   delivery_fee     = coalesce(_cart.delivery_fee_iqd, o.delivery_fee),
                   customer_name    = coalesce(_cart.customer_name, o.customer_name),
                   governorate_code = coalesce(_cart.governorate, o.governorate_code),
                   city             = coalesce(_cart.city, o.city),
                   address_details  = coalesce(_cart.address, o.address_details)
             WHERE o.id = _cart.order_id;
            _refreshed := _refreshed + 1;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'promote_abandoned_carts: card of cart % not refreshed: %', _cart.id, SQLERRM;
        END;
    END LOOP;

    -- Every cart failing is not a bad cart, it is a broken job: say so, so the
    -- run counts as failed and the alarm rings. Only when nothing at all was
    -- done, so there is nothing for the failure to undo.
    IF _failed > 1 AND _linked = 0 AND _refreshed = 0 THEN
        RAISE EXCEPTION 'promote_abandoned_carts: all % carts failed, the last with: %', _failed, _last_error;
    END IF;

    RETURN _linked;
END;
$function$;

CREATE OR REPLACE FUNCTION public.auto_move_to_no_response(p_hours integer DEFAULT 48)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_moved integer := 0;
    v_failed integer := 0;
    v_last_error text;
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
            v_failed := v_failed + 1;
            v_last_error := SQLERRM;
            RAISE WARNING 'auto_move_to_no_response: order % skipped: %', r.order_id, SQLERRM;
        END;
    END LOOP;

    -- Every order failing is a broken job, not a bad order: the run must count as failed.
    IF v_failed > 1 AND v_moved = 0 THEN
        RAISE EXCEPTION 'auto_move_to_no_response: all % orders failed, the last with: %', v_failed, v_last_error;
    END IF;

    RETURN v_moved;
END;
$function$;

-- 4 ---------------------------------------------------------------------------
CREATE FUNCTION public.orders_pieces_moved_on()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
    -- A split that was undone put its pieces back on the first order.
    IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL AND EXISTS (
        SELECT 1 FROM public.order_split_log l
         WHERE l.tenant_id = NEW.tenant_id AND l.return_order_id = NEW.id AND l.undone_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'the pieces of order % are on another order now', NEW.order_id USING ERRCODE = '23514';
    END IF;
    -- A merged-away order lives on in the one it joined, until the merge is undone.
    IF OLD.status = 'rejected' AND NEW.status <> 'rejected' AND EXISTS (
        SELECT 1 FROM public.order_merge_log l
         WHERE l.tenant_id = NEW.tenant_id AND l.archive_order_id = NEW.id AND l.undone_at IS NULL
    ) THEN
        RAISE EXCEPTION 'the pieces of order % are on another order now', NEW.order_id USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.orders_pieces_moved_on() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_orders_pieces_moved_on
    BEFORE UPDATE OF status, deleted_at ON public.orders
    FOR EACH ROW
    WHEN ((OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL)
          OR (OLD.status = 'rejected' AND NEW.status <> 'rejected'))
    EXECUTE FUNCTION public.orders_pieces_moved_on();

CREATE OR REPLACE FUNCTION public.unmerge_orders_atomic(_merge_log_id uuid, _tenant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _log record;
    _keep record;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        IF _tenant_id IS NULL THEN
            RAISE EXCEPTION 'tenant_id required' USING ERRCODE = '22023';
        END IF;
        IF _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
            RAISE EXCEPTION 'Unauthorized: not a member of tenant %', _tenant_id USING ERRCODE = '42501';
        END IF;
    END IF;

    SELECT * INTO _log FROM public.order_merge_log
     WHERE id = _merge_log_id
       AND (_tenant_id IS NULL OR tenant_id = _tenant_id)
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Merge record not found in this tenant' USING ERRCODE = '22023';
    END IF;

    IF _log.undone_at IS NOT NULL THEN
        RAISE EXCEPTION 'This merge has already been undone' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _keep FROM public.orders WHERE id = _log.keep_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The merged order no longer exists' USING ERRCODE = '22023';
    END IF;
    IF _keep.status NOT IN ('new', 'contacted', 'no_response', 'suspended', 'confirmed') THEN
        RAISE EXCEPTION 'The merged order has moved on to %, so this merge can no longer be undone', _keep.status
            USING ERRCODE = '22023';
    END IF;
    IF _log.keep_before ? 'after' AND (
           _keep.items IS DISTINCT FROM _log.keep_before->'after'->'items'
           OR coalesce(_keep.price, 0) <> coalesce((_log.keep_before->'after'->>'price')::numeric, 0)
           OR coalesce(_keep.discount_amount, 0) <> coalesce((_log.keep_before->'after'->>'discount_amount')::numeric, 0)
           OR coalesce(_keep.delivery_fee, 0) <> coalesce((_log.keep_before->'after'->>'delivery_fee')::numeric, 0)) THEN
        RAISE EXCEPTION 'The merged order was edited after the merge, so undoing it would lose that edit' USING ERRCODE = '22023';
    END IF;

    -- First: until the merge is undone, the merged-away order may not reopen.
    UPDATE public.order_merge_log SET undone_at = now() WHERE id = _merge_log_id;

    UPDATE public.orders
       SET items           = (_log.keep_before->'items'),
           price           = NULLIF(_log.keep_before->>'price','')::numeric,
           discount_amount = NULLIF(_log.keep_before->>'discount_amount','')::numeric,
           delivery_fee    = NULLIF(_log.keep_before->>'delivery_fee','')::numeric,
           notes           = _log.keep_before->>'notes'
     WHERE id = _log.keep_order_id;

    UPDATE public.orders
       SET is_archived      = coalesce((_log.archive_before->>'is_archived')::boolean, false),
           status           = _log.archive_before->>'status',
           rejection_reason = _log.archive_before->>'rejection_reason',
           notes            = _log.archive_before->>'notes'
     WHERE id = _log.archive_order_id;

    RETURN jsonb_build_object(
        'success', true,
        'keep_order_id', _log.keep_order_id,
        'archive_order_id', _log.archive_order_id
    );
END;
$function$;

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
    -- And while a refund or swap still waits for its piece, the whole order
    -- cannot come back too: the same piece would reach the shelf twice.
    IF NOT COALESCE(OLD.is_return, false)
       AND public.inv_phase(OLD.status::text) = 'FULFILLED'
       AND public.inv_phase(NEW.status::text) <> 'FULFILLED'
       AND EXISTS (SELECT 1 FROM public.after_sale_items a
                     JOIN public.orders c ON c.id = a.order_id
                    WHERE a.original_order_id = OLD.id
                      AND a.tenant_id = OLD.tenant_id
                      AND a.direction = 'back'
                      AND c.deleted_at IS NULL
                      AND c.status NOT IN ('cancelled', 'refund_failed', 'rejected')) THEN
        RAISE EXCEPTION 'This order was delivered and has an exchange or return. Keep it delivered and record the outcome on the exchange or return order.'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$function$;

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
    -- The whole sale came back meanwhile (its refund was off at the time and
    -- was opened again): its pieces are on the shelf already.
    IF _disp IN ('restock', 'open_box') AND EXISTS (
        SELECT 1 FROM public.orders o
         WHERE o.id = _row.original_order_id AND o.tenant_id = _tenant_id
           AND public.inv_phase(o.status) <> 'FULFILLED'
    ) THEN
        RAISE EXCEPTION 'the whole order of this piece already came back to the shelf' USING ERRCODE = '22023';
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

DROP TRIGGER trg_orders_keep_refunded_lines ON public.orders;
CREATE TRIGGER trg_orders_keep_refunded_lines
    BEFORE UPDATE OF items, price ON public.orders
    FOR EACH ROW WHEN (OLD.status IN ('in_transit', 'delivered', 'completed')
                       AND (NEW.items IS DISTINCT FROM OLD.items OR NEW.price < OLD.price))
    EXECUTE FUNCTION public.orders_keep_refunded_lines();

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

    -- A merged-away order's pieces left with the order it joined.
    IF EXISTS (SELECT 1 FROM public.order_merge_log l
                WHERE l.tenant_id = _tenant_id AND l.archive_order_id = _order_id AND l.undone_at IS NULL) THEN
        RAISE EXCEPTION 'the pieces of order % are on another order now', v_order.order_id USING ERRCODE = '23514';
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

RESET lock_timeout;
