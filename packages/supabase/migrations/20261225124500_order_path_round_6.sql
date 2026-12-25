-- Order path, round 6.
--   1. A size or product that an open or shipped order names cannot be deleted
--      by staff: such a line moves no stock, and nobody is told.
--   2. A refund whose last line is a free gift no longer fails when the
--      discount's shares round up: the last priced line takes the rounding.
--   3. The unfinished-checkout and no-answer jobs count as failed when every
--      row failed, instead of reporting a good run that did nothing.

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
