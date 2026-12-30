-- Wholesale («الجملة»), round one: the shops that buy from a merchant, their
-- accounts, wholesale prices, lists, payments and returns.
--
-- One shop, one stock, two ways to sell: a list takes its pieces from the same
-- shelf as the online store, in the same transaction, and every move of stock
-- goes through inventory_ledger like all the others.
--
-- Everything here is server-only: the tables are closed to the API roles and
-- the app reads and writes through the functions below. Reading needs
-- 'system.financials.view', writing needs 'system.financials.edit' (a support
-- look has only the first), and the shop must be switched on in
-- tenants.wholesale_on, which no shop can write.
--
-- The rules of the book:
--   * money is whole dinars. A list or an old debt adds to what a shop owes, a
--     payment or a return takes from it, and the oldest debt is closed first;
--   * nothing is ever deleted: a move taken back stays, voided, and counts for
--     nothing. It can come back the same way;
--   * goods come back at the price of the list they came from, the newest list
--     first, with their share of its discount;
--   * a debt limit is something to know, never something that blocks.

SET LOCAL lock_timeout = '4s';

ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS wholesale_on boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.tenants.wholesale_on IS
    'Wholesale («الجملة») is open for this shop. Set by Fermi only: shops have no update right on it.';

-- One order for everything that happens in the book, whatever the clock says.
CREATE SEQUENCE IF NOT EXISTS public.wholesale_seq AS bigint;
REVOKE ALL ON SEQUENCE public.wholesale_seq FROM PUBLIC, anon, authenticated;

-- 1. Tables -----------------------------------------------------------------------

CREATE TABLE public.wholesale_settings (
    tenant_id     uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    -- The wholesale price of a product with no price of its own, from its online price.
    price_percent integer NOT NULL DEFAULT 50 CHECK (price_percent BETWEEN 10 AND 100),
    -- A big shop pays this much less for every piece.
    big_off       integer NOT NULL DEFAULT 1000 CHECK (big_off BETWEEN 0 AND 100000000),
    -- From this many dozens of one product, every piece is this much cheaper.
    bulk_dozens   integer NOT NULL DEFAULT 3 CHECK (bulk_dozens BETWEEN 1 AND 1000),
    bulk_off      integer NOT NULL DEFAULT 500 CHECK (bulk_off BETWEEN 0 AND 100000000),
    last_list_no  integer NOT NULL DEFAULT 1000,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    uuid
);

CREATE TABLE public.wholesale_shops (
    id              uuid PRIMARY KEY,
    tenant_id       uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    name            text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
    contact         text,
    city            text,
    area            text,
    phone           text CHECK (phone ~ '^07[0-9]{9}$'),
    level           text NOT NULL DEFAULT 'small' CHECK (level IN ('small', 'big')),
    debt_limit      bigint NOT NULL DEFAULT 1500000 CHECK (debt_limit >= 0),
    -- The day the two of them agreed on the number, and the number.
    settled_on      date,
    settled_balance bigint,
    settled_seq     bigint,
    -- What the shop promised to pay, and when.
    promise_on      date,
    promise_amount  bigint CHECK (promise_amount > 0),
    reminded_on     date,
    greeted_on      date,
    archived_at     timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      uuid,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT wholesale_shops_promise CHECK ((promise_on IS NULL) = (promise_amount IS NULL))
);
CREATE INDEX wholesale_shops_tenant ON public.wholesale_shops (tenant_id);

-- The merchant's own wholesale price of a product or one of its variants, and
-- how many pieces he wants to keep for the online store.
CREATE TABLE public.wholesale_prices (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    product_id  uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    variant_id  uuid REFERENCES public.product_variants(id) ON DELETE CASCADE,
    price       integer CHECK (price > 0),
    keep_online integer NOT NULL DEFAULT 0 CHECK (keep_online >= 0),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    updated_by  uuid,
    CONSTRAINT wholesale_prices_one UNIQUE NULLS NOT DISTINCT (product_id, variant_id)
);
CREATE INDEX wholesale_prices_tenant ON public.wholesale_prices (tenant_id);
CREATE INDEX wholesale_prices_variant ON public.wholesale_prices (variant_id) WHERE variant_id IS NOT NULL;

-- A price agreed with one shop, set on the shop's own page. A price written by
-- hand on a list stays with the list line (wholesale_lines.keep); the newer of
-- the two is the shop's price. NULL = back to the price of its level.
CREATE TABLE public.wholesale_shop_prices (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    shop_id    uuid NOT NULL REFERENCES public.wholesale_shops(id) ON DELETE CASCADE,
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    variant_id uuid REFERENCES public.product_variants(id) ON DELETE CASCADE,
    price      integer CHECK (price > 0),
    seq        bigint NOT NULL DEFAULT nextval('public.wholesale_seq'),
    set_by     uuid,
    CONSTRAINT wholesale_shop_prices_one UNIQUE NULLS NOT DISTINCT (shop_id, product_id, variant_id)
);
CREATE INDEX wholesale_shop_prices_tenant ON public.wholesale_shop_prices (tenant_id);
CREATE INDEX wholesale_shop_prices_product ON public.wholesale_shop_prices (product_id);
CREATE INDEX wholesale_shop_prices_variant ON public.wholesale_shop_prices (variant_id) WHERE variant_id IS NOT NULL;

-- The book: old debts, lists, payments and returns, one row each. The id is
-- made by the app, so a request sent twice is written once.
CREATE TABLE public.wholesale_moves (
    id             uuid PRIMARY KEY,
    tenant_id      uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    shop_id        uuid NOT NULL REFERENCES public.wholesale_shops(id) ON DELETE CASCADE,
    kind           text NOT NULL CHECK (kind IN ('open', 'list', 'pay', 'back')),
    -- Its day in Baghdad. The book is read by day, then by seq.
    day            date NOT NULL,
    seq            bigint NOT NULL DEFAULT nextval('public.wholesale_seq'),
    at             timestamptz NOT NULL DEFAULT now(),
    -- What it adds to the account or takes from it, after the discount.
    amount         bigint NOT NULL CHECK (amount >= 0),
    off            bigint NOT NULL DEFAULT 0 CHECK (off >= 0),
    note           text CHECK (char_length(note) <= 200),
    -- Lists
    list_no        integer,
    due_on         date,
    stage          text CHECK (stage IN ('pack', 'road', 'done')),
    cartons        integer CHECK (cartons BETWEEN 1 AND 1000),
    carrier        text CHECK (carrier IN ('driver', 'garage', 'self')),
    -- Payments
    method         text CHECK (method IN ('cash', 'zain', 'transfer')),
    paid_with      uuid REFERENCES public.wholesale_moves(id) ON DELETE SET NULL,
    moved_to       uuid REFERENCES public.wholesale_moves(id) ON DELETE SET NULL,
    moved_from     uuid REFERENCES public.wholesale_moves(id) ON DELETE SET NULL,
    was_amount     bigint,
    -- The promise this payment answered; it comes back if the payment is dropped.
    promise_on     date,
    promise_amount bigint,
    voided_at      timestamptz,
    voided_by      uuid,
    -- A payment moved to another shop and brought back at once: kept, not shown.
    hidden         boolean NOT NULL DEFAULT false,
    rev            integer NOT NULL DEFAULT 1,
    created_by     uuid,
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT wholesale_moves_list CHECK ((kind = 'list') = (list_no IS NOT NULL) AND (kind = 'list') = (stage IS NOT NULL)),
    CONSTRAINT wholesale_moves_pay CHECK ((kind = 'pay') = (method IS NOT NULL)),
    CONSTRAINT wholesale_moves_pay_amount CHECK (kind <> 'pay' OR amount > 0)
);
CREATE INDEX wholesale_moves_book ON public.wholesale_moves (tenant_id, shop_id, day, seq);
CREATE INDEX wholesale_moves_shop ON public.wholesale_moves (shop_id);
CREATE UNIQUE INDEX wholesale_moves_list_no ON public.wholesale_moves (tenant_id, list_no) WHERE list_no IS NOT NULL;
CREATE UNIQUE INDEX wholesale_moves_one_open ON public.wholesale_moves (shop_id) WHERE kind = 'open' AND voided_at IS NULL;
CREATE INDEX wholesale_moves_days ON public.wholesale_moves (tenant_id, day);
CREATE INDEX wholesale_moves_paid_with ON public.wholesale_moves (paid_with) WHERE paid_with IS NOT NULL;
CREATE INDEX wholesale_moves_moved_to ON public.wholesale_moves (moved_to) WHERE moved_to IS NOT NULL;
CREATE INDEX wholesale_moves_moved_from ON public.wholesale_moves (moved_from) WHERE moved_from IS NOT NULL;

CREATE TABLE public.wholesale_lines (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    move_id    uuid NOT NULL REFERENCES public.wholesale_moves(id) ON DELETE CASCADE,
    -- The name stays when the product is deleted.
    product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
    variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
    name       text NOT NULL,
    qty        integer NOT NULL CHECK (qty > 0),
    price      integer NOT NULL CHECK (price > 0),
    -- What the piece cost on the day of the list. NULL = the app had no cost.
    cost       integer,
    -- 'set' = this hand price becomes the shop's own price, 'clear' = the shop
    -- goes back to the price of its level. keep_seq says which came last.
    keep       text CHECK (keep IN ('set', 'clear')),
    keep_seq   bigint,
    -- Returns: the list the goods came from, and on its first line the share of
    -- that list's discount that went back with them.
    source_id  uuid REFERENCES public.wholesale_moves(id) ON DELETE CASCADE,
    off        bigint NOT NULL DEFAULT 0 CHECK (off >= 0),
    CONSTRAINT wholesale_lines_keep CHECK ((keep IS NULL) = (keep_seq IS NULL))
);
CREATE INDEX wholesale_lines_move ON public.wholesale_lines (move_id);
CREATE INDEX wholesale_lines_source ON public.wholesale_lines (source_id) WHERE source_id IS NOT NULL;
CREATE INDEX wholesale_lines_tenant ON public.wholesale_lines (tenant_id);
CREATE INDEX wholesale_lines_product ON public.wholesale_lines (product_id);
CREATE INDEX wholesale_lines_variant ON public.wholesale_lines (variant_id) WHERE variant_id IS NOT NULL;

ALTER TABLE public.wholesale_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_shop_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_moves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wholesale_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_shops FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_prices FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_shop_prices FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_moves FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_lines FROM PUBLIC, anon, authenticated;

-- 2. Parts the functions share (not callable by members) -----------------------------

-- Is wholesale open here? Closed with the finances while the shop's bill is unpaid.
CREATE OR REPLACE FUNCTION public.wholesale_is_open(p_tenant_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF EXISTS (SELECT 1 FROM public.tenant_billing_lock(p_tenant_id)) THEN
        RAISE EXCEPTION 'this store is locked until its bill is paid' USING ERRCODE = 'PT402';
    END IF;
    RETURN EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant_id AND t.wholesale_on);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_is_open(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_is_open(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.wholesale_today()
 RETURNS date
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT (now() AT TIME ZONE 'Asia/Baghdad')::date;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_today() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_today() TO service_role;

-- The book of one shop, or of all of them: every live move with what it adds,
-- the balance after it, and what is still open on it once every payment and
-- return has closed the oldest debt first.
CREATE OR REPLACE FUNCTION public.wholesale_book(p_tenant_id uuid, p_shop_id uuid)
 RETURNS TABLE(move_id uuid, shop_id uuid, kind text, day date, seq bigint, adds bigint, balance bigint, owed bigint, late boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH signed AS (
        SELECT m.id, m.shop_id, m.kind, m.day, m.seq, m.due_on,
               CASE WHEN m.kind IN ('open', 'list') THEN m.amount ELSE -m.amount END AS adds
          FROM public.wholesale_moves m
         WHERE m.tenant_id = p_tenant_id
           AND (p_shop_id IS NULL OR m.shop_id = p_shop_id)
           AND m.voided_at IS NULL
    ), summed AS (
        SELECT s.*,
               sum(s.adds) OVER (PARTITION BY s.shop_id ORDER BY s.day, s.seq) AS balance,
               sum(greatest(s.adds, 0)) OVER (PARTITION BY s.shop_id ORDER BY s.day, s.seq) AS debts,
               sum(greatest(-s.adds, 0)) OVER (PARTITION BY s.shop_id) AS paid
          FROM signed s
    ), closed AS (
        SELECT d.*, greatest(0, least(greatest(d.adds, 0), d.debts - d.paid)) AS owed
          FROM summed d
    )
    SELECT c.id, c.shop_id, c.kind, c.day, c.seq, c.adds, c.balance::bigint, c.owed::bigint,
           -- Late: past the day they agreed on, or older than 30 days without one.
           c.owed > 0 AND public.wholesale_today() > coalesce(c.due_on, c.day + 30)
      FROM closed c;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_book(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_book(uuid, uuid) TO service_role;

-- What a shop still has from each list, piece by piece and price by price:
-- taken on it, less what came back to it.
CREATE OR REPLACE FUNCTION public.wholesale_lots(p_tenant_id uuid, p_shop_id uuid)
 RETURNS TABLE(source_id uuid, list_no integer, day date, seq bigint, product_id uuid, variant_id uuid, name text, price integer, cost integer, pieces integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH took AS (
        SELECT m.id, m.list_no, m.day, m.seq, l.product_id, l.variant_id, max(l.name) AS name, l.price, max(l.cost) AS cost, sum(l.qty) AS n
          FROM public.wholesale_moves m
          JOIN public.wholesale_lines l ON l.move_id = m.id
         WHERE m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id
           AND m.kind = 'list' AND m.voided_at IS NULL AND l.product_id IS NOT NULL
         GROUP BY m.id, m.list_no, m.day, m.seq, l.product_id, l.variant_id, l.price
    ), gave AS (
        SELECT l.source_id, l.product_id, l.variant_id, l.price, sum(l.qty) AS n
          FROM public.wholesale_moves m
          JOIN public.wholesale_lines l ON l.move_id = m.id
         WHERE m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id
           AND m.kind = 'back' AND m.voided_at IS NULL
         GROUP BY l.source_id, l.product_id, l.variant_id, l.price
    )
    SELECT t.id, t.list_no, t.day, t.seq, t.product_id, t.variant_id, t.name, t.price, t.cost, (t.n - coalesce(g.n, 0))::integer
      FROM took t
      LEFT JOIN gave g ON g.source_id = t.id AND g.product_id = t.product_id AND g.variant_id IS NOT DISTINCT FROM t.variant_id AND g.price = t.price
     WHERE t.n > coalesce(g.n, 0);
$function$;
REVOKE ALL ON FUNCTION public.wholesale_lots(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_lots(uuid, uuid) TO service_role;

-- The share of a list's discount that goes back with p_value worth of its
-- goods, on top of what went back already. All of it returned = all of it.
CREATE OR REPLACE FUNCTION public.wholesale_discount_share(p_source_id uuid, p_value bigint, p_without uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH list AS (
        SELECT m.off, (SELECT sum(l.qty::bigint * l.price) FROM public.wholesale_lines l WHERE l.move_id = m.id) AS total
          FROM public.wholesale_moves m WHERE m.id = p_source_id
    ), before AS (
        SELECT coalesce(sum(l.qty::bigint * l.price), 0) AS value, coalesce(sum(l.off), 0) AS off
          FROM public.wholesale_lines l
          JOIN public.wholesale_moves b ON b.id = l.move_id
         WHERE l.source_id = p_source_id AND b.kind = 'back' AND b.voided_at IS NULL AND b.id IS DISTINCT FROM p_without
    )
    SELECT greatest(0, round(list.off * least(1, (before.value + p_value)::numeric / nullif(list.total, 0))) - before.off)::bigint
      FROM list, before;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_discount_share(uuid, bigint, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_discount_share(uuid, bigint, uuid) TO service_role;

-- The prices agreed with one shop: the last word wins, from a list or from its page.
CREATE OR REPLACE FUNCTION public.wholesale_specials(p_tenant_id uuid, p_shop_id uuid)
 RETURNS TABLE(product_id uuid, variant_id uuid, price integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT x.product_id, x.variant_id, x.price
      FROM (
            SELECT DISTINCT ON (w.product_id, w.variant_id) w.product_id, w.variant_id, w.price
              FROM (
                    SELECT l.product_id, l.variant_id, CASE WHEN l.keep = 'set' THEN l.price END AS price, l.keep_seq AS seq
                      FROM public.wholesale_lines l
                      JOIN public.wholesale_moves m ON m.id = l.move_id
                     WHERE m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id AND m.kind = 'list'
                       AND m.voided_at IS NULL AND l.keep IS NOT NULL AND l.product_id IS NOT NULL
                    UNION ALL
                    SELECT s.product_id, s.variant_id, s.price, s.seq
                      FROM public.wholesale_shop_prices s
                     WHERE s.tenant_id = p_tenant_id AND s.shop_id = p_shop_id
                   ) w
             ORDER BY w.product_id, w.variant_id, w.seq DESC
           ) x
     WHERE x.price IS NOT NULL;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_specials(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_specials(uuid, uuid) TO service_role;

-- Locks every piece named in p_changes [{product_id, variant_id, delta}] and
-- answers which of them do not have that many free (on the shelf and not held
-- by an order). Writes nothing. The same lock, then the same order, as a new order.
CREATE OR REPLACE FUNCTION public.wholesale_stock_short(p_tenant_id uuid, p_changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    r record;
    v_free integer;
    v_short jsonb := '[]'::jsonb;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || p_tenant_id::text, 0));
    FOR r IN
        SELECT c.product_id, c.variant_id, sum(c.delta)::integer AS delta
          FROM jsonb_to_recordset(p_changes) c(product_id uuid, variant_id uuid, delta integer)
         WHERE c.product_id IS NOT NULL
         GROUP BY c.product_id, c.variant_id
        HAVING sum(c.delta) <> 0
         ORDER BY coalesce(c.variant_id, c.product_id)::text
    LOOP
        IF r.variant_id IS NULL THEN
            SELECT coalesce(p.stock_quantity, 0) - coalesce(p.reserved_quantity, 0) INTO v_free
              FROM public.products p WHERE p.id = r.product_id AND p.tenant_id = p_tenant_id FOR NO KEY UPDATE;
        ELSE
            SELECT coalesce(v.stock_quantity, 0) - coalesce(v.reserved_quantity, 0) INTO v_free
              FROM public.product_variants v
             WHERE v.id = r.variant_id AND v.product_id = r.product_id AND v.tenant_id = p_tenant_id FOR NO KEY UPDATE;
        END IF;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'product not found' USING ERRCODE = 'P0002';
        END IF;
        IF r.delta < 0 AND v_free + r.delta < 0 THEN
            v_short := v_short || jsonb_build_object('product_id', r.product_id, 'variant_id', r.variant_id,
                                                     'free', greatest(v_free, 0), 'missing', least(-r.delta, -(v_free + r.delta)));
        END IF;
    END LOOP;
    RETURN v_short;
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_stock_short(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_stock_short(uuid, jsonb) TO service_role;

-- Moves the pieces, with a line in both stock books. Call after wholesale_stock_short.
CREATE OR REPLACE FUNCTION public.wholesale_stock_move(p_tenant_id uuid, p_changes jsonb, p_reason text, p_move_id uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    r record;
    v_after integer;
BEGIN
    FOR r IN
        SELECT c.product_id, c.variant_id, sum(c.delta)::integer AS delta
          FROM jsonb_to_recordset(p_changes) c(product_id uuid, variant_id uuid, delta integer)
         WHERE c.product_id IS NOT NULL
         GROUP BY c.product_id, c.variant_id
        HAVING sum(c.delta) <> 0
         ORDER BY coalesce(c.variant_id, c.product_id)::text
    LOOP
        IF r.variant_id IS NULL THEN
            UPDATE public.products SET stock_quantity = coalesce(stock_quantity, 0) + r.delta
             WHERE id = r.product_id AND tenant_id = p_tenant_id
            RETURNING stock_quantity INTO v_after;
        ELSE
            UPDATE public.product_variants SET stock_quantity = coalesce(stock_quantity, 0) + r.delta
             WHERE id = r.variant_id AND product_id = r.product_id AND tenant_id = p_tenant_id
            RETURNING stock_quantity INTO v_after;
        END IF;
        INSERT INTO public.inventory_history (product_id, tenant_id, change_type, quantity_change, quantity_before, quantity_after, reference_id, notes, changed_by)
        VALUES (r.product_id, p_tenant_id, CASE WHEN r.delta < 0 THEN 'sold' ELSE 'returned' END, r.delta, v_after - r.delta, v_after, p_move_id::text, p_note, auth.uid()::text);
        INSERT INTO public.inventory_ledger (tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
        VALUES (p_tenant_id, r.product_id, r.variant_id, NULL, 0, r.delta, 0, p_reason);
    END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_stock_move(uuid, jsonb, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_stock_move(uuid, jsonb, text, uuid, text) TO service_role;

-- A move's goods as stock changes: p_sign 1 = back on the shelf, -1 = out.
CREATE OR REPLACE FUNCTION public.wholesale_goods_of(p_move_id uuid, p_sign integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', l.product_id, 'variant_id', l.variant_id, 'delta', p_sign * l.qty)), '[]'::jsonb)
      FROM public.wholesale_lines l
     WHERE l.move_id = p_move_id AND l.product_id IS NOT NULL;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_goods_of(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_goods_of(uuid, integer) TO service_role;

-- 3. Reading ----------------------------------------------------------------------

-- The shops page: every shop with how it stands, and what all of them owed
-- over the last seventy days.
CREATE OR REPLACE FUNCTION public.wholesale_home(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_today date := public.wholesale_today();
    v_shops jsonb;
    v_owed  jsonb;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;

    WITH book AS MATERIALIZED (
        SELECT * FROM public.wholesale_book(p_tenant_id, NULL)
    ), per AS (
        SELECT b.shop_id,
               (array_agg(b.balance ORDER BY b.day DESC, b.seq DESC))[1] AS balance,
               coalesce(sum(b.owed) FILTER (WHERE b.late), 0)::bigint AS late,
               min(b.day) FILTER (WHERE b.late) AS late_since,
               min(b.day) FILTER (WHERE b.owed > 0) AS oldest,
               max(b.day) FILTER (WHERE b.kind = 'pay') AS last_pay,
               max(b.day) FILTER (WHERE b.kind = 'list') AS last_list
          FROM book b
         GROUP BY b.shop_id
    ), visits AS (
        -- How often the shop usually buys: its last six days with a list.
        SELECT d.shop_id, count(*) AS n, max(d.day) - min(d.day) AS span
          FROM (SELECT x.shop_id, x.day, row_number() OVER (PARTITION BY x.shop_id ORDER BY x.day DESC) AS k
                  FROM (SELECT DISTINCT b.shop_id, b.day FROM book b WHERE b.kind = 'list') x) d
         WHERE d.k <= 6
         GROUP BY d.shop_id
    ), hills AS (
        SELECT h.shop_id, jsonb_agg(h.balance ORDER BY h.day, h.seq) AS points
          FROM (SELECT b.shop_id, b.day, b.seq, b.balance, row_number() OVER (PARTITION BY b.shop_id ORDER BY b.day DESC, b.seq DESC) AS k FROM book b) h
         WHERE h.k <= 7
         GROUP BY h.shop_id
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'contact', s.contact, 'city', s.city, 'area', s.area, 'phone', s.phone,
               'level', s.level, 'debt_limit', s.debt_limit,
               'balance', coalesce(p.balance, 0), 'late', coalesce(p.late, 0), 'late_since', p.late_since, 'oldest', p.oldest,
               'last_pay', p.last_pay, 'last_list', p.last_list,
               'usual_days', CASE WHEN v.n >= 3 THEN round(v.span::numeric / (v.n - 1))::integer END,
               'promise_on', s.promise_on, 'promise_amount', s.promise_amount,
               'reminded_on', s.reminded_on, 'greeted_on', s.greeted_on,
               'points', coalesce(h.points, '[]'::jsonb)
           ) ORDER BY s.created_at, s.id), '[]'::jsonb)
      INTO v_shops
      FROM public.wholesale_shops s
      LEFT JOIN per p ON p.shop_id = s.id
      LEFT JOIN visits v ON v.shop_id = s.id
      LEFT JOIN hills h ON h.shop_id = s.id
     WHERE s.tenant_id = p_tenant_id AND s.archived_at IS NULL;

    SELECT jsonb_agg(jsonb_build_object('day', o.day, 'owed', o.owed) ORDER BY o.day)
      INTO v_owed
      FROM (
            SELECT d.day, (SELECT coalesce(sum(greatest(x.balance, 0)), 0)::bigint
                             FROM (SELECT sum(CASE WHEN m.kind IN ('open', 'list') THEN m.amount ELSE -m.amount END) AS balance
                                     FROM public.wholesale_moves m
                                    WHERE m.tenant_id = p_tenant_id AND m.voided_at IS NULL AND m.day <= d.day
                                    GROUP BY m.shop_id) x) AS owed
              FROM (SELECT v_today - 10 * g AS day FROM generate_series(0, 7) g) d
           ) o;

    RETURN jsonb_build_object('today', v_today, 'shops', v_shops, 'owed', v_owed,
        -- Put away, and one press from coming back.
        'away', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) ORDER BY a.archived_at DESC), '[]'::jsonb)
                   FROM public.wholesale_shops a WHERE a.tenant_id = p_tenant_id AND a.archived_at IS NOT NULL));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_home(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_home(uuid) TO authenticated, service_role;

-- One shop: its book line by line with the balance after each, what it still
-- has from every list, and the prices agreed with it.
CREATE OR REPLACE FUNCTION public.wholesale_account(p_tenant_id uuid, p_shop_id uuid, p_limit integer DEFAULT 300)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.wholesale_shops%ROWTYPE;
    v_moves jsonb;
    v_total integer;
    v_after_settled integer;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO s FROM public.wholesale_shops w WHERE w.id = p_shop_id AND w.tenant_id = p_tenant_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;

    WITH book AS MATERIALIZED (
        SELECT * FROM public.wholesale_book(p_tenant_id, p_shop_id)
    ), newest AS (
        SELECT m.* FROM public.wholesale_moves m
         WHERE m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id AND NOT m.hidden
         ORDER BY m.day DESC, m.seq DESC
         LIMIT least(greatest(coalesce(p_limit, 300), 1), 2000)
    ), goods AS (
        SELECT l.move_id, jsonb_agg(jsonb_build_object(
                   'product_id', l.product_id, 'variant_id', l.variant_id, 'name', l.name,
                   'image', coalesce(v.image_url, p.image_url), 'qty', l.qty, 'price', l.price, 'source_id', l.source_id
               ) ORDER BY l.id) AS lines
          FROM public.wholesale_lines l
          JOIN newest n ON n.id = l.move_id
          LEFT JOIN public.products p ON p.id = l.product_id
          LEFT JOIN public.product_variants v ON v.id = l.variant_id
         GROUP BY l.move_id
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', n.id, 'kind', n.kind, 'day', n.day, 'at', n.at, 'amount', n.amount, 'off', n.off, 'note', n.note,
               'list_no', n.list_no, 'due_on', n.due_on, 'stage', n.stage, 'cartons', n.cartons, 'carrier', n.carrier,
               'method', n.method, 'paid_with', n.paid_with, 'was_amount', n.was_amount,
               'moved_to', (SELECT jsonb_build_object('shop_id', w.id, 'name', w.name) FROM public.wholesale_moves t JOIN public.wholesale_shops w ON w.id = t.shop_id WHERE t.id = n.moved_to),
               'moved_from', (SELECT jsonb_build_object('shop_id', w.id, 'name', w.name) FROM public.wholesale_moves t JOIN public.wholesale_shops w ON w.id = t.shop_id WHERE t.id = n.moved_from),
               'voided', n.voided_at IS NOT NULL, 'rev', n.rev,
               'balance', b.balance, 'owed', coalesce(b.owed, 0), 'late', coalesce(b.late, false),
               -- Goods came back from it: it cannot be changed or cancelled any more.
               'returned', n.kind = 'list' AND EXISTS (
                    SELECT 1 FROM public.wholesale_lines r JOIN public.wholesale_moves k ON k.id = r.move_id
                     WHERE r.source_id = n.id AND k.voided_at IS NULL),
               'lines', coalesce(g.lines, '[]'::jsonb)
           ) ORDER BY n.day, n.seq), '[]'::jsonb)
      INTO v_moves
      FROM newest n
      LEFT JOIN book b ON b.move_id = n.id
      LEFT JOIN goods g ON g.move_id = n.id;

    SELECT count(*) FILTER (WHERE NOT m.hidden),
           count(*) FILTER (WHERE m.voided_at IS NULL AND m.seq > s.settled_seq)
      INTO v_total, v_after_settled
      FROM public.wholesale_moves m
     WHERE m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id;

    RETURN jsonb_build_object(
        'today', public.wholesale_today(),
        'shop', jsonb_build_object(
            'id', s.id, 'name', s.name, 'contact', s.contact, 'city', s.city, 'area', s.area, 'phone', s.phone,
            'level', s.level, 'debt_limit', s.debt_limit, 'settled_on', s.settled_on, 'settled_balance', s.settled_balance,
            'moves_after_settled', v_after_settled, 'promise_on', s.promise_on, 'promise_amount', s.promise_amount,
            'reminded_on', s.reminded_on, 'greeted_on', s.greeted_on, 'archived', s.archived_at IS NOT NULL),
        'moves', v_moves,
        'moves_in_all', v_total,
        'lots', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                        'source_id', t.source_id, 'list_no', t.list_no, 'day', t.day, 'product_id', t.product_id, 'variant_id', t.variant_id,
                        'name', t.name, 'image', coalesce(v.image_url, p.image_url), 'price', t.price, 'pieces', t.pieces
                    ) ORDER BY t.day DESC, t.seq DESC, t.price DESC), '[]'::jsonb)
                   FROM public.wholesale_lots(p_tenant_id, p_shop_id) t
                   LEFT JOIN public.products p ON p.id = t.product_id
                   LEFT JOIN public.product_variants v ON v.id = t.variant_id),
        -- What the discount of each list still holds, for the return window.
        'discounts', (SELECT coalesce(jsonb_agg(jsonb_build_object('source_id', m.id, 'off', m.off,
                                'total', (SELECT sum(l.qty::bigint * l.price) FROM public.wholesale_lines l WHERE l.move_id = m.id),
                                'back_value', (SELECT coalesce(sum(l.qty::bigint * l.price), 0) FROM public.wholesale_lines l JOIN public.wholesale_moves k ON k.id = l.move_id WHERE l.source_id = m.id AND k.voided_at IS NULL),
                                'back_off', (SELECT coalesce(sum(l.off), 0) FROM public.wholesale_lines l JOIN public.wholesale_moves k ON k.id = l.move_id WHERE l.source_id = m.id AND k.voided_at IS NULL))), '[]'::jsonb)
                        FROM public.wholesale_moves m
                       WHERE m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id AND m.kind = 'list' AND m.voided_at IS NULL AND m.off > 0),
        'specials', (SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', x.product_id, 'variant_id', x.variant_id, 'price', x.price)), '[]'::jsonb)
                       FROM public.wholesale_specials(p_tenant_id, p_shop_id) x));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_account(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_account(uuid, uuid, integer) TO authenticated, service_role;

-- The lists page: everything being packed or on the road, and the last ones that arrived.
CREATE OR REPLACE FUNCTION public.wholesale_lists(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    RETURN (
        WITH shown AS (
            SELECT m.* FROM public.wholesale_moves m
             WHERE m.tenant_id = p_tenant_id AND m.kind = 'list' AND m.voided_at IS NULL AND m.stage <> 'done'
            UNION ALL
            (SELECT m.* FROM public.wholesale_moves m
              WHERE m.tenant_id = p_tenant_id AND m.kind = 'list' AND m.voided_at IS NULL AND m.stage = 'done'
              ORDER BY m.day DESC, m.seq DESC LIMIT 60)
        ), goods AS (
            SELECT l.move_id, jsonb_agg(jsonb_build_object(
                       'product_id', l.product_id, 'variant_id', l.variant_id, 'name', l.name,
                       'image', coalesce(v.image_url, p.image_url), 'qty', l.qty, 'price', l.price) ORDER BY l.id) AS lines
              FROM public.wholesale_lines l
              JOIN shown n ON n.id = l.move_id
              LEFT JOIN public.products p ON p.id = l.product_id
              LEFT JOIN public.product_variants v ON v.id = l.variant_id
             GROUP BY l.move_id
        )
        SELECT jsonb_build_object(
            'today', public.wholesale_today(),
            'done_in_all', (SELECT count(*) FROM public.wholesale_moves m WHERE m.tenant_id = p_tenant_id AND m.kind = 'list' AND m.voided_at IS NULL AND m.stage = 'done'),
            'lists', coalesce(jsonb_agg(jsonb_build_object(
                'id', n.id, 'list_no', n.list_no, 'day', n.day, 'amount', n.amount, 'stage', n.stage, 'cartons', n.cartons, 'carrier', n.carrier, 'rev', n.rev,
                'shop', jsonb_build_object('id', s.id, 'name', s.name, 'city', s.city, 'contact', s.contact, 'phone', s.phone),
                'lines', coalesce(g.lines, '[]'::jsonb)) ORDER BY n.day DESC, n.seq DESC), '[]'::jsonb))
          FROM shown n
          JOIN public.wholesale_shops s ON s.id = n.shop_id
          LEFT JOIN goods g ON g.move_id = n.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_lists(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_lists(uuid) TO authenticated, service_role;

-- One paper: a list, or a receipt with the debts that payment closed. Worked
-- out from the book as it stands, so a correction shows on the next print.
CREATE OR REPLACE FUNCTION public.wholesale_paper(p_tenant_id uuid, p_move_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    m public.wholesale_moves%ROWTYPE;
    v_before  bigint;
    v_paid    bigint := 0;
    v_credits bigint;
    v_closed  jsonb;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO m FROM public.wholesale_moves w WHERE w.id = p_move_id AND w.tenant_id = p_tenant_id AND w.kind IN ('list', 'pay');
    IF NOT FOUND THEN
        RAISE EXCEPTION 'paper not found' USING ERRCODE = 'P0002';
    END IF;

    SELECT coalesce(sum(CASE WHEN x.kind IN ('open', 'list') THEN x.amount ELSE -x.amount END), 0),
           coalesce(sum(x.amount) FILTER (WHERE x.kind IN ('pay', 'back')), 0)
      INTO v_before, v_credits
      FROM public.wholesale_moves x
     WHERE x.tenant_id = p_tenant_id AND x.shop_id = m.shop_id AND x.voided_at IS NULL AND (x.day, x.seq) < (m.day, m.seq);

    IF m.kind = 'list' THEN
        SELECT coalesce(sum(x.amount), 0) INTO v_paid FROM public.wholesale_moves x WHERE x.paid_with = m.id AND x.voided_at IS NULL;
    ELSE
        SELECT coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'list_no', d.list_no, 'paid', d.was - d.now, 'left', d.now) ORDER BY d.day, d.seq), '[]'::jsonb)
          INTO v_closed
          FROM (SELECT c.kind, c.list_no, c.day, c.seq,
                       greatest(0, least(c.amount, c.debts - v_credits)) AS was,
                       greatest(0, least(c.amount, c.debts - v_credits - m.amount)) AS now
                  FROM (SELECT x.kind, x.list_no, x.day, x.seq, x.amount, sum(x.amount) OVER (ORDER BY x.day, x.seq) AS debts
                          FROM public.wholesale_moves x
                         WHERE x.tenant_id = p_tenant_id AND x.shop_id = m.shop_id AND x.voided_at IS NULL
                           AND x.kind IN ('open', 'list') AND (x.day, x.seq) < (m.day, m.seq)) c) d
         WHERE d.was > d.now;
    END IF;

    RETURN jsonb_build_object(
        'id', m.id, 'kind', m.kind, 'day', m.day, 'at', m.at, 'amount', m.amount, 'off', m.off, 'note', m.note, 'voided', m.voided_at IS NOT NULL, 'rev', m.rev,
        'list_no', m.list_no, 'due_on', m.due_on, 'stage', m.stage, 'cartons', m.cartons, 'carrier', m.carrier, 'method', m.method,
        'before', v_before, 'paid', v_paid,
        'after', v_before + CASE WHEN m.kind = 'list' THEN m.amount - v_paid ELSE -m.amount END,
        'closed', v_closed,
        'returned', EXISTS (SELECT 1 FROM public.wholesale_lines r JOIN public.wholesale_moves k ON k.id = r.move_id WHERE r.source_id = m.id AND k.voided_at IS NULL),
        'shop', (SELECT jsonb_build_object('id', s.id, 'name', s.name, 'city', s.city, 'contact', s.contact, 'phone', s.phone) FROM public.wholesale_shops s WHERE s.id = m.shop_id),
        'lines', (SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', l.product_id, 'variant_id', l.variant_id, 'name', l.name, 'qty', l.qty, 'price', l.price) ORDER BY l.id), '[]'::jsonb)
                    FROM public.wholesale_lines l WHERE l.move_id = m.id));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_paper(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_paper(uuid, uuid) TO authenticated, service_role;

-- What he can sell by the dozen: every product on the shelf (each of its
-- variants on its own), with the numbers its wholesale price is made from.
CREATE OR REPLACE FUNCTION public.wholesale_goods(p_tenant_id uuid, p_with_sales boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_items jsonb;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;

    WITH items AS (
        SELECT p.id AS product_id, v.id AS variant_id, p.name, p.short_name, v.name AS variant_name,
               coalesce(v.image_url, p.image_url) AS image,
               round(coalesce(v.price, p.website_price, p.price, 0))::integer AS online,
               round(coalesce(nullif(v.cost, 0), nullif(p.cost, 0)))::integer AS cost,
               CASE WHEN v.id IS NULL THEN coalesce(p.stock_quantity, 0) - coalesce(p.reserved_quantity, 0)
                    ELSE coalesce(v.stock_quantity, 0) - coalesce(v.reserved_quantity, 0) END AS free,
               p.created_at, coalesce(v.display_order, 0) AS place
          FROM public.products p
          LEFT JOIN public.product_variants v ON v.product_id = p.id AND v.tenant_id = p_tenant_id
         WHERE p.tenant_id = p_tenant_id
           AND NOT coalesce(p.is_supply, false)
           AND NOT coalesce(p.is_archived, false)
           AND NOT coalesce(p.made_to_order, false)
           AND coalesce(p.product_type, 'physical') = 'physical'
           AND p.sell_unit IS NULL
    ), sold AS (
        -- Pieces the online store and the till sold in the last sixty days.
        SELECT coalesce(lower(nullif(e->>'variant_id', '')), lower(e->>'product_id')) AS ref,
               sum(CASE WHEN e->>'quantity' ~ '^[0-9]+(\.[0-9]+)?$' THEN (e->>'quantity')::numeric ELSE 0 END) AS pieces
          FROM public.orders o
         CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END) e
         WHERE p_with_sales
           AND o.tenant_id = p_tenant_id
           AND o.created_at >= now() - interval '60 days'
           AND o.status IN ('confirmed', 'in_transit', 'delivered', 'completed')
           AND o.deleted_at IS NULL
           AND NOT coalesce(o.is_return, false)
           AND NOT coalesce(o.is_test, false)
           AND o.take_kind IS NULL
         GROUP BY 1
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'product_id', i.product_id, 'variant_id', i.variant_id, 'name', i.name, 'short_name', i.short_name, 'variant_name', i.variant_name,
               'image', i.image, 'online', i.online, 'cost', i.cost, 'free', i.free,
               'price', w.price, 'keep_online', coalesce(w.keep_online, 0),
               'sold_60d', CASE WHEN p_with_sales THEN coalesce(s.pieces, 0)::integer END
           ) ORDER BY i.free > 0 DESC, i.created_at DESC, i.product_id, i.place, i.variant_id), '[]'::jsonb)
      INTO v_items
      FROM items i
      LEFT JOIN public.wholesale_prices w ON w.product_id = i.product_id AND w.variant_id IS NOT DISTINCT FROM i.variant_id
      LEFT JOIN sold s ON s.ref = coalesce(i.variant_id, i.product_id)::text;

    RETURN jsonb_build_object(
        'settings', (SELECT jsonb_build_object('price_percent', x.price_percent, 'big_off', x.big_off, 'bulk_dozens', x.bulk_dozens, 'bulk_off', x.bulk_off)
                       FROM (SELECT coalesce(max(c.price_percent), 50) AS price_percent, coalesce(max(c.big_off), 1000) AS big_off,
                                    coalesce(max(c.bulk_dozens), 3) AS bulk_dozens, coalesce(max(c.bulk_off), 500) AS bulk_off
                               FROM public.wholesale_settings c WHERE c.tenant_id = p_tenant_id) x),
        'items', v_items);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_goods(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_goods(uuid, boolean) TO authenticated, service_role;

-- The accounts page: what came in today, online, at the till and from the
-- shops, and how old every open debt is.
CREATE OR REPLACE FUNCTION public.wholesale_money(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_today date := public.wholesale_today();
    v_from  timestamptz := v_today::timestamp AT TIME ZONE 'Asia/Baghdad';
    v_hours jsonb;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;

    -- The same sales the Finances page counts for a day, less the refunds paid
    -- that day, by the hour they came in.
    WITH taken AS (
        SELECT o.till_session_id AS till, coalesce(o.price, 0) AS amount, coalesce(o.delivered_at, o.completed_at) AS at
          FROM public.orders o
         WHERE o.tenant_id = p_tenant_id AND o.deleted_at IS NULL
           AND NOT coalesce(o.is_return, false) AND NOT coalesce(o.is_test, false) AND o.take_kind IS NULL
           AND o.status IN ('delivered', 'completed')
           AND coalesce(o.delivered_at, o.completed_at) >= v_from
        UNION ALL
        SELECT o.till_session_id, -abs(coalesce(o.price, 0)), o.refund_paid_at
          FROM public.orders o
         WHERE o.tenant_id = p_tenant_id AND o.deleted_at IS NULL
           AND coalesce(o.is_return, false) AND NOT coalesce(o.is_test, false)
           AND o.status = 'refund_delivered' AND o.refund_paid_at >= v_from
    ), by_hour AS (
        SELECT extract(hour FROM at AT TIME ZONE 'Asia/Baghdad')::int AS hour,
               coalesce(sum(amount) FILTER (WHERE till IS NULL), 0) AS online,
               coalesce(sum(amount) FILTER (WHERE till IS NOT NULL), 0) AS till
          FROM taken
         GROUP BY 1
    )
    SELECT coalesce(jsonb_agg(to_jsonb(by_hour) ORDER BY hour), '[]'::jsonb) INTO v_hours FROM by_hour;

    RETURN jsonb_build_object(
        'today', v_today, 'now', now(), 'hours', v_hours,
        'pays', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'shop_id', m.shop_id, 'shop', s.name, 'amount', m.amount, 'method', m.method, 'at', m.at) ORDER BY m.at), '[]'::jsonb)
                   FROM public.wholesale_moves m
                   JOIN public.wholesale_shops s ON s.id = m.shop_id
                  WHERE m.tenant_id = p_tenant_id AND m.kind = 'pay' AND m.voided_at IS NULL AND m.day = v_today),
        'debts', (SELECT coalesce(jsonb_agg(jsonb_build_object('shop_id', b.shop_id, 'shop', s.name, 'day', b.day, 'owed', b.owed) ORDER BY b.day, b.seq), '[]'::jsonb)
                    FROM public.wholesale_book(p_tenant_id, NULL) b
                    JOIN public.wholesale_shops s ON s.id = b.shop_id
                   WHERE b.owed > 0));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_money(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_money(uuid) TO authenticated, service_role;

-- Wholesale on the Finances page, for any days: what was sold to the shops,
-- what it cost, and what they paid. Kept apart from the online numbers.
CREATE OR REPLACE FUNCTION public.wholesale_report(p_tenant_id uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_from IS NULL OR p_to IS NULL OR abs(p_to - p_from) > 731 THEN
        RAISE EXCEPTION 'which days' USING ERRCODE = '22023';
    END IF;
    RETURN (
        WITH moves AS (
            SELECT m.id, m.kind, m.amount, CASE m.kind WHEN 'back' THEN -1 ELSE 1 END AS sign
              FROM public.wholesale_moves m
             WHERE m.tenant_id = p_tenant_id AND m.voided_at IS NULL
               AND m.day BETWEEN least(p_from, p_to) AND greatest(p_from, p_to)
        ), goods AS (
            SELECT coalesce(sum(m.sign * l.qty::bigint * coalesce(l.cost, 0)), 0)::bigint AS cost,
                   coalesce(sum(m.sign * l.qty), 0)::bigint AS pieces,
                   coalesce(sum(m.sign * l.qty) FILTER (WHERE l.cost IS NULL), 0)::bigint AS pieces_without_cost
              FROM moves m
              JOIN public.wholesale_lines l ON l.move_id = m.id
             WHERE m.kind IN ('list', 'back')
        )
        SELECT jsonb_build_object(
            'lists', count(*) FILTER (WHERE m.kind = 'list'),
            'sold', coalesce(sum(m.amount) FILTER (WHERE m.kind = 'list'), 0),
            'returned', coalesce(sum(m.amount) FILTER (WHERE m.kind = 'back'), 0),
            'paid', coalesce(sum(m.amount) FILTER (WHERE m.kind = 'pay'), 0),
            'cost', (SELECT g.cost FROM goods g), 'pieces', (SELECT g.pieces FROM goods g), 'pieces_without_cost', (SELECT g.pieces_without_cost FROM goods g),
            'owed_now', (SELECT coalesce(sum(b.owed), 0)::bigint FROM public.wholesale_book(p_tenant_id, NULL) b))
          FROM moves m);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_report(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_report(uuid, date, date) TO authenticated, service_role;

-- 4. Writing ----------------------------------------------------------------------
-- What a person can meet (not enough pieces, someone else changed it) comes
-- back as {"ok": false, "reason": ...} with nothing written; a broken request raises.

-- Adds a shop, or changes one. open_amount is what it owed before Fermi.
CREATE OR REPLACE FUNCTION public.wholesale_save_shop(p_tenant_id uuid, p_shop jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_id    uuid := (p_shop->>'id')::uuid;
    v_name  text := btrim(coalesce(p_shop->>'name', ''));
    v_level text := coalesce(p_shop->>'level', 'small');
    v_limit bigint := (p_shop->>'debt_limit')::bigint;
    v_open  bigint := (p_shop->>'open_amount')::bigint;
    v_days  integer := coalesce((p_shop->>'open_days')::integer, 0);
    v_owner uuid;
    o       public.wholesale_moves%ROWTYPE;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF v_id IS NULL OR v_name = '' OR v_limit IS NULL OR v_limit < 0 OR v_limit > 100000000000
       OR v_open < 0 OR v_open > 100000000000 OR v_days < 0 OR v_days > 3650 THEN
        RAISE EXCEPTION 'the shop is not complete' USING ERRCODE = '22023';
    END IF;

    SELECT s.tenant_id INTO v_owner FROM public.wholesale_shops s WHERE s.id = v_id FOR UPDATE;
    IF FOUND AND v_owner <> p_tenant_id THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    IF FOUND THEN
        UPDATE public.wholesale_shops
           SET name = v_name, contact = nullif(btrim(p_shop->>'contact'), ''), city = nullif(btrim(p_shop->>'city'), ''),
               area = nullif(btrim(p_shop->>'area'), ''), phone = nullif(p_shop->>'phone', ''), level = v_level,
               debt_limit = v_limit, updated_at = now()
         WHERE id = v_id;
    ELSE
        INSERT INTO public.wholesale_shops (id, tenant_id, name, contact, city, area, phone, level, debt_limit, created_by)
        VALUES (v_id, p_tenant_id, v_name, nullif(btrim(p_shop->>'contact'), ''), nullif(btrim(p_shop->>'city'), ''),
                nullif(btrim(p_shop->>'area'), ''), nullif(p_shop->>'phone', ''), v_level, v_limit, auth.uid());
    END IF;

    -- The old debt: absent = leave it, 0 = there is none.
    IF v_open IS NOT NULL THEN
        SELECT * INTO o FROM public.wholesale_moves m WHERE m.shop_id = v_id AND m.kind = 'open' AND m.voided_at IS NULL FOR UPDATE;
        IF FOUND AND v_open = 0 THEN
            UPDATE public.wholesale_moves SET voided_at = now(), voided_by = auth.uid(), rev = rev + 1, updated_at = now() WHERE id = o.id;
        ELSIF FOUND AND v_open <> o.amount THEN
            UPDATE public.wholesale_moves SET amount = v_open, was_amount = nullif(coalesce(was_amount, amount), v_open), rev = rev + 1, updated_at = now() WHERE id = o.id;
        ELSIF o.id IS NULL AND v_open > 0 THEN
            INSERT INTO public.wholesale_moves (id, tenant_id, shop_id, kind, day, amount, created_by)
            VALUES (gen_random_uuid(), p_tenant_id, v_id, 'open', public.wholesale_today() - v_days, v_open, auth.uid());
        END IF;
    END IF;
    RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_shop(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_shop(uuid, jsonb) TO authenticated, service_role;

-- Small notes on a shop, each with its way back: what it promised, that it was
-- reminded or greeted today, that the two agreed on the number, its price
-- level, and putting it away.
CREATE OR REPLACE FUNCTION public.wholesale_mark_shop(p_tenant_id uuid, p_shop_id uuid, p_what text, p_day date DEFAULT NULL, p_amount bigint DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_today   date := public.wholesale_today();
    v_balance bigint;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    PERFORM 1 FROM public.wholesale_shops s WHERE s.id = p_shop_id AND s.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT coalesce(sum(b.adds), 0) INTO v_balance FROM public.wholesale_book(p_tenant_id, p_shop_id) b;

    CASE p_what
        WHEN 'promise' THEN
            IF p_day IS NULL OR p_day < v_today OR p_day > v_today + 365 OR p_amount IS NULL OR p_amount <= 0 THEN
                RAISE EXCEPTION 'which day and how much' USING ERRCODE = '22023';
            END IF;
            UPDATE public.wholesale_shops SET promise_on = p_day, promise_amount = p_amount, updated_at = now() WHERE id = p_shop_id;
        WHEN 'no_promise' THEN
            UPDATE public.wholesale_shops SET promise_on = NULL, promise_amount = NULL, updated_at = now() WHERE id = p_shop_id;
        WHEN 'reminded' THEN
            UPDATE public.wholesale_shops SET reminded_on = v_today WHERE id = p_shop_id;
        WHEN 'greeted' THEN
            UPDATE public.wholesale_shops SET greeted_on = v_today WHERE id = p_shop_id;
        WHEN 'settled' THEN
            UPDATE public.wholesale_shops
               SET settled_on = v_today, settled_balance = v_balance,
                   settled_seq = (SELECT coalesce(max(m.seq), 0) FROM public.wholesale_moves m WHERE m.shop_id = p_shop_id),
                   updated_at = now()
             WHERE id = p_shop_id;
        WHEN 'small', 'big' THEN
            UPDATE public.wholesale_shops SET level = p_what, updated_at = now() WHERE id = p_shop_id;
        WHEN 'archive' THEN
            -- A shop that owes, or that he owes, stays in sight.
            IF v_balance <> 0 THEN
                RETURN jsonb_build_object('ok', false, 'reason', 'not_clean');
            END IF;
            UPDATE public.wholesale_shops SET archived_at = now(), updated_at = now() WHERE id = p_shop_id;
        WHEN 'bring_back' THEN
            UPDATE public.wholesale_shops SET archived_at = NULL, updated_at = now() WHERE id = p_shop_id;
        ELSE
            RAISE EXCEPTION 'unknown note' USING ERRCODE = '22023';
    END CASE;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_mark_shop(uuid, uuid, text, date, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_mark_shop(uuid, uuid, text, date, bigint) TO authenticated, service_role;

-- Saves a list. New: {id, shop_id, lines, off, note, due_days, carrier, pay}.
-- With rev it changes the list of that id, as long as it has not left and
-- nothing came back from it. The stock, the account and the number move together.
CREATE OR REPLACE FUNCTION public.wholesale_save_list(p_tenant_id uuid, p_list jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_id      uuid := (p_list->>'id')::uuid;
    v_shop_id uuid := (p_list->>'shop_id')::uuid;
    v_rev     integer := (p_list->>'rev')::integer;
    v_days    integer := nullif(coalesce((p_list->>'due_days')::integer, 0), 0);
    v_note    text := nullif(left(btrim(coalesce(p_list->>'note', '')), 200), '');
    v_carrier text := coalesce(p_list->>'carrier', 'driver');
    v_pay     jsonb := nullif(p_list->'pay', 'null'::jsonb);
    v_asked   integer;
    v_lines   jsonb;
    v_gross   bigint;
    v_pieces  integer;
    v_off     bigint;
    v_changes jsonb;
    v_short   jsonb;
    v_no      integer;
    s         public.wholesale_shops%ROWTYPE;
    m         public.wholesale_moves%ROWTYPE;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF v_id IS NULL OR v_shop_id IS NULL OR jsonb_typeof(p_list->'lines') IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_list->'lines') NOT BETWEEN 1 AND 300 OR v_days NOT BETWEEN 1 AND 365 THEN
        RAISE EXCEPTION 'the list is not complete' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO s FROM public.wholesale_shops w WHERE w.id = v_shop_id AND w.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO m FROM public.wholesale_moves w WHERE w.id = v_id FOR UPDATE;
    IF FOUND AND (m.tenant_id <> p_tenant_id OR m.shop_id <> v_shop_id OR m.kind <> 'list') THEN
        RAISE EXCEPTION 'list not found' USING ERRCODE = 'P0002';
    END IF;
    IF m.id IS NOT NULL AND v_rev IS NULL THEN
        -- The same list sent twice: it is already written.
        RETURN jsonb_build_object('ok', true, 'id', m.id, 'list_no', m.list_no, 'rev', m.rev);
    END IF;
    IF v_rev IS NOT NULL THEN
        IF m.id IS NULL THEN
            RAISE EXCEPTION 'list not found' USING ERRCODE = 'P0002';
        END IF;
        IF m.voided_at IS NOT NULL OR m.rev <> v_rev THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'changed');
        END IF;
        IF m.stage <> 'pack' THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'left');
        END IF;
        IF EXISTS (SELECT 1 FROM public.wholesale_lines r JOIN public.wholesale_moves k ON k.id = r.move_id WHERE r.source_id = m.id AND k.voided_at IS NULL) THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'returned');
        END IF;
    END IF;

    -- The lines as they will be written: the name and the cost come from the
    -- shop's own products, never from the request. A piece that was already on
    -- the list keeps the cost it had, and a hand price it kept stays kept.
    SELECT count(*),
           jsonb_agg(jsonb_build_object('place', a.place, 'product_id', p.id, 'variant_id', v.id,
                                        'name', p.name || coalesce(' · ' || v.name, ''), 'qty', a.qty, 'price', a.price,
                                        'cost', coalesce(old.cost, round(coalesce(nullif(v.cost, 0), nullif(p.cost, 0)))),
                                        'keep', coalesce(a.keep, old.keep), 'keep_seq', CASE WHEN a.keep IS NULL THEN old.keep_seq ELSE nextval('public.wholesale_seq') END)
                     ORDER BY a.place) FILTER (WHERE p.id IS NOT NULL AND (a.variant_id IS NULL) = (v.id IS NULL)),
           sum(a.qty::bigint * a.price), sum(a.qty)
      INTO v_asked, v_lines, v_gross, v_pieces
      FROM (SELECT (e.x->>'product_id')::uuid AS product_id, nullif(e.x->>'variant_id', '')::uuid AS variant_id,
                   (e.x->>'qty')::integer AS qty, (e.x->>'price')::integer AS price, nullif(e.x->>'keep', '') AS keep, e.place
              FROM jsonb_array_elements(p_list->'lines') WITH ORDINALITY e(x, place)) a
      LEFT JOIN public.products p ON p.id = a.product_id AND p.tenant_id = p_tenant_id
      LEFT JOIN public.product_variants v ON v.id = a.variant_id AND v.product_id = p.id AND v.tenant_id = p_tenant_id
      LEFT JOIN LATERAL (
            SELECT l.cost, CASE WHEN l.price = a.price THEN l.keep END AS keep, CASE WHEN l.price = a.price THEN l.keep_seq END AS keep_seq
              FROM public.wholesale_lines l
             WHERE l.move_id = m.id AND l.product_id = a.product_id AND l.variant_id IS NOT DISTINCT FROM a.variant_id
             ORDER BY (l.price = a.price) DESC, l.id
             LIMIT 1
           ) old ON true
     WHERE a.qty BETWEEN 1 AND 100000 AND a.price BETWEEN 1 AND 100000000;
    IF v_asked IS DISTINCT FROM jsonb_array_length(p_list->'lines') OR coalesce(jsonb_array_length(v_lines), 0) <> v_asked THEN
        RAISE EXCEPTION 'a line of the list is not right' USING ERRCODE = '22023';
    END IF;
    v_off := least(greatest(coalesce((p_list->>'off')::bigint, 0), 0), v_gross);

    -- Out: the new pieces. Back: the ones the list held until now.
    SELECT jsonb_agg(jsonb_build_object('product_id', x->>'product_id', 'variant_id', x->>'variant_id', 'delta', -(x->>'qty')::integer))
      INTO v_changes FROM jsonb_array_elements(v_lines) x;
    IF m.id IS NOT NULL THEN
        v_changes := v_changes || public.wholesale_goods_of(m.id, 1);
    END IF;
    v_short := public.wholesale_stock_short(p_tenant_id, v_changes);
    IF v_short <> '[]'::jsonb THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'short', 'items', v_short);
    END IF;

    IF m.id IS NULL THEN
        INSERT INTO public.wholesale_settings (tenant_id) VALUES (p_tenant_id) ON CONFLICT (tenant_id) DO NOTHING;
        UPDATE public.wholesale_settings SET last_list_no = last_list_no + 1 WHERE tenant_id = p_tenant_id RETURNING last_list_no INTO v_no;
        INSERT INTO public.wholesale_moves (id, tenant_id, shop_id, kind, day, amount, off, note, list_no, due_on, stage, cartons, carrier, created_by)
        VALUES (v_id, p_tenant_id, v_shop_id, 'list', public.wholesale_today(), v_gross - v_off, v_off, v_note, v_no,
                public.wholesale_today() + v_days, 'pack', least(greatest(1, ceil(v_pieces / 36.0)::integer), 1000), v_carrier, auth.uid())
        RETURNING * INTO m;
        PERFORM public.wholesale_stock_move(p_tenant_id, v_changes, 'wholesale:list', v_id, '#' || v_no || ' · ' || s.name);
    ELSE
        UPDATE public.wholesale_moves
           SET amount = v_gross - v_off, off = v_off, note = v_note, due_on = day + v_days, carrier = v_carrier,
               cartons = least(greatest(1, ceil(v_pieces / 36.0)::integer), 1000), rev = rev + 1, updated_at = now()
         WHERE id = v_id
        RETURNING * INTO m;
        PERFORM public.wholesale_stock_move(p_tenant_id, v_changes, 'wholesale:edit', v_id, '#' || m.list_no || ' · ' || s.name);
        DELETE FROM public.wholesale_lines WHERE move_id = v_id;
    END IF;

    INSERT INTO public.wholesale_lines (tenant_id, move_id, product_id, variant_id, name, qty, price, cost, keep, keep_seq)
    SELECT p_tenant_id, v_id, x.product_id, x.variant_id, x.name, x.qty, x.price, x.cost, x.keep, x.keep_seq
      FROM jsonb_to_recordset(v_lines) x(place integer, product_id uuid, variant_id uuid, name text, qty integer, price integer, cost integer, keep text, keep_seq bigint)
     ORDER BY x.place;

    IF v_pay IS NOT NULL AND v_rev IS NULL THEN
        INSERT INTO public.wholesale_moves (id, tenant_id, shop_id, kind, day, amount, method, paid_with, promise_on, promise_amount, created_by)
        VALUES ((v_pay->>'id')::uuid, p_tenant_id, v_shop_id, 'pay', public.wholesale_today(), (v_pay->>'amount')::bigint, coalesce(v_pay->>'method', 'cash'),
                v_id, s.promise_on, s.promise_amount, auth.uid());
        UPDATE public.wholesale_shops SET promise_on = NULL, promise_amount = NULL WHERE id = v_shop_id AND promise_on IS NOT NULL;
    END IF;
    RETURN jsonb_build_object('ok', true, 'id', v_id, 'list_no', m.list_no, 'rev', m.rev);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_list(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_list(uuid, jsonb) TO authenticated, service_role;

-- Where a list is, how many cartons it is and who takes it. Any step can be taken back.
CREATE OR REPLACE FUNCTION public.wholesale_set_stage(p_tenant_id uuid, p_move_id uuid, p_stage text DEFAULT NULL, p_cartons integer DEFAULT NULL, p_carrier text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_rev integer;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    UPDATE public.wholesale_moves
       SET stage = coalesce(p_stage, stage), cartons = coalesce(p_cartons, cartons), carrier = coalesce(p_carrier, carrier), rev = rev + 1, updated_at = now()
     WHERE id = p_move_id AND tenant_id = p_tenant_id AND kind = 'list' AND voided_at IS NULL
    RETURNING rev INTO v_rev;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    RETURN jsonb_build_object('ok', true, 'rev', v_rev);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_set_stage(uuid, uuid, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_set_stage(uuid, uuid, text, integer, text) TO authenticated, service_role;

-- Money in. It closes the oldest debt first; more than the debt stays the shop's.
CREATE OR REPLACE FUNCTION public.wholesale_save_payment(p_tenant_id uuid, p_id uuid, p_shop_id uuid, p_amount bigint, p_method text DEFAULT 'cash')
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.wholesale_shops%ROWTYPE;
    m public.wholesale_moves%ROWTYPE;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000000000 THEN
        RAISE EXCEPTION 'how much' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO s FROM public.wholesale_shops w WHERE w.id = p_shop_id AND w.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO m FROM public.wholesale_moves w WHERE w.id = p_id;
    IF FOUND THEN
        IF m.tenant_id <> p_tenant_id OR m.shop_id <> p_shop_id OR m.kind <> 'pay' THEN
            RAISE EXCEPTION 'payment not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN jsonb_build_object('ok', true, 'id', m.id, 'rev', m.rev);
    END IF;
    INSERT INTO public.wholesale_moves (id, tenant_id, shop_id, kind, day, amount, method, promise_on, promise_amount, created_by)
    VALUES (p_id, p_tenant_id, p_shop_id, 'pay', public.wholesale_today(), p_amount, coalesce(p_method, 'cash'), s.promise_on, s.promise_amount, auth.uid());
    UPDATE public.wholesale_shops SET promise_on = NULL, promise_amount = NULL WHERE id = p_shop_id AND promise_on IS NOT NULL;
    RETURN jsonb_build_object('ok', true, 'id', p_id, 'rev', 1);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_payment(uuid, uuid, uuid, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_payment(uuid, uuid, uuid, bigint, text) TO authenticated, service_role;

-- The amount was written wrong. The first number stays on the line.
CREATE OR REPLACE FUNCTION public.wholesale_correct_payment(p_tenant_id uuid, p_move_id uuid, p_rev integer, p_amount bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_rev integer;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000000000 THEN
        RAISE EXCEPTION 'how much' USING ERRCODE = '22023';
    END IF;
    UPDATE public.wholesale_moves
       SET amount = p_amount, was_amount = nullif(coalesce(was_amount, amount), p_amount), rev = rev + 1, updated_at = now()
     WHERE id = p_move_id AND tenant_id = p_tenant_id AND kind = 'pay' AND voided_at IS NULL AND rev = p_rev
    RETURNING rev INTO v_rev;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    RETURN jsonb_build_object('ok', true, 'id', p_move_id, 'rev', v_rev);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_correct_payment(uuid, uuid, integer, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_correct_payment(uuid, uuid, integer, bigint) TO authenticated, service_role;

-- The money came from another shop. The line stays here, crossed out, and a new
-- one stands in the other book on the same day.
CREATE OR REPLACE FUNCTION public.wholesale_move_payment(p_tenant_id uuid, p_move_id uuid, p_rev integer, p_new_id uuid, p_to_shop_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    m  public.wholesale_moves%ROWTYPE;
    t  public.wholesale_shops%ROWTYPE;
    n  integer;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO m FROM public.wholesale_moves w WHERE w.id = p_move_id AND w.tenant_id = p_tenant_id AND w.kind = 'pay';
    IF NOT FOUND OR p_new_id IS NULL OR p_to_shop_id IS NULL OR p_to_shop_id = m.shop_id THEN
        RAISE EXCEPTION 'payment not found' USING ERRCODE = 'P0002';
    END IF;
    -- Both books, always in the same order.
    SELECT count(*) INTO n FROM (SELECT 1 FROM public.wholesale_shops s WHERE s.id IN (m.shop_id, p_to_shop_id) AND s.tenant_id = p_tenant_id ORDER BY s.id FOR UPDATE) l;
    IF n <> 2 THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    IF EXISTS (SELECT 1 FROM public.wholesale_moves w WHERE w.id = p_new_id AND w.tenant_id = p_tenant_id AND w.moved_from = p_move_id) THEN
        RETURN jsonb_build_object('ok', true, 'id', p_new_id, 'rev', 1);
    END IF;
    SELECT * INTO m FROM public.wholesale_moves w WHERE w.id = p_move_id FOR UPDATE;
    IF m.voided_at IS NOT NULL OR m.rev <> p_rev THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    SELECT * INTO t FROM public.wholesale_shops s WHERE s.id = p_to_shop_id;

    INSERT INTO public.wholesale_moves (id, tenant_id, shop_id, kind, day, at, amount, method, moved_from, promise_on, promise_amount, created_by)
    VALUES (p_new_id, p_tenant_id, p_to_shop_id, 'pay', m.day, m.at, m.amount, m.method, m.id, t.promise_on, t.promise_amount, auth.uid());
    UPDATE public.wholesale_shops SET promise_on = NULL, promise_amount = NULL WHERE id = p_to_shop_id AND promise_on IS NOT NULL;
    UPDATE public.wholesale_moves SET voided_at = now(), voided_by = auth.uid(), moved_to = p_new_id, rev = rev + 1, updated_at = now() WHERE id = m.id;
    UPDATE public.wholesale_shops SET promise_on = m.promise_on, promise_amount = m.promise_amount
     WHERE id = m.shop_id AND promise_on IS NULL AND m.promise_on IS NOT NULL;
    RETURN jsonb_build_object('ok', true, 'id', p_new_id, 'rev', 1);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_move_payment(uuid, uuid, integer, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_move_payment(uuid, uuid, integer, uuid, uuid) TO authenticated, service_role;

-- The move itself was the mistake: the payment is back where it was, and the
-- line that stood in the other book for a moment is kept but not shown.
CREATE OR REPLACE FUNCTION public.wholesale_unmove_payment(p_tenant_id uuid, p_new_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    n public.wholesale_moves%ROWTYPE;
    o public.wholesale_moves%ROWTYPE;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO n FROM public.wholesale_moves w WHERE w.id = p_new_id AND w.tenant_id = p_tenant_id AND w.moved_from IS NOT NULL;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'payment not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO o FROM public.wholesale_moves w WHERE w.id = n.moved_from;
    PERFORM 1 FROM public.wholesale_shops s WHERE s.id IN (n.shop_id, o.shop_id) ORDER BY s.id FOR UPDATE;
    SELECT * INTO n FROM public.wholesale_moves w WHERE w.id = p_new_id FOR UPDATE;
    IF n.hidden THEN
        RETURN jsonb_build_object('ok', true, 'id', o.id);
    END IF;
    IF n.voided_at IS NOT NULL OR n.rev <> 1 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    UPDATE public.wholesale_moves SET voided_at = now(), voided_by = auth.uid(), hidden = true, rev = rev + 1, updated_at = now() WHERE id = n.id;
    UPDATE public.wholesale_shops SET promise_on = n.promise_on, promise_amount = n.promise_amount
     WHERE id = n.shop_id AND promise_on IS NULL AND n.promise_on IS NOT NULL;
    UPDATE public.wholesale_moves SET voided_at = NULL, voided_by = NULL, moved_to = NULL, rev = rev + 1, updated_at = now() WHERE id = o.id;
    UPDATE public.wholesale_shops SET promise_on = NULL, promise_amount = NULL
     WHERE id = o.shop_id AND promise_on = o.promise_on AND promise_amount = o.promise_amount;
    RETURN jsonb_build_object('ok', true, 'id', o.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_unmove_payment(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_unmove_payment(uuid, uuid) TO authenticated, service_role;

-- Goods that came back: on the shelf again, and off the account at the price
-- of the list they came from, the newest list first.
CREATE OR REPLACE FUNCTION public.wholesale_save_return(p_tenant_id uuid, p_id uuid, p_shop_id uuid, p_lines jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s       public.wholesale_shops%ROWTYPE;
    m       public.wholesale_moves%ROWTYPE;
    v_lines jsonb;
    v_asked bigint;
    v_got   bigint;
    v_gross bigint;
    v_off   bigint := 0;
    v_share bigint;
    r       record;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_id IS NULL OR jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 300 THEN
        RAISE EXCEPTION 'what came back' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO s FROM public.wholesale_shops w WHERE w.id = p_shop_id AND w.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO m FROM public.wholesale_moves w WHERE w.id = p_id;
    IF FOUND THEN
        IF m.tenant_id <> p_tenant_id OR m.shop_id <> p_shop_id OR m.kind <> 'back' THEN
            RAISE EXCEPTION 'return not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN jsonb_build_object('ok', true, 'id', m.id, 'amount', m.amount);
    END IF;

    WITH want AS (
        SELECT (e->>'product_id')::uuid AS product_id, nullif(e->>'variant_id', '')::uuid AS variant_id, sum((e->>'qty')::integer) AS qty
          FROM jsonb_array_elements(p_lines) e
         WHERE (e->>'qty')::integer > 0
         GROUP BY 1, 2
    ), lots AS (
        SELECT t.*, w.qty AS want,
               sum(t.pieces) OVER (PARTITION BY t.product_id, t.variant_id ORDER BY t.day DESC, t.seq DESC, t.price DESC ROWS UNBOUNDED PRECEDING) - t.pieces AS newer
          FROM public.wholesale_lots(p_tenant_id, p_shop_id) t
          JOIN want w ON w.product_id = t.product_id AND w.variant_id IS NOT DISTINCT FROM t.variant_id
    ), taken AS (
        SELECT l.*, least(l.pieces, l.want - l.newer) AS qty FROM lots l WHERE l.want > l.newer
    )
    SELECT (SELECT sum(w.qty) FROM want w), (SELECT sum(k.qty) FROM taken k), (SELECT sum(k.qty * k.price) FROM taken k),
           (SELECT jsonb_agg(jsonb_build_object('source_id', k.source_id, 'product_id', k.product_id, 'variant_id', k.variant_id, 'name', k.name,
                                                'qty', k.qty, 'price', k.price, 'cost', k.cost) ORDER BY k.day DESC, k.seq DESC, k.name, k.price DESC) FROM taken k)
      INTO v_asked, v_got, v_gross, v_lines;
    IF v_asked IS NULL THEN
        RAISE EXCEPTION 'what came back' USING ERRCODE = '22023';
    END IF;
    IF v_got IS DISTINCT FROM v_asked THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'gone');
    END IF;

    INSERT INTO public.wholesale_moves (id, tenant_id, shop_id, kind, day, amount, created_by)
    VALUES (p_id, p_tenant_id, p_shop_id, 'back', public.wholesale_today(), 0, auth.uid());
    INSERT INTO public.wholesale_lines (tenant_id, move_id, product_id, variant_id, name, qty, price, cost, source_id)
    SELECT p_tenant_id, p_id, x.product_id, x.variant_id, x.name, x.qty, x.price, x.cost, x.source_id
      FROM jsonb_to_recordset(v_lines) x(source_id uuid, product_id uuid, variant_id uuid, name text, qty integer, price integer, cost integer);
    FOR r IN SELECT l.source_id, min(l.id) AS first_line, sum(l.qty::bigint * l.price)::bigint AS value FROM public.wholesale_lines l WHERE l.move_id = p_id GROUP BY l.source_id LOOP
        v_share := public.wholesale_discount_share(r.source_id, r.value, p_id);
        UPDATE public.wholesale_lines SET off = v_share WHERE id = r.first_line;
        v_off := v_off + v_share;
    END LOOP;
    UPDATE public.wholesale_moves SET amount = v_gross - v_off, off = v_off WHERE id = p_id;

    PERFORM public.wholesale_stock_short(p_tenant_id, public.wholesale_goods_of(p_id, 1));
    PERFORM public.wholesale_stock_move(p_tenant_id, public.wholesale_goods_of(p_id, 1), 'wholesale:return', p_id, s.name);
    RETURN jsonb_build_object('ok', true, 'id', p_id, 'amount', v_gross - v_off);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_return(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_return(uuid, uuid, uuid, jsonb) TO authenticated, service_role;

-- Takes a move out of the account, or puts it back, with its goods.
CREATE OR REPLACE FUNCTION public.wholesale_void(p_tenant_id uuid, p_move_id uuid, p_void boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    m       public.wholesale_moves%ROWTYPE;
    s       public.wholesale_shops%ROWTYPE;
    v_goods jsonb;
    v_short jsonb;
    v_off   bigint := 0;
    v_share bigint;
    r       record;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO m FROM public.wholesale_moves w WHERE w.id = p_move_id AND w.tenant_id = p_tenant_id AND NOT w.hidden;
    IF NOT FOUND OR p_void IS NULL THEN
        RAISE EXCEPTION 'move not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO s FROM public.wholesale_shops w WHERE w.id = m.shop_id FOR UPDATE;
    SELECT * INTO m FROM public.wholesale_moves w WHERE w.id = p_move_id FOR UPDATE;
    IF (m.voided_at IS NOT NULL) = p_void THEN
        RETURN jsonb_build_object('ok', true, 'id', m.id, 'rev', m.rev);
    END IF;

    IF m.kind = 'list' AND p_void THEN
        IF m.stage <> 'pack' THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'left');
        END IF;
        IF EXISTS (SELECT 1 FROM public.wholesale_lines l JOIN public.wholesale_moves k ON k.id = l.move_id WHERE l.source_id = m.id AND k.voided_at IS NULL) THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'returned');
        END IF;
    ELSIF m.kind = 'pay' AND NOT p_void
          AND EXISTS (SELECT 1 FROM public.wholesale_moves t WHERE t.id IN (m.moved_to, m.moved_from) AND t.voided_at IS NULL) THEN
        -- It stands in the other shop's book: one payment is never counted twice.
        RETURN jsonb_build_object('ok', false, 'reason', 'moved');
    ELSIF m.kind = 'open' AND NOT p_void
          AND EXISTS (SELECT 1 FROM public.wholesale_moves t WHERE t.shop_id = m.shop_id AND t.kind = 'open' AND t.voided_at IS NULL) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    ELSIF m.kind = 'back' AND NOT p_void THEN
        -- Only what the shop still has from those very lists can come back.
        IF EXISTS (
            SELECT 1
              FROM (SELECT l.source_id, l.product_id, l.variant_id, l.price, sum(l.qty) AS qty
                      FROM public.wholesale_lines l WHERE l.move_id = m.id GROUP BY 1, 2, 3, 4) b
              LEFT JOIN public.wholesale_lots(p_tenant_id, m.shop_id) t
                     ON t.source_id = b.source_id AND t.product_id = b.product_id AND t.variant_id IS NOT DISTINCT FROM b.variant_id AND t.price = b.price
             WHERE coalesce(t.pieces, 0) < b.qty
        ) THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'gone');
        END IF;
    END IF;

    IF m.kind IN ('list', 'back') THEN
        v_goods := public.wholesale_goods_of(m.id, CASE WHEN (m.kind = 'list') = p_void THEN 1 ELSE -1 END);
        v_short := public.wholesale_stock_short(p_tenant_id, v_goods);
        IF v_short <> '[]'::jsonb THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'short', 'items', v_short);
        END IF;
        PERFORM public.wholesale_stock_move(p_tenant_id, v_goods, CASE WHEN p_void THEN 'wholesale:void' ELSE 'wholesale:restore' END, m.id,
                                            coalesce('#' || m.list_no || ' · ', '') || s.name);
    END IF;

    IF m.kind = 'back' AND NOT p_void THEN
        -- Its share of the discounts, as they stand now.
        FOR r IN SELECT l.source_id, min(l.id) AS first_line, sum(l.qty::bigint * l.price)::bigint AS value FROM public.wholesale_lines l WHERE l.move_id = m.id GROUP BY l.source_id LOOP
            v_share := public.wholesale_discount_share(r.source_id, r.value, m.id);
            UPDATE public.wholesale_lines SET off = CASE WHEN id = r.first_line THEN v_share ELSE 0 END WHERE move_id = m.id AND source_id = r.source_id;
            v_off := v_off + v_share;
        END LOOP;
        UPDATE public.wholesale_moves
           SET off = v_off, amount = (SELECT sum(l.qty::bigint * l.price) FROM public.wholesale_lines l WHERE l.move_id = m.id) - v_off
         WHERE id = m.id;
    END IF;

    IF m.kind = 'pay' AND m.promise_on IS NOT NULL THEN
        IF p_void THEN
            UPDATE public.wholesale_shops SET promise_on = m.promise_on, promise_amount = m.promise_amount WHERE id = m.shop_id AND promise_on IS NULL;
        ELSE
            UPDATE public.wholesale_shops SET promise_on = NULL, promise_amount = NULL
             WHERE id = m.shop_id AND promise_on = m.promise_on AND promise_amount = m.promise_amount;
        END IF;
    END IF;

    UPDATE public.wholesale_moves
       SET voided_at = CASE WHEN p_void THEN now() END, voided_by = CASE WHEN p_void THEN auth.uid() END,
           moved_to = CASE WHEN p_void THEN moved_to END,
           rev = rev + 1, updated_at = now()
     WHERE id = m.id
    RETURNING * INTO m;
    RETURN jsonb_build_object('ok', true, 'id', m.id, 'rev', m.rev);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_void(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_void(uuid, uuid, boolean) TO authenticated, service_role;

-- The three lines all prices follow, and the products he priced by hand.
-- items: [{product_id, variant_id, price (null = follow the line), keep_online}]
CREATE OR REPLACE FUNCTION public.wholesale_save_prices(p_tenant_id uuid, p_settings jsonb, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_asked integer := coalesce(jsonb_array_length(p_items), 0);
    v_done  integer;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF v_asked > 2000 THEN
        RAISE EXCEPTION 'too many prices at once' USING ERRCODE = '22023';
    END IF;
    IF p_settings IS NOT NULL AND p_settings <> 'null'::jsonb THEN
        INSERT INTO public.wholesale_settings (tenant_id, price_percent, big_off, bulk_dozens, bulk_off, updated_by)
        VALUES (p_tenant_id, (p_settings->>'price_percent')::integer, (p_settings->>'big_off')::integer,
                (p_settings->>'bulk_dozens')::integer, (p_settings->>'bulk_off')::integer, auth.uid())
        ON CONFLICT (tenant_id) DO UPDATE
           SET price_percent = EXCLUDED.price_percent, big_off = EXCLUDED.big_off, bulk_dozens = EXCLUDED.bulk_dozens,
               bulk_off = EXCLUDED.bulk_off, updated_at = now(), updated_by = auth.uid();
    END IF;
    IF v_asked > 0 THEN
        INSERT INTO public.wholesale_prices (tenant_id, product_id, variant_id, price, keep_online, updated_by)
        SELECT p_tenant_id, p.id, v.id, x.price, greatest(coalesce(x.keep_online, 0), 0), auth.uid()
          FROM jsonb_to_recordset(p_items) x(product_id uuid, variant_id uuid, price integer, keep_online integer)
          JOIN public.products p ON p.id = x.product_id AND p.tenant_id = p_tenant_id
          LEFT JOIN public.product_variants v ON v.id = x.variant_id AND v.product_id = p.id AND v.tenant_id = p_tenant_id
         WHERE (x.variant_id IS NULL) = (v.id IS NULL)
         ORDER BY p.id, v.id
        ON CONFLICT ON CONSTRAINT wholesale_prices_one DO UPDATE
           SET price = EXCLUDED.price, keep_online = EXCLUDED.keep_online, updated_at = now(), updated_by = auth.uid();
        GET DIAGNOSTICS v_done = ROW_COUNT;
        IF v_done <> v_asked THEN
            RAISE EXCEPTION 'product not found' USING ERRCODE = 'P0002';
        END IF;
    END IF;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_prices(uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_prices(uuid, jsonb, jsonb) TO authenticated, service_role;

-- A price agreed with one shop, written on its page. NULL = the price of its level again.
CREATE OR REPLACE FUNCTION public.wholesale_set_special(p_tenant_id uuid, p_shop_id uuid, p_product_id uuid, p_variant_id uuid DEFAULT NULL, p_price integer DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    PERFORM 1 FROM public.wholesale_shops s WHERE s.id = p_shop_id AND s.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = p_product_id AND p.tenant_id = p_tenant_id)
       OR (p_variant_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.product_variants v WHERE v.id = p_variant_id AND v.product_id = p_product_id AND v.tenant_id = p_tenant_id)) THEN
        RAISE EXCEPTION 'product not found' USING ERRCODE = 'P0002';
    END IF;
    INSERT INTO public.wholesale_shop_prices (tenant_id, shop_id, product_id, variant_id, price, set_by)
    VALUES (p_tenant_id, p_shop_id, p_product_id, p_variant_id, p_price, auth.uid())
    ON CONFLICT ON CONSTRAINT wholesale_shop_prices_one DO UPDATE
       SET price = EXCLUDED.price, seq = nextval('public.wholesale_seq'), set_by = auth.uid();
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_set_special(uuid, uuid, uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_set_special(uuid, uuid, uuid, uuid, integer) TO authenticated, service_role;

-- 5. The stock pages know wholesale ------------------------------------------------
-- Both functions as they are live, with one thing added: pieces that left on a
-- wholesale list are sold, and pieces that came back from one are not.

CREATE OR REPLACE FUNCTION public.stock_exit_rows(p_tenant_id uuid, p_from timestamptz, p_to timestamptz)
 RETURNS TABLE(at timestamptz, kind text, product_id uuid, variant_id uuid, order_id uuid, pieces integer, who text, note text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH moved AS (
        SELECT g.created_at AS at, g.reason, g.order_id, g.variant_id,
               coalesce(g.product_id, v.product_id) AS product_id,
               -- A piece moved to the opened pile is still in the shop.
               -(g.delta_stock + g.delta_open_box) AS pieces
          FROM public.inventory_ledger g
          LEFT JOIN public.product_variants v ON v.id = g.variant_id
         WHERE g.tenant_id = p_tenant_id
           AND g.created_at >= p_from AND g.created_at < p_to
           AND g.delta_stock + g.delta_open_box <> 0
    ), named AS (
        SELECT m.*,
               CASE
                   WHEN m.reason LIKE 'trigger:FULFILLED:%' OR m.reason LIKE 'trigger:OPEN_BOX:%'
                       THEN CASE WHEN o.take_kind IS NULL THEN 'sold' ELSE 'taken' END
                   WHEN m.reason LIKE 'after_sale:%' OR m.reason LIKE 'wholesale:%' OR m.reason = 'manual:sold' THEN 'sold'
                   WHEN m.reason IN ('manual:damaged', 'return:write_off', 'undo_return:return:write_off') THEN 'broken'
                   WHEN m.reason = 'till_tester:open' THEN 'tester'
                   WHEN m.reason IN ('manual:count', 'till:count', 'manual:open_box_count') THEN 'count'
                   WHEN m.reason IN ('manual:other', 'manual:adjusted') AND m.pieces > 0 THEN 'other'
               END AS kind,
               o.taken_by
          FROM moved m
          LEFT JOIN public.orders o ON o.id = m.order_id
    ), written_off AS (
        -- A sold piece that came back broken after the sale (refund, swap) moves
        -- no stock, so the ledger has no row for it: it was not sold, it broke.
        SELECT s.received_at AS at, k.kind, coalesce(s.product_id, v.product_id) AS product_id, s.variant_id, s.order_id,
               CASE k.kind WHEN 'sold' THEN -s.qty ELSE s.qty END AS pieces, s.received_by, s.inspected_note
          FROM public.after_sale_items s
          LEFT JOIN public.product_variants v ON v.id = s.variant_id
         CROSS JOIN (VALUES ('sold'), ('broken')) k(kind)
         WHERE s.tenant_id = p_tenant_id
           AND s.disposition = 'write_off'
           AND s.received_at >= p_from AND s.received_at < p_to
    ), everything AS (
        SELECT n.at, n.kind, n.product_id, n.variant_id, n.order_id, n.pieces,
               coalesce(n.taken_by, h.who, t.who, r.changed_by) AS who, h.notes AS note
          FROM named n
          -- The stock history and the tester are written in the same transaction,
          -- so they carry the same moment.
          LEFT JOIN LATERAL (
                SELECT nullif(btrim(i.notes), '') AS notes, u.display_name AS who
                  FROM public.inventory_history i
                  LEFT JOIN public.user_profiles u ON u.id::text = i.changed_by
                 WHERE n.kind IN ('broken', 'count', 'other')
                   AND i.product_id = n.product_id AND i.tenant_id = p_tenant_id
                   AND i.created_at = n.at AND i.quantity_change = -n.pieces
                 LIMIT 1
          ) h ON true
          LEFT JOIN LATERAL (
                SELECT u.display_name AS who
                  FROM public.till_testers x
                  LEFT JOIN public.user_profiles u ON u.id = x.opened_by
                 WHERE n.kind = 'tester'
                   AND x.tenant_id = p_tenant_id AND x.product_id = n.product_id
                   AND x.variant_id IS NOT DISTINCT FROM n.variant_id AND x.opened_at = n.at
                 LIMIT 1
          ) t ON true
          LEFT JOIN LATERAL (
                SELECT x.changed_by
                  FROM public.order_status_history x
                 WHERE n.kind = 'broken' AND n.order_id IS NOT NULL
                   AND x.order_id = n.order_id AND x.changed_at = n.at AND x.to_status = 'rejected'
                 -- The status trigger may add its own unnamed row; process_return's carries the reason.
                 ORDER BY (x.notes IS NOT NULL) DESC
                 LIMIT 1
          ) r ON true
         WHERE n.kind IS NOT NULL
        UNION ALL
        SELECT w.at, w.kind, w.product_id, w.variant_id, w.order_id, w.pieces, w.received_by, nullif(btrim(w.inspected_note), '')
          FROM written_off w
    )
    SELECT e.at, e.kind, e.product_id, e.variant_id, e.order_id, e.pieces::integer, e.who, e.note
      FROM everything e
      JOIN public.products p ON p.id = e.product_id AND p.tenant_id = p_tenant_id
     WHERE NOT coalesce(p.is_supply, false);
$function$;
REVOKE ALL ON FUNCTION public.stock_exit_rows(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stock_exit_rows(uuid, timestamptz, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.stock_pulse_rows(p_tenant_id uuid)
 RETURNS TABLE(product_id uuid, variant_id uuid, sold_30d bigint, sold_90d bigint, last_sold_at timestamptz,
               last_in_at timestamptz, shelf_30d numeric, shelf_90d numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_now   timestamptz := now();
    v_from  timestamptz := now() - interval '90 days';
BEGIN
    RETURN QUERY
    WITH items AS (
        -- One row per product, and one more per size it has.
        SELECT p.id AS pid, NULL::uuid AS vid, p.id AS item, p.created_at AS born,
               CASE WHEN s.n > 0 THEN s.available ELSE coalesce(p.stock_quantity, 0) - coalesce(p.reserved_quantity, 0) END AS available,
               coalesce(s.n, 0) > 0 AS has_sizes
          FROM public.products p
          LEFT JOIN LATERAL (
                SELECT count(*) AS n, sum(coalesce(v.stock_quantity, 0) - coalesce(v.reserved_quantity, 0))::integer AS available
                  FROM public.product_variants v
                 WHERE v.product_id = p.id AND v.tenant_id = p_tenant_id
          ) s ON true
         WHERE p.tenant_id = p_tenant_id
           AND NOT coalesce(p.is_supply, false)
           AND NOT coalesce(p.is_archived, false)
        UNION ALL
        SELECT v.product_id, v.id, v.id, coalesce(v.created_at, p.created_at),
               coalesce(v.stock_quantity, 0) - coalesce(v.reserved_quantity, 0), false
          FROM public.product_variants v
          JOIN public.products p ON p.id = v.product_id
         WHERE v.tenant_id = p_tenant_id
           AND p.tenant_id = p_tenant_id
           AND NOT coalesce(p.is_supply, false)
           AND NOT coalesce(p.is_archived, false)
    ), lines AS (
        SELECT lower(e->>'product_id') AS pref, lower(nullif(e->>'variant_id', '')) AS vref,
               greatest(coalesce((e->>'quantity')::numeric, 0), 0) AS qty, o.created_at AS placed
          FROM public.orders o
         CROSS JOIN LATERAL jsonb_array_elements(o.items) e
         WHERE o.tenant_id = p_tenant_id
           AND o.created_at >= v_now - interval '365 days'
           AND o.status IN ('confirmed', 'in_transit', 'delivered', 'completed')
           AND o.deleted_at IS NULL
           AND NOT coalesce(o.is_return, false)
           AND NOT coalesce(o.is_test, false)
           AND NOT coalesce(o.guide_practice, false)
           AND o.take_kind IS NULL
           AND jsonb_typeof(o.items) = 'array'
           AND jsonb_typeof(e) = 'object'
           -- An opened piece sells from its own pile, at its own price.
           AND NOT coalesce((e->>'is_open_box')::boolean, false)
    ), refs AS (
        SELECT l.pref AS ref, l.qty, l.placed FROM lines l WHERE l.qty > 0
        UNION ALL
        SELECT l.vref, l.qty, l.placed FROM lines l WHERE l.qty > 0 AND l.vref IS NOT NULL
        UNION ALL
        -- Sold outside Fermi and taken off the stock by hand, or sold on a
        -- wholesale list. A list changed, cancelled or returned counts back.
        SELECT x.ref, -g.delta_stock, g.created_at
          FROM public.inventory_ledger g
          LEFT JOIN public.product_variants v ON v.id = g.variant_id
         CROSS JOIN LATERAL (VALUES (coalesce(g.product_id, v.product_id)::text), (g.variant_id::text)) x(ref)
         WHERE g.tenant_id = p_tenant_id
           AND (g.reason = 'manual:sold' AND g.delta_stock < 0 OR g.reason LIKE 'wholesale:%')
           AND g.created_at >= v_now - interval '365 days'
           AND x.ref IS NOT NULL
    ), sold AS (
        SELECT r.ref,
               greatest(coalesce(round(sum(r.qty) FILTER (WHERE r.placed >= v_now - interval '30 days')), 0), 0)::bigint AS d30,
               greatest(coalesce(round(sum(r.qty) FILTER (WHERE r.placed >= v_from)), 0), 0)::bigint AS d90,
               max(r.placed) FILTER (WHERE r.qty > 0) AS last_at
          FROM refs r
         GROUP BY r.ref
    ), ledger AS (
        SELECT coalesce(g.product_id, v.product_id) AS pid, g.variant_id AS vid, g.created_at AS at, g.delta_stock - g.delta_reserved AS delta
          FROM public.inventory_ledger g
          LEFT JOIN public.product_variants v ON v.id = g.variant_id
         WHERE g.tenant_id = p_tenant_id
           AND g.created_at >= v_from
           AND g.delta_stock <> g.delta_reserved
    ), moves AS (
        SELECT i.item, l.at, sum(l.delta)::integer AS delta
          FROM ledger l
          JOIN items i ON i.item = l.pid AND i.has_sizes = (l.vid IS NOT NULL)
         GROUP BY i.item, l.at
        UNION ALL
        SELECT l.vid, l.at, sum(l.delta)::integer
          FROM ledger l
          JOIN items i ON i.item = l.vid
         GROUP BY l.vid, l.at
    ), points AS (
        -- Every moment the stock moved or an order came, and where the window starts.
        SELECT x.item, x.at, sum(x.delta)::integer AS delta, bool_or(x.ordered) AS ordered
          FROM (
                SELECT m.item, m.at, m.delta, false AS ordered FROM moves m
                UNION ALL
                SELECT i.item, greatest(v_from, i.born), 0, false FROM items i
                UNION ALL
                SELECT i.item, r.placed, 0, true FROM refs r JOIN items i ON i.item::text = r.ref WHERE r.qty > 0 AND r.placed >= greatest(v_from, i.born)
               ) x
         GROUP BY x.item, x.at
    ), levels AS (
        -- Was there something free to sell from this moment until the next one?
        SELECT pt.item, pt.at, pt.ordered,
               lead(pt.at, 1, v_now) OVER (PARTITION BY pt.item ORDER BY pt.at) AS until,
               i.available - coalesce(sum(pt.delta) OVER (PARTITION BY pt.item ORDER BY pt.at DESC
                                        ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) > 0 AS there
          FROM points pt
          JOIN items i ON i.item = pt.item
    ), runs AS (
        -- One number for each unbroken time with stock, or without.
        SELECT l.*, count(*) FILTER (WHERE l.there IS DISTINCT FROM l.before) OVER (PARTITION BY l.item ORDER BY l.at) AS run
          FROM (SELECT lv.*, lag(lv.there) OVER (PARTITION BY lv.item ORDER BY lv.at) AS before FROM levels lv) l
    ), sellable AS (
        SELECT r.item, r.at,
               CASE WHEN r.there THEN r.until
                    -- Without stock: for sale up to the last order. The one that took the last piece starts the run.
                    ELSE least(r.until, coalesce(max(r.at) FILTER (WHERE r.ordered) OVER (PARTITION BY r.item, r.run), r.at)) END AS until
          FROM runs r
    ), shelf AS (
        SELECT sl.item,
               sum(extract(epoch FROM greatest(sl.until - greatest(sl.at, v_now - interval '30 days'), interval '0')) / 86400) AS d30,
               sum(extract(epoch FROM greatest(sl.until - sl.at, interval '0')) / 86400) AS d90
          FROM sellable sl
         GROUP BY sl.item
    ), came AS MATERIALIZED (
        -- Read once: written inline, the whole ledger was read again for every row.
        SELECT coalesce(g.product_id, v.product_id) AS pid, g.variant_id AS vid, max(g.created_at) AS at
          FROM public.inventory_ledger g
          LEFT JOIN public.product_variants v ON v.id = g.variant_id
         WHERE g.tenant_id = p_tenant_id AND g.reason = 'manual:received' AND g.delta_stock > 0
         GROUP BY 1, 2
    )
    SELECT i.pid, i.vid,
           coalesce(s.d30, 0), coalesce(s.d90, 0), s.last_at,
           (SELECT max(c.at) FROM came c WHERE c.pid = i.pid AND (i.vid IS NULL OR c.vid = i.vid)),
           round(coalesce(h.d30, 0), 1), round(coalesce(h.d90, 0), 1)
      FROM items i
      LEFT JOIN sold s ON s.ref = i.item::text
      LEFT JOIN shelf h ON h.item = i.item
     ORDER BY i.pid, i.vid NULLS FIRST;
END;
$function$;

REVOKE ALL ON FUNCTION public.stock_pulse_rows(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stock_pulse_rows(uuid) TO service_role;
