-- «فحص القطعة الأصلية»: a buyer checks that the piece in hand came from the
-- shop, and the day it was sold. Off until the shop switches it on per
-- product. The code is the number written on the order at packing
-- (order_serials), and it gets on the piece one of two ways:
--   sticker  a small Fermi sticker with a QR of a code made here;
--   box      the number already on the box, which the buyer types.
--
-- It says the piece left this shop, never that the maker is real, and never
-- who bought it. A code opened from many phones has been copied: the page
-- warns, and the shop sees it.
--
-- Rollback: DROP the trigger, the functions below, the two tables, then the
-- column.

SET LOCAL lock_timeout = '3s';

ALTER TABLE public.products
    ADD COLUMN check_by text,
    ADD CONSTRAINT products_check_by_check CHECK (check_by IN ('sticker', 'box')),
    -- The check reads the numbers written at packing, so they must be asked for.
    ADD CONSTRAINT products_check_needs_serials CHECK (check_by IS NULL OR track_serials);

COMMENT ON COLUMN public.products.check_by IS
    'How a buyer checks a piece of this product: a Fermi sticker, or the number on the box. NULL = no check.';

GRANT SELECT (check_by), INSERT (check_by), UPDATE (check_by) ON public.products TO authenticated;

-- The codes printed for a product. One that is on no order yet is a sticker
-- of the shop's own that nobody scanned at packing: not the same as a code
-- the shop never made.
CREATE TABLE public.piece_stickers (
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    code       text NOT NULL CHECK (code ~ '^[2-9A-HJ-NP-Z]{10}$'),
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    made_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    made_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, code)
);
CREATE INDEX piece_stickers_product_idx ON public.piece_stickers (product_id);
CREATE INDEX piece_stickers_made_by_idx ON public.piece_stickers (made_by);

-- Who checked a sold piece: one row per phone. `phone` is a one-way mark of
-- the store's visitor key and this piece, so it follows nobody anywhere else.
CREATE TABLE public.piece_checks (
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    serial_key text NOT NULL,
    phone      text NOT NULL,
    times      integer NOT NULL DEFAULT 1,
    first_at   timestamptz NOT NULL DEFAULT now(),
    last_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, serial_key, phone)
);

ALTER TABLE public.piece_stickers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.piece_checks ENABLE ROW LEVEL SECURITY;

-- Everything goes through the functions below.
REVOKE ALL ON public.piece_stickers, public.piece_checks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.piece_stickers, public.piece_checks TO service_role;

-- A buyer shows a bottle to a few friends. From more phones than this, the
-- code is on more than one box.
CREATE FUNCTION public.piece_check_most_phones()
RETURNS integer LANGUAGE sql IMMUTABLE
SET search_path = ''
AS $function$ SELECT 10 $function$;

-- New codes for a product's stickers: ten signs without 0, 1, I or O, so they
-- can be read out and typed, and too many of them to guess (50 random bits).
CREATE FUNCTION public.make_piece_stickers(p_tenant_id uuid, p_product_id uuid, p_count integer)
RETURNS SETOF text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF p_tenant_id IS NULL OR NOT public.has_tenant_permission(p_tenant_id, 'products.edit') THEN
        RAISE EXCEPTION 'your role cannot make stickers' USING ERRCODE = '42501';
    END IF;
    IF p_count IS NULL OR p_count NOT BETWEEN 1 AND 300 THEN
        RAISE EXCEPTION 'between 1 and 300 stickers at a time' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = p_product_id AND p.tenant_id = p_tenant_id AND p.check_by = 'sticker') THEN
        RAISE EXCEPTION 'this product has no sticker check' USING ERRCODE = 'P0002';
    END IF;
    RETURN QUERY
    INSERT INTO public.piece_stickers (tenant_id, code, product_id, made_by)
    SELECT p_tenant_id, c.code, p_product_id, auth.uid()
      FROM generate_series(1, p_count) AS n
      -- The last seven bytes of a v4 uuid are random; `n` makes each row draw its own.
     CROSS JOIN LATERAL (
        SELECT string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + (get_byte(u.bytes, 9 + i) & 31), 1), '' ORDER BY u.half, i) AS code
          FROM (SELECT 0 AS half, uuid_send(gen_random_uuid()) AS bytes WHERE n > 0
                UNION ALL SELECT 1, uuid_send(gen_random_uuid()) WHERE n > 0) u
         CROSS JOIN generate_series(0, 4) AS i
     ) c
    RETURNING code;
END;
$function$;

-- The product a sticker was printed for, so packing puts its code on the right
-- line and takes nothing else for it. Null when it is not one of the caller's
-- shop's stickers.
CREATE FUNCTION public.sticker_product(p_tenant_id uuid, p_code text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT k.product_id
      FROM public.piece_stickers k
     WHERE k.tenant_id = p_tenant_id
       AND k.code = public.serial_fold(p_code)
       AND k.tenant_id IN (SELECT public.get_user_tenant_ids());
$function$;

-- The last order a number went out on, when the shop lets buyers check it:
-- the product's switch is on, or the number is a sticker the shop made (its
-- buyers keep their answer after the switch is off).
CREATE FUNCTION public.piece_sale(_tenant_id uuid, _serial_key text)
RETURNS TABLE (order_id uuid, order_number text, product_id uuid, variant_id uuid, serial text, written_at timestamptz, sold_at timestamptz, is_out boolean)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
    SELECT o.id, o.order_id, s.product_id, s.variant_id, s.serial, s.added_at, o.created_at,
           o.status IN ('confirmed', 'in_transit', 'delivered', 'completed')
      FROM public.order_serials s
      JOIN public.orders o ON o.id = s.order_id AND o.deleted_at IS NULL AND o.is_return IS NOT TRUE
      JOIN public.products p ON p.id = s.product_id AND p.tenant_id = s.tenant_id
     WHERE s.tenant_id = _tenant_id
       AND s.serial_key = _serial_key
       AND (p.check_by IS NOT NULL
            OR EXISTS (SELECT 1 FROM public.piece_stickers k WHERE k.tenant_id = s.tenant_id AND k.code = s.serial_key))
     ORDER BY s.added_at DESC
     LIMIT 1;
$function$;

-- Whoever checks a piece (a visitor key, an address), as a one-way mark that
-- means nothing for any other piece.
CREATE FUNCTION public.piece_check_mark(_tenant_id uuid, _serial_key text, _who text)
RETURNS text LANGUAGE sql IMMUTABLE
SET search_path = ''
AS $function$
    SELECT encode(sha256(convert_to(_tenant_id::text || '|' || _serial_key || '|' || _who, 'UTF8')), 'hex');
$function$;

CREATE FUNCTION public.piece_product(_product_id uuid, _variant_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
    SELECT jsonb_build_object(
        'name', p.name, 'display_name', p.display_name, 'image_url', p.image_url, 'size_ml', p.size_ml,
        'variant', (SELECT v.name FROM public.product_variants v WHERE v.id = _variant_id AND v.product_id = p.id))
      FROM public.products p
     WHERE p.id = _product_id;
$function$;

-- What the store's page says about a code. Server only.
--   sold      it left the shop: the product, the number, the day, and how many
--             times and from how many phones it was checked since, this one in;
--   not_sold  the shop knows the code, but no order it is out on;
--   unknown   the shop never had it.
CREATE FUNCTION public.piece_by_code(_tenant_id uuid, _code text, _visitor text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_key     text := public.serial_fold(_code);
    v_sale    record;
    v_product uuid;
    v_phones  integer;
    v_times   integer;
BEGIN
    SELECT * INTO v_sale FROM public.piece_sale(_tenant_id, v_key);
    v_product := v_sale.product_id;
    IF v_product IS NULL THEN
        SELECT k.product_id INTO v_product FROM public.piece_stickers k WHERE k.tenant_id = _tenant_id AND k.code = v_key;
    END IF;
    IF v_product IS NULL THEN
        RETURN jsonb_build_object('state', 'unknown');
    END IF;
    IF v_sale.is_out IS NOT TRUE THEN
        RETURN jsonb_build_object('state', 'not_sold', 'product', public.piece_product(v_product, NULL));
    END IF;

    -- Checks of an earlier sale belong to its buyer. A reload is not a new check.
    SELECT count(c.phone) + (count(*) FILTER (WHERE c.phone = m.mark) = 0)::integer,
           coalesce(sum(c.times), 0) + (count(*) FILTER (WHERE c.phone = m.mark AND c.last_at > now() - interval '10 minutes') = 0)::integer
      INTO v_phones, v_times
      FROM (SELECT public.piece_check_mark(_tenant_id, v_key, _visitor) AS mark) m
      LEFT JOIN public.piece_checks c ON c.tenant_id = _tenant_id AND c.serial_key = v_key AND c.first_at >= v_sale.written_at
     GROUP BY m.mark;

    RETURN jsonb_build_object(
        'state', 'sold',
        'product', public.piece_product(v_product, v_sale.variant_id),
        'number', v_sale.serial,
        'sold_on', (v_sale.sold_at AT TIME ZONE 'Asia/Baghdad')::date,
        'times', v_times,
        'phones', v_phones,
        'copied', v_phones > public.piece_check_most_phones());
END;
$function$;

-- One phone checked a sold piece. Server only; a reload within ten minutes is
-- the same check. A page opened again with its cookies cleared is a new phone,
-- so one address brings a piece three new phones a day at most: one person
-- alone must not make a real code look copied.
CREATE FUNCTION public.count_piece_check(_tenant_id uuid, _code text, _visitor text, _address text)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_key  text := public.serial_fold(_code);
    v_mark text := public.piece_check_mark(_tenant_id, v_key, _visitor);
    v_room boolean;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.piece_sale(_tenant_id, v_key) s WHERE s.is_out) THEN
        RETURN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.piece_checks c WHERE c.tenant_id = _tenant_id AND c.serial_key = v_key AND c.phone = v_mark) THEN
        SELECT l.allowed INTO v_room
          FROM public.consume_rate_limit('piece-check:phones:' || public.piece_check_mark(_tenant_id, v_key, _address), 3, 86400) l;
        IF NOT v_room THEN
            RETURN;
        END IF;
    END IF;
    INSERT INTO public.piece_checks AS c (tenant_id, serial_key, phone)
    VALUES (_tenant_id, v_key, v_mark)
    ON CONFLICT (tenant_id, serial_key, phone) DO UPDATE
       SET times = c.times + 1, last_at = now()
     WHERE c.last_at <= now() - interval '10 minutes';
END;
$function$;

-- The shop's codes that were copied, the newest check first: only pieces
-- checked in the last 30 days, so an old story leaves by itself.
CREATE FUNCTION public.copied_pieces(p_tenant_id uuid)
RETURNS TABLE (serial text, product_id uuid, order_id uuid, order_number text, sold_at timestamptz, times integer, phones integer, last_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'not a member of this shop' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    SELECT s.serial, s.product_id, s.order_id, s.order_number, s.sold_at, n.times, n.phones, n.last_at
      FROM (SELECT c.serial_key FROM public.piece_checks c
             WHERE c.tenant_id = p_tenant_id
             GROUP BY c.serial_key
            HAVING count(*) > public.piece_check_most_phones() AND max(c.last_at) > now() - interval '30 days') k
     CROSS JOIN LATERAL public.piece_sale(p_tenant_id, k.serial_key) s
     CROSS JOIN LATERAL (
        SELECT sum(c.times)::integer AS times, count(*)::integer AS phones, max(c.last_at) AS last_at
          FROM public.piece_checks c
         WHERE c.tenant_id = p_tenant_id AND c.serial_key = k.serial_key AND c.first_at >= s.written_at) n
     WHERE n.phones > public.piece_check_most_phones()
     ORDER BY n.last_at DESC
     LIMIT 50;
END;
$function$;

-- A product with a piece out that answers is archived, never deleted: its
-- buyers would be told the shop never sold it. For API callers, like
-- guard_product_delete_reserved, and raised as 23503 ("still in use") too:
-- deleting a whole shop still goes through.
CREATE FUNCTION public.guard_product_delete_checked()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.order_serials s
         WHERE s.tenant_id = OLD.tenant_id AND s.product_id = OLD.id
           AND (OLD.check_by IS NOT NULL
                OR EXISTS (SELECT 1 FROM public.piece_stickers k WHERE k.tenant_id = s.tenant_id AND k.code = s.serial_key))
    ) THEN
        RAISE EXCEPTION 'buyers can check their pieces of product %', OLD.id USING ERRCODE = '23503';
    END IF;
    RETURN OLD;
END;
$function$;

-- The role is read here: inside the function it is the owner's.
CREATE TRIGGER trg_product_delete_checked
    BEFORE DELETE ON public.products
    FOR EACH ROW WHEN (current_user IN ('authenticated', 'anon'))
    EXECUTE FUNCTION public.guard_product_delete_checked();

REVOKE ALL ON FUNCTION
    public.piece_check_most_phones(),
    public.make_piece_stickers(uuid, uuid, integer),
    public.sticker_product(uuid, text),
    public.piece_sale(uuid, text),
    public.piece_check_mark(uuid, text, text),
    public.piece_product(uuid, uuid),
    public.piece_by_code(uuid, text, text),
    public.count_piece_check(uuid, text, text, text),
    public.copied_pieces(uuid),
    public.guard_product_delete_checked()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.piece_check_most_phones(),
    public.piece_sale(uuid, text),
    public.piece_check_mark(uuid, text, text),
    public.piece_product(uuid, uuid),
    public.piece_by_code(uuid, text, text),
    public.count_piece_check(uuid, text, text, text)
TO service_role;

GRANT EXECUTE ON FUNCTION
    public.make_piece_stickers(uuid, uuid, integer),
    public.sticker_product(uuid, text),
    public.copied_pieces(uuid)
TO authenticated, service_role;
