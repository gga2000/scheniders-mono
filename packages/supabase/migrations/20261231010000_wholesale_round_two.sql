-- Wholesale («الجملة»), round two: each shop's own link, goods on trial
-- (تصريف), and prices that move with the dollar.
--
-- Added to the book of round one:
--   * goods on trial leave the shelf but owe nothing. On a visit the merchant
--     counts what is still there; what is gone was sold, and only that is owed.
--     A count is one thing: what was sold and what he took back with him are
--     crossed out, and brought back, together, the newest count first;
--   * a shop can open its own page from a link nobody can guess. It sees its
--     prices, its account and its lists, never a cost, and it can send a list
--     and say whether the number is right. Nothing it sends touches the stock
--     or the account until the merchant accepts it;
--   * a price is kept with the dollar it was written at. Today's rate moves it,
--     so a rate taken back gives every price back exactly. Lists, debts, goods
--     on trial and prices agreed with one shop never move.
--
-- The storefront's functions (wholesale_link_*) are for the store's own server
-- only: the link's code is the shop's key and is checked on every call.

SET LOCAL lock_timeout = '4s';

-- 1. Tables -----------------------------------------------------------------------

ALTER TABLE public.wholesale_moves DROP CONSTRAINT wholesale_moves_kind_check;
ALTER TABLE public.wholesale_moves DROP CONSTRAINT wholesale_moves_list;
ALTER TABLE public.wholesale_moves
    -- One count: what was sold («sold») and what went back to the shelf («tback»).
    ADD COLUMN count_id uuid,
    ADD CONSTRAINT wholesale_moves_kind_check CHECK (kind IN ('open', 'list', 'pay', 'back', 'trial', 'sold', 'tback')),
    ADD CONSTRAINT wholesale_moves_list CHECK ((kind IN ('list', 'trial')) = (list_no IS NOT NULL) AND (kind IN ('list', 'trial')) = (stage IS NOT NULL)),
    ADD CONSTRAINT wholesale_moves_count CHECK ((kind IN ('sold', 'tback')) = (count_id IS NOT NULL));
CREATE INDEX wholesale_moves_count_id ON public.wholesale_moves (count_id) WHERE count_id IS NOT NULL;

ALTER TABLE public.wholesale_shops
    -- The shop's key to its own page: 96 random bits. NULL = it has no link.
    -- Closed, the same key opens nothing until he opens it again.
    ADD COLUMN link_code      text UNIQUE CHECK (link_code ~ '^[0-9a-f]{24}$'),
    ADD COLUMN link_closed_at timestamptz,
    ADD COLUMN link_sent_on   date,
    ADD COLUMN link_seen_at   timestamptz,
    -- Who said the number is right, and whether the shop says it is not.
    ADD COLUMN settled_by     text CHECK (settled_by IN ('me', 'shop')),
    ADD COLUMN differs_at     timestamptz;
UPDATE public.wholesale_shops SET settled_by = 'me' WHERE settled_on IS NOT NULL;

-- Goods on trial: which product or variant it was, also after it is deleted, so
-- what stands at a shop is never lost from sight.
ALTER TABLE public.wholesale_lines ADD COLUMN item_ref uuid;

-- The dollar a hand price was written at. NULL = before the rate was first written.
ALTER TABLE public.wholesale_prices ADD COLUMN at_rate integer CHECK (at_rate > 0);

ALTER TABLE public.wholesale_settings
    -- What one dollar costs today, and the one the prices use: they part ways
    -- when he turns the following off.
    ADD COLUMN usd_rate     integer CHECK (usd_rate BETWEEN 100 AND 100000),
    ADD COLUMN usd_at       timestamptz,
    ADD COLUMN price_rate   integer CHECK (price_rate BETWEEN 100 AND 100000),
    -- The dollar the percent was written at.
    ADD COLUMN percent_rate integer CHECK (percent_rate BETWEEN 100 AND 100000),
    ADD COLUMN usd_follow   boolean NOT NULL DEFAULT true,
    ADD COLUMN usd_costs    boolean NOT NULL DEFAULT true;

-- Every rate he wrote, with what stood before it, so the last one can be taken back.
CREATE TABLE public.wholesale_rates (
    id         uuid PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    seq        bigint NOT NULL DEFAULT nextval('public.wholesale_seq'),
    at         timestamptz NOT NULL DEFAULT now(),
    rate       integer NOT NULL,
    -- The six dollar settings as they were.
    before     jsonb NOT NULL,
    -- [{product_id, variant_id, from, to}]
    costs      jsonb NOT NULL DEFAULT '[]'::jsonb,
    undone_at  timestamptz,
    created_by uuid
);
CREATE INDEX wholesale_rates_tenant ON public.wholesale_rates (tenant_id, seq);

-- Lists the shops sent from their links. Nothing of them is in the book until
-- the merchant accepts one: then it becomes a list (move_id).
CREATE TABLE public.wholesale_asks (
    id         uuid PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    shop_id    uuid NOT NULL REFERENCES public.wholesale_shops(id) ON DELETE CASCADE,
    at         timestamptz NOT NULL DEFAULT now(),
    status     text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'accepted', 'declined', 'dropped')),
    -- [{product_id, variant_id, name, qty, price}] with the prices of that moment.
    lines      jsonb NOT NULL,
    note       text CHECK (char_length(note) <= 200),
    move_id    uuid REFERENCES public.wholesale_moves(id) ON DELETE SET NULL,
    decided_at timestamptz,
    decided_by uuid
);
CREATE INDEX wholesale_asks_waiting ON public.wholesale_asks (tenant_id, at) WHERE status = 'waiting';
CREATE INDEX wholesale_asks_shop ON public.wholesale_asks (shop_id, at);
CREATE INDEX wholesale_asks_move ON public.wholesale_asks (move_id) WHERE move_id IS NOT NULL;

ALTER TABLE public.wholesale_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_asks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wholesale_rates FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_asks FROM PUBLIC, anon, authenticated;

-- 2. Parts the functions share (not callable by members) -----------------------------

-- What a move adds to the account: a list and goods sold from a trial add,
-- money and returns take, goods on trial do neither.
CREATE OR REPLACE FUNCTION public.wholesale_adds(p_kind text, p_amount bigint)
 RETURNS bigint
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT CASE WHEN p_kind IN ('open', 'list', 'sold') THEN p_amount WHEN p_kind IN ('pay', 'back') THEN -p_amount ELSE 0 END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_adds(text, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_adds(text, bigint) TO service_role;

-- The price rules of a merchant, whether he ever wrote them or not.
CREATE OR REPLACE FUNCTION public.wholesale_rules(p_tenant_id uuid)
 RETURNS public.wholesale_settings
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    c public.wholesale_settings%ROWTYPE;
BEGIN
    SELECT * INTO c FROM public.wholesale_settings w WHERE w.tenant_id = p_tenant_id;
    IF NOT FOUND THEN
        c.tenant_id := p_tenant_id;
        c.price_percent := 50;
        c.big_off := 1000;
        c.bulk_dozens := 3;
        c.bulk_off := 500;
        c.usd_follow := true;
        c.usd_costs := true;
    END IF;
    RETURN c;
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_rules(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_rules(uuid) TO service_role;

-- The price of a piece for a plain shop: the hand price, or the percent of the
-- online price, moved by the dollar since it was written. A moved price stops
-- at the online price; one that follows the percent never goes under the cost.
-- The same rule as shopPrice() in packages/shared/src/wholesale.ts.
CREATE OR REPLACE FUNCTION public.wholesale_plain_price(p_online integer, p_cost integer, p_price integer, p_at_rate integer, p_rules public.wholesale_settings)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT CASE WHEN p_price IS NOT NULL AND x.unmoved THEN p_price
                ELSE greatest(CASE WHEN x.unmoved THEN x.base ELSE least(greatest(p_online, x.base), round(x.raw * p_rules.price_rate / x.anchor / 250) * 250) END,
                              CASE WHEN p_price IS NULL THEN ceil(coalesce(p_cost, 0) / 250.0) * 250 ELSE 0 END, 250) END::integer
      FROM (SELECT r.raw, r.anchor, coalesce(p_price, round(r.raw / 250) * 250) AS base,
                   r.anchor IS NULL OR p_rules.price_rate IS NULL OR r.anchor = p_rules.price_rate AS unmoved
              FROM (SELECT coalesce(p_price::numeric, p_online::numeric * p_rules.price_percent / 100) AS raw,
                           CASE WHEN p_price IS NULL THEN p_rules.percent_rate ELSE p_at_rate END AS anchor) r) x;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_plain_price(integer, integer, integer, integer, public.wholesale_settings) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_plain_price(integer, integer, integer, integer, public.wholesale_settings) TO service_role;

-- The price of a piece on a list: agreed with the shop, else its level's, less
-- what the quantity earns, never under the cost. As priceFor() in the app.
CREATE OR REPLACE FUNCTION public.wholesale_price_for(p_plain integer, p_cost integer, p_special integer, p_level text, p_pieces integer, p_rules public.wholesale_settings)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT CASE WHEN p_special IS NOT NULL THEN p_special
                WHEN o.off = 0 THEN p_plain
                ELSE greatest(least(p_plain, greatest(coalesce(p_cost, 0), 250)), p_plain - o.off) END
      FROM (SELECT CASE WHEN p_level = 'big' THEN p_rules.big_off ELSE 0 END
                 + CASE WHEN p_rules.bulk_off > 0 AND p_pieces >= p_rules.bulk_dozens * 12 THEN p_rules.bulk_off ELSE 0 END AS off) o;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_price_for(integer, integer, integer, text, integer, public.wholesale_settings) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_price_for(integer, integer, integer, text, integer, public.wholesale_settings) TO service_role;

-- What can be sold by the dozen: every product on the shelf, each of its
-- variants on its own. `price` is what a plain shop pays today.
CREATE OR REPLACE FUNCTION public.wholesale_items(p_tenant_id uuid)
 RETURNS TABLE(product_id uuid, variant_id uuid, name text, short_name text, variant_name text, image text, online integer, cost integer,
               free integer, keep_online integer, hand integer, at_rate integer, price integer, created_at timestamptz, place integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT i.product_id, i.variant_id, i.name, i.short_name, i.variant_name, i.image, i.online, i.cost, i.free,
           coalesce(w.keep_online, 0), w.price, w.at_rate, public.wholesale_plain_price(i.online, i.cost, w.price, w.at_rate, c), i.created_at, i.place
      FROM public.wholesale_rules(p_tenant_id) c
     CROSS JOIN (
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
     ) i
      LEFT JOIN public.wholesale_prices w ON w.product_id = i.product_id AND w.variant_id IS NOT DISTINCT FROM i.variant_id;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_items(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_items(uuid) TO service_role;

-- What stands at the shops on trial: sent, less what was counted as sold or
-- taken back. The name and the price are those of the newest trial list it was
-- on. A product deleted since then is still there, without its product_id.
CREATE OR REPLACE FUNCTION public.wholesale_trial(p_tenant_id uuid, p_shop_id uuid)
 RETURNS TABLE(shop_id uuid, item_ref uuid, product_id uuid, variant_id uuid, name text, price integer, cost integer, pieces integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT m.shop_id, l.item_ref,
           (array_agg(l.product_id ORDER BY m.seq DESC, l.id DESC) FILTER (WHERE m.kind = 'trial'))[1],
           (array_agg(l.variant_id ORDER BY m.seq DESC, l.id DESC) FILTER (WHERE m.kind = 'trial'))[1],
           (array_agg(l.name ORDER BY m.seq DESC, l.id DESC) FILTER (WHERE m.kind = 'trial'))[1],
           (array_agg(l.price ORDER BY m.seq DESC, l.id DESC) FILTER (WHERE m.kind = 'trial'))[1],
           (array_agg(l.cost ORDER BY m.seq DESC, l.id DESC) FILTER (WHERE m.kind = 'trial'))[1],
           sum(CASE m.kind WHEN 'trial' THEN l.qty ELSE -l.qty END)::integer
      FROM public.wholesale_moves m
      JOIN public.wholesale_lines l ON l.move_id = m.id
     WHERE m.tenant_id = p_tenant_id AND (p_shop_id IS NULL OR m.shop_id = p_shop_id)
       AND m.kind IN ('trial', 'sold', 'tback') AND m.voided_at IS NULL
     GROUP BY m.shop_id, l.item_ref
    HAVING sum(CASE m.kind WHEN 'trial' THEN l.qty ELSE -l.qty END) > 0;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_trial(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_trial(uuid, uuid) TO service_role;

-- Since when nobody counted the goods on trial at a shop: the last count, or
-- the day they came if the count before that left nothing there.
CREATE OR REPLACE FUNCTION public.wholesale_trial_since(p_tenant_id uuid, p_shop_id uuid)
 RETURNS TABLE(shop_id uuid, since date, counted boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH moves AS (
        SELECT m.shop_id, m.kind, m.day, m.seq, (SELECT coalesce(sum(l.qty), 0) FROM public.wholesale_lines l WHERE l.move_id = m.id) AS qty
          FROM public.wholesale_moves m
         WHERE m.tenant_id = p_tenant_id AND (p_shop_id IS NULL OR m.shop_id = p_shop_id)
           AND m.kind IN ('trial', 'sold', 'tback') AND m.voided_at IS NULL
    ), counts AS (
        SELECT v.shop_id, max(v.seq) AS seq, max(v.day) AS day FROM moves v WHERE v.kind <> 'trial' GROUP BY v.shop_id
    ), per AS (
        SELECT v.shop_id, c.day AS count_day,
               coalesce(sum(CASE v.kind WHEN 'trial' THEN v.qty ELSE -v.qty END) FILTER (WHERE v.seq <= c.seq), 0) AS left_then,
               min(v.day) FILTER (WHERE v.kind = 'trial' AND (c.seq IS NULL OR v.seq > c.seq)) AS came
          FROM moves v
          LEFT JOIN counts c ON c.shop_id = v.shop_id
         GROUP BY v.shop_id, c.day
    )
    SELECT p.shop_id, CASE WHEN p.count_day IS NOT NULL AND p.left_then > 0 THEN p.count_day ELSE coalesce(p.came, p.count_day) END,
           p.count_day IS NOT NULL AND p.left_then > 0
      FROM per p;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_trial_since(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_trial_since(uuid, uuid) TO service_role;

-- Goods of this trial list were counted after it was sent, or goods of this count
-- were counted again: the newer count has to go before this can change.
CREATE OR REPLACE FUNCTION public.wholesale_counted_after(p_move_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (
        SELECT 1
          FROM public.wholesale_moves m
          JOIN public.wholesale_moves g ON g.id = m.id OR g.count_id = m.count_id
          JOIN public.wholesale_lines l ON l.move_id = g.id
          JOIN public.wholesale_moves c ON c.tenant_id = m.tenant_id AND c.shop_id = m.shop_id AND c.kind IN ('sold', 'tback')
                                       AND c.voided_at IS NULL AND c.seq > m.seq AND c.count_id IS DISTINCT FROM m.count_id
          JOIN public.wholesale_lines k ON k.move_id = c.id AND k.item_ref = l.item_ref
         WHERE m.id = p_move_id AND m.kind IN ('trial', 'sold', 'tback'));
$function$;
REVOKE ALL ON FUNCTION public.wholesale_counted_after(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_counted_after(uuid) TO service_role;

-- Lists sent from the links and still waiting, of one shop or of all.
CREATE OR REPLACE FUNCTION public.wholesale_waiting_asks(p_tenant_id uuid, p_shop_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', a.id, 'at', a.at, 'day', (a.at AT TIME ZONE 'Asia/Baghdad')::date, 'note', a.note,
               'shop', jsonb_build_object('id', s.id, 'name', s.name, 'city', s.city, 'contact', s.contact, 'phone', s.phone),
               'lines', (SELECT coalesce(jsonb_agg(x.line || jsonb_build_object('image', coalesce(v.image_url, p.image_url)) ORDER BY x.place), '[]'::jsonb)
                           FROM jsonb_array_elements(a.lines) WITH ORDINALITY x(line, place)
                           LEFT JOIN public.products p ON p.id = (x.line->>'product_id')::uuid AND p.tenant_id = p_tenant_id
                           LEFT JOIN public.product_variants v ON v.id = (x.line->>'variant_id')::uuid AND v.tenant_id = p_tenant_id)
           ) ORDER BY a.at), '[]'::jsonb)
      FROM public.wholesale_asks a
      JOIN public.wholesale_shops s ON s.id = a.shop_id
     WHERE a.tenant_id = p_tenant_id AND a.status = 'waiting' AND (p_shop_id IS NULL OR a.shop_id = p_shop_id);
$function$;
REVOKE ALL ON FUNCTION public.wholesale_waiting_asks(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_waiting_asks(uuid, uuid) TO service_role;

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
               public.wholesale_adds(m.kind, m.amount) AS adds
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

-- What a shop still has from each list, and from the goods on trial it sold,
-- piece by piece and price by price: taken on it, less what came back to it.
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
           AND m.kind IN ('list', 'sold') AND m.voided_at IS NULL AND l.product_id IS NOT NULL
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
                     WHERE m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id AND m.kind IN ('list', 'trial')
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

-- Moves the pieces, with a line in both stock books. Call after wholesale_stock_short.
-- Goods on trial change place, they are not sold yet.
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
        VALUES (r.product_id, p_tenant_id, CASE WHEN p_reason LIKE 'wholesale\_trial:%' THEN 'adjusted' WHEN r.delta < 0 THEN 'sold' ELSE 'returned' END, r.delta, v_after - r.delta, v_after, p_move_id::text, p_note, auth.uid()::text);
        INSERT INTO public.inventory_ledger (tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
        VALUES (p_tenant_id, r.product_id, r.variant_id, NULL, 0, r.delta, 0, p_reason);
    END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_stock_move(uuid, jsonb, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_stock_move(uuid, jsonb, text, uuid, text) TO service_role;

-- 3. The functions of round one, with goods on trial, the links and the dollar --------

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
               max(b.day) FILTER (WHERE b.kind IN ('list', 'trial')) AS last_list
          FROM book b
         GROUP BY b.shop_id
    ), visits AS (
        -- How often the shop usually buys: its last six days with a list.
        SELECT d.shop_id, count(*) AS n, max(d.day) - min(d.day) AS span
          FROM (SELECT x.shop_id, x.day, row_number() OVER (PARTITION BY x.shop_id ORDER BY x.day DESC) AS k
                  FROM (SELECT DISTINCT b.shop_id, b.day FROM book b WHERE b.kind IN ('list', 'trial')) x) d
         WHERE d.k <= 6
         GROUP BY d.shop_id
    ), hills AS (
        SELECT h.shop_id, jsonb_agg(h.balance ORDER BY h.day, h.seq) AS points
          FROM (SELECT b.shop_id, b.day, b.seq, b.balance, row_number() OVER (PARTITION BY b.shop_id ORDER BY b.day DESC, b.seq DESC) AS k FROM book b WHERE b.adds <> 0) h
         WHERE h.k <= 7
         GROUP BY h.shop_id
    ), trial AS (
        SELECT t.shop_id, sum(t.pieces)::integer AS pieces, sum(t.pieces::bigint * t.price)::bigint AS value
          FROM public.wholesale_trial(p_tenant_id, NULL) t
         GROUP BY t.shop_id
    ), asked AS (
        SELECT a.shop_id, count(*)::integer AS n FROM public.wholesale_asks a
         WHERE a.tenant_id = p_tenant_id AND a.status = 'waiting' GROUP BY a.shop_id
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'contact', s.contact, 'city', s.city, 'area', s.area, 'phone', s.phone,
               'level', s.level, 'debt_limit', s.debt_limit,
               'balance', coalesce(p.balance, 0), 'late', coalesce(p.late, 0), 'late_since', p.late_since, 'oldest', p.oldest,
               'last_pay', p.last_pay, 'last_list', p.last_list,
               'usual_days', CASE WHEN v.n >= 3 THEN round(v.span::numeric / (v.n - 1))::integer END,
               'promise_on', s.promise_on, 'promise_amount', s.promise_amount,
               'reminded_on', s.reminded_on, 'greeted_on', s.greeted_on,
               'points', coalesce(h.points, '[]'::jsonb),
               'trial_pieces', coalesce(t.pieces, 0), 'trial_value', coalesce(t.value, 0), 'trial_since', c.since,
               'asks', coalesce(k.n, 0), 'differs_on', (s.differs_at AT TIME ZONE 'Asia/Baghdad')::date,
               'link', s.link_code IS NOT NULL AND s.link_closed_at IS NULL, 'link_sent_on', s.link_sent_on
           ) ORDER BY s.created_at, s.id), '[]'::jsonb)
      INTO v_shops
      FROM public.wholesale_shops s
      LEFT JOIN per p ON p.shop_id = s.id
      LEFT JOIN visits v ON v.shop_id = s.id
      LEFT JOIN hills h ON h.shop_id = s.id
      LEFT JOIN trial t ON t.shop_id = s.id
      LEFT JOIN public.wholesale_trial_since(p_tenant_id, NULL) c ON c.shop_id = s.id AND t.pieces > 0
      LEFT JOIN asked k ON k.shop_id = s.id
     WHERE s.tenant_id = p_tenant_id AND s.archived_at IS NULL;

    SELECT jsonb_agg(jsonb_build_object('day', o.day, 'owed', o.owed) ORDER BY o.day)
      INTO v_owed
      FROM (
            SELECT d.day, (SELECT coalesce(sum(greatest(x.balance, 0)), 0)::bigint
                             FROM (SELECT sum(public.wholesale_adds(m.kind, m.amount)) AS balance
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
-- has from every list, its goods on trial, the prices agreed with it, and what
-- it sent from its own page.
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
               'method', n.method, 'paid_with', n.paid_with, 'count_id', n.count_id, 'was_amount', n.was_amount,
               'moved_to', (SELECT jsonb_build_object('shop_id', w.id, 'name', w.name) FROM public.wholesale_moves t JOIN public.wholesale_shops w ON w.id = t.shop_id WHERE t.id = n.moved_to),
               'moved_from', (SELECT jsonb_build_object('shop_id', w.id, 'name', w.name) FROM public.wholesale_moves t JOIN public.wholesale_shops w ON w.id = t.shop_id WHERE t.id = n.moved_from),
               'voided', n.voided_at IS NOT NULL, 'rev', n.rev,
               'balance', b.balance, 'owed', coalesce(b.owed, 0), 'late', coalesce(b.late, false),
               -- Goods came back from it: it cannot be changed or cancelled any more.
               'returned', n.kind IN ('list', 'sold') AND EXISTS (
                    SELECT 1 FROM public.wholesale_lines r JOIN public.wholesale_moves k ON k.id = r.move_id
                     WHERE r.source_id = n.id AND k.voided_at IS NULL),
               -- Its goods on trial were counted since: that count goes first.
               'counted', n.kind IN ('trial', 'sold', 'tback') AND public.wholesale_counted_after(n.id),
               'lines', coalesce(g.lines, '[]'::jsonb)
           ) ORDER BY n.day, n.seq), '[]'::jsonb)
      INTO v_moves
      FROM newest n
      LEFT JOIN book b ON b.move_id = n.id
      LEFT JOIN goods g ON g.move_id = n.id;

    SELECT count(*) FILTER (WHERE NOT m.hidden),
           count(*) FILTER (WHERE m.voided_at IS NULL AND m.seq > s.settled_seq AND public.wholesale_adds(m.kind, m.amount) <> 0)
      INTO v_total, v_after_settled
      FROM public.wholesale_moves m
     WHERE m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id;

    RETURN jsonb_build_object(
        'today', public.wholesale_today(),
        'shop', jsonb_build_object(
            'id', s.id, 'name', s.name, 'contact', s.contact, 'city', s.city, 'area', s.area, 'phone', s.phone,
            'level', s.level, 'debt_limit', s.debt_limit, 'settled_on', s.settled_on, 'settled_balance', s.settled_balance,
            'moves_after_settled', v_after_settled, 'promise_on', s.promise_on, 'promise_amount', s.promise_amount,
            'reminded_on', s.reminded_on, 'greeted_on', s.greeted_on, 'archived', s.archived_at IS NOT NULL,
            'settled_by', s.settled_by, 'differs_on', (s.differs_at AT TIME ZONE 'Asia/Baghdad')::date,
            -- The key to the shop's page is for who may write here, not for who looks.
            'link_code', CASE WHEN public.has_tenant_permission(p_tenant_id, 'system.financials.edit') THEN s.link_code END,
            'link', CASE WHEN s.link_code IS NULL THEN 'none' WHEN s.link_closed_at IS NULL THEN 'open' ELSE 'closed' END,
            'link_sent_on', s.link_sent_on, 'link_seen_at', s.link_seen_at),
        'trial', (SELECT coalesce(jsonb_agg(jsonb_build_object('item_ref', t.item_ref, 'product_id', t.product_id, 'variant_id', t.variant_id, 'name', t.name,
                                'image', coalesce(v.image_url, p.image_url), 'price', t.price, 'pieces', t.pieces) ORDER BY t.pieces::bigint * t.price DESC, t.name), '[]'::jsonb)
                    FROM public.wholesale_trial(p_tenant_id, p_shop_id) t
                    LEFT JOIN public.products p ON p.id = t.product_id
                    LEFT JOIN public.product_variants v ON v.id = t.variant_id),
        'trial_since', (SELECT jsonb_build_object('day', c.since, 'counted', c.counted) FROM public.wholesale_trial_since(p_tenant_id, p_shop_id) c),
        'asks', public.wholesale_waiting_asks(p_tenant_id, p_shop_id),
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

-- The lists page: what the shops sent and waits for an answer, everything being
-- packed or on the road, and the last ones that arrived.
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
             WHERE m.tenant_id = p_tenant_id AND m.kind IN ('list', 'trial') AND m.voided_at IS NULL AND m.stage <> 'done'
            UNION ALL
            (SELECT m.* FROM public.wholesale_moves m
              WHERE m.tenant_id = p_tenant_id AND m.kind IN ('list', 'trial') AND m.voided_at IS NULL AND m.stage = 'done'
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
            'done_in_all', (SELECT count(*) FROM public.wholesale_moves m WHERE m.tenant_id = p_tenant_id AND m.kind IN ('list', 'trial') AND m.voided_at IS NULL AND m.stage = 'done'),
            'asks', public.wholesale_waiting_asks(p_tenant_id, NULL),
            'lists', coalesce(jsonb_agg(jsonb_build_object(
                'id', n.id, 'kind', n.kind, 'list_no', n.list_no, 'day', n.day, 'amount', n.amount, 'stage', n.stage, 'cartons', n.cartons, 'carrier', n.carrier, 'rev', n.rev,
                'shop', jsonb_build_object('id', s.id, 'name', s.name, 'city', s.city, 'contact', s.contact, 'phone', s.phone),
                'lines', coalesce(g.lines, '[]'::jsonb)) ORDER BY n.day DESC, n.seq DESC), '[]'::jsonb))
          FROM shown n
          JOIN public.wholesale_shops s ON s.id = n.shop_id
          LEFT JOIN goods g ON g.move_id = n.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_lists(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_lists(uuid) TO authenticated, service_role;

-- One paper: a list, goods on trial, what a count sold, or a receipt with the
-- debts that payment closed. Worked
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
    SELECT * INTO m FROM public.wholesale_moves w WHERE w.id = p_move_id AND w.tenant_id = p_tenant_id AND w.kind IN ('list', 'trial', 'sold', 'pay');
    IF NOT FOUND THEN
        RAISE EXCEPTION 'paper not found' USING ERRCODE = 'P0002';
    END IF;

    SELECT coalesce(sum(public.wholesale_adds(x.kind, x.amount)), 0),
           coalesce(sum(x.amount) FILTER (WHERE x.kind IN ('pay', 'back')), 0)
      INTO v_before, v_credits
      FROM public.wholesale_moves x
     WHERE x.tenant_id = p_tenant_id AND x.shop_id = m.shop_id AND x.voided_at IS NULL AND (x.day, x.seq) < (m.day, m.seq);

    IF m.kind <> 'pay' THEN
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
                           AND x.kind IN ('open', 'list', 'sold') AND (x.day, x.seq) < (m.day, m.seq)) c) d
         WHERE d.was > d.now;
    END IF;

    RETURN jsonb_build_object(
        'id', m.id, 'kind', m.kind, 'day', m.day, 'at', m.at, 'amount', m.amount, 'off', m.off, 'note', m.note, 'voided', m.voided_at IS NOT NULL, 'rev', m.rev,
        'list_no', m.list_no, 'due_on', m.due_on, 'stage', m.stage, 'cartons', m.cartons, 'carrier', m.carrier, 'method', m.method,
        'before', v_before, 'paid', v_paid,
        'after', v_before + public.wholesale_adds(m.kind, m.amount) - v_paid,
        'closed', v_closed,
        'returned', EXISTS (SELECT 1 FROM public.wholesale_lines r JOIN public.wholesale_moves k ON k.id = r.move_id WHERE r.source_id = m.id AND k.voided_at IS NULL),
        'counted', public.wholesale_counted_after(m.id),
        'shop', (SELECT jsonb_build_object('id', s.id, 'name', s.name, 'city', s.city, 'contact', s.contact, 'phone', s.phone) FROM public.wholesale_shops s WHERE s.id = m.shop_id),
        'lines', (SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', l.product_id, 'variant_id', l.variant_id, 'name', l.name, 'qty', l.qty, 'price', l.price) ORDER BY l.id), '[]'::jsonb)
                    FROM public.wholesale_lines l WHERE l.move_id = m.id));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_paper(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_paper(uuid, uuid) TO authenticated, service_role;

-- What he can sell by the dozen, with the numbers its wholesale price is made
-- from, and how many pieces stand at the shops on trial.
CREATE OR REPLACE FUNCTION public.wholesale_goods(p_tenant_id uuid, p_with_sales boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_items jsonb;
    c       public.wholesale_settings%ROWTYPE;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;

    WITH at_shops AS (
        SELECT t.product_id, t.variant_id, sum(t.pieces)::integer AS pieces
          FROM public.wholesale_trial(p_tenant_id, NULL) t
         WHERE t.product_id IS NOT NULL
         GROUP BY t.product_id, t.variant_id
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
               'price', i.hand, 'at_rate', i.at_rate, 'keep_online', i.keep_online, 'at_shops', coalesce(a.pieces, 0),
               'sold_60d', CASE WHEN p_with_sales THEN coalesce(s.pieces, 0)::integer END
           ) ORDER BY i.free > 0 DESC, i.created_at DESC, i.product_id, i.place, i.variant_id), '[]'::jsonb)
      INTO v_items
      FROM public.wholesale_items(p_tenant_id) i
      LEFT JOIN at_shops a ON a.product_id = i.product_id AND a.variant_id IS NOT DISTINCT FROM i.variant_id
      LEFT JOIN sold s ON s.ref = coalesce(i.variant_id, i.product_id)::text;

    c := public.wholesale_rules(p_tenant_id);
    RETURN jsonb_build_object(
        'settings', jsonb_build_object('price_percent', c.price_percent, 'big_off', c.big_off, 'bulk_dozens', c.bulk_dozens, 'bulk_off', c.bulk_off,
                                       'usd_rate', c.usd_rate, 'usd_at', c.usd_at, 'price_rate', c.price_rate, 'percent_rate', c.percent_rate,
                                       'usd_follow', c.usd_follow, 'usd_costs', c.usd_costs),
        'items', v_items);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_goods(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_goods(uuid, boolean) TO authenticated, service_role;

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
             WHERE m.kind IN ('list', 'sold', 'back')
        )
        SELECT jsonb_build_object(
            'lists', count(*) FILTER (WHERE m.kind = 'list'),
            'sold', coalesce(sum(m.amount) FILTER (WHERE m.kind IN ('list', 'sold')), 0),
            'returned', coalesce(sum(m.amount) FILTER (WHERE m.kind = 'back'), 0),
            'paid', coalesce(sum(m.amount) FILTER (WHERE m.kind = 'pay'), 0),
            'cost', (SELECT g.cost FROM goods g), 'pieces', (SELECT g.pieces FROM goods g), 'pieces_without_cost', (SELECT g.pieces_without_cost FROM goods g),
            'owed_now', (SELECT coalesce(sum(b.owed), 0)::bigint FROM public.wholesale_book(p_tenant_id, NULL) b))
          FROM moves m);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_report(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_report(uuid, date, date) TO authenticated, service_role;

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
               SET settled_on = v_today, settled_balance = v_balance, settled_by = 'me', differs_at = NULL,
                   settled_seq = (SELECT coalesce(max(m.seq), 0) FROM public.wholesale_moves m WHERE m.shop_id = p_shop_id),
                   updated_at = now()
             WHERE id = p_shop_id;
        WHEN 'small', 'big' THEN
            UPDATE public.wholesale_shops SET level = p_what, updated_at = now() WHERE id = p_shop_id;
        WHEN 'archive' THEN
            -- A shop that owes, or that he owes, that has goods on trial or
            -- waits for an answer, stays in sight.
            IF v_balance <> 0 OR EXISTS (SELECT 1 FROM public.wholesale_trial(p_tenant_id, p_shop_id))
               OR EXISTS (SELECT 1 FROM public.wholesale_asks a WHERE a.shop_id = p_shop_id AND a.status = 'waiting') THEN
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
-- trial = goods left on trial: they leave the shelf and owe nothing until a
-- count. ask_id = this list answers one the shop sent from its page.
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
    v_ask_id  uuid := nullif(p_list->>'ask_id', '')::uuid;
    v_trial   boolean := coalesce((p_list->>'trial')::boolean, false);
    v_ask     public.wholesale_asks%ROWTYPE;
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
    IF FOUND AND (m.tenant_id <> p_tenant_id OR m.shop_id <> v_shop_id OR m.kind NOT IN ('list', 'trial')) THEN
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
        IF public.wholesale_counted_after(m.id) THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'counted');
        END IF;
        -- What it is was said when it was made.
        v_trial := m.kind = 'trial';
    ELSIF v_ask_id IS NOT NULL THEN
        SELECT * INTO v_ask FROM public.wholesale_asks a WHERE a.id = v_ask_id AND a.tenant_id = p_tenant_id AND a.shop_id = v_shop_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'the shop''s list was not found' USING ERRCODE = 'P0002';
        END IF;
        IF v_ask.status <> 'waiting' THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'answered');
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
    -- Goods on trial have no discount and no day to pay: nothing is owed yet.
    v_off := CASE WHEN v_trial THEN 0 ELSE least(greatest(coalesce((p_list->>'off')::bigint, 0), 0), v_gross) END;
    v_days := CASE WHEN v_trial THEN NULL ELSE v_days END;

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
        VALUES (v_id, p_tenant_id, v_shop_id, CASE WHEN v_trial THEN 'trial' ELSE 'list' END, public.wholesale_today(), v_gross - v_off, v_off, v_note, v_no,
                public.wholesale_today() + v_days, 'pack', least(greatest(1, ceil(v_pieces / 36.0)::integer), 1000), v_carrier, auth.uid())
        RETURNING * INTO m;
        PERFORM public.wholesale_stock_move(p_tenant_id, v_changes, CASE WHEN v_trial THEN 'wholesale_trial:out' ELSE 'wholesale:list' END, v_id, '#' || v_no || ' · ' || s.name);
    ELSE
        UPDATE public.wholesale_moves
           SET amount = v_gross - v_off, off = v_off, note = v_note, due_on = day + v_days, carrier = v_carrier,
               cartons = least(greatest(1, ceil(v_pieces / 36.0)::integer), 1000), rev = rev + 1, updated_at = now()
         WHERE id = v_id
        RETURNING * INTO m;
        PERFORM public.wholesale_stock_move(p_tenant_id, v_changes, CASE WHEN v_trial THEN 'wholesale_trial:edit' ELSE 'wholesale:edit' END, v_id, '#' || m.list_no || ' · ' || s.name);
        DELETE FROM public.wholesale_lines WHERE move_id = v_id;
    END IF;

    INSERT INTO public.wholesale_lines (tenant_id, move_id, product_id, variant_id, name, qty, price, cost, keep, keep_seq, item_ref)
    SELECT p_tenant_id, v_id, x.product_id, x.variant_id, x.name, x.qty, x.price, x.cost, x.keep, x.keep_seq,
           CASE WHEN v_trial THEN coalesce(x.variant_id, x.product_id) END
      FROM jsonb_to_recordset(v_lines) x(place integer, product_id uuid, variant_id uuid, name text, qty integer, price integer, cost integer, keep text, keep_seq bigint)
     ORDER BY x.place;
    IF v_ask.id IS NOT NULL THEN
        UPDATE public.wholesale_asks SET status = 'accepted', move_id = v_id, decided_at = now(), decided_by = auth.uid() WHERE id = v_ask.id;
    END IF;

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
     WHERE id = p_move_id AND tenant_id = p_tenant_id AND kind IN ('list', 'trial') AND voided_at IS NULL
    RETURNING rev INTO v_rev;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    RETURN jsonb_build_object('ok', true, 'rev', v_rev);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_set_stage(uuid, uuid, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_set_stage(uuid, uuid, text, integer, text) TO authenticated, service_role;

-- A visit to a shop that has goods on trial: he counts what is still there and
-- types it. What is gone was sold, and is owed from today at the price of its
-- trial list. With p_take_back what is left goes back on the shelf.
-- p_items: [{item_ref, had, left}], every product that should be there, once.
CREATE OR REPLACE FUNCTION public.wholesale_save_count(p_tenant_id uuid, p_id uuid, p_shop_id uuid, p_items jsonb, p_take_back boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s       public.wholesale_shops%ROWTYPE;
    v_rows  jsonb;
    v_right boolean;
    v_sold  uuid;
    v_back  uuid;
    k       record;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_id IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 500 THEN
        RAISE EXCEPTION 'what was counted' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO s FROM public.wholesale_shops w WHERE w.id = p_shop_id AND w.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    IF EXISTS (SELECT 1 FROM public.wholesale_moves m WHERE m.count_id = p_id) THEN
        -- The same count sent twice: it is already written.
        IF NOT EXISTS (SELECT 1 FROM public.wholesale_moves m WHERE m.count_id = p_id AND m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id) THEN
            RAISE EXCEPTION 'count not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN (SELECT jsonb_build_object('ok', true, 'sold', max(m.id::text) FILTER (WHERE m.kind = 'sold'), 'back', max(m.id::text) FILTER (WHERE m.kind = 'tback')) FROM public.wholesale_moves m WHERE m.count_id = p_id);
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_items) i(item_ref uuid, had integer, "left" integer)
                WHERE i.item_ref IS NULL OR i.had IS NULL OR i."left" IS NULL OR i."left" NOT BETWEEN 0 AND i.had) THEN
        RAISE EXCEPTION 'what was counted' USING ERRCODE = '22023';
    END IF;

    -- His count against what should be there now: goods sent or counted since he
    -- opened the window would make it wrong.
    SELECT count(*) = jsonb_array_length(p_items) AND bool_and(i.item_ref IS NOT NULL AND t.item_ref IS NOT NULL AND i.had = t.pieces),
           jsonb_agg(jsonb_build_object('item_ref', t.item_ref, 'product_id', t.product_id, 'variant_id', t.variant_id, 'name', t.name, 'price', t.price, 'cost', t.cost,
                                        'sold', i.had - i."left", 'back', CASE WHEN p_take_back THEN i."left" ELSE 0 END))
      INTO v_right, v_rows
      FROM jsonb_to_recordset(p_items) i(item_ref uuid, had integer, "left" integer)
      FULL JOIN public.wholesale_trial(p_tenant_id, p_shop_id) t ON t.item_ref = i.item_ref;
    IF v_right IS NOT TRUE THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;

    FOR k IN
        SELECT w.kind, gen_random_uuid() AS id, sum(w.qty::bigint * w.price)::bigint AS amount,
               jsonb_agg(jsonb_build_object('item_ref', w.item_ref, 'product_id', w.product_id, 'variant_id', w.variant_id, 'name', w.name, 'qty', w.qty, 'price', w.price, 'cost', w.cost)
                         ORDER BY w.qty::bigint * w.price DESC, w.name) AS lines
          FROM (SELECT x.*, q.kind, q.qty
                  FROM jsonb_to_recordset(v_rows) x(item_ref uuid, product_id uuid, variant_id uuid, name text, price integer, cost integer, sold integer, back integer)
                 CROSS JOIN LATERAL (VALUES ('sold', x.sold), ('tback', x.back)) q(kind, qty)
                 WHERE q.qty > 0) w
         GROUP BY w.kind
         ORDER BY w.kind
    LOOP
        INSERT INTO public.wholesale_moves (id, tenant_id, shop_id, kind, day, amount, count_id, created_by)
        VALUES (k.id, p_tenant_id, p_shop_id, k.kind, public.wholesale_today(), k.amount, p_id, auth.uid());
        INSERT INTO public.wholesale_lines (tenant_id, move_id, item_ref, product_id, variant_id, name, qty, price, cost)
        SELECT p_tenant_id, k.id, x.item_ref, x.product_id, x.variant_id, x.name, x.qty, x.price, x.cost
          FROM jsonb_to_recordset(k.lines) x(item_ref uuid, product_id uuid, variant_id uuid, name text, qty integer, price integer, cost integer);
        IF k.kind = 'sold' THEN
            v_sold := k.id;
        ELSE
            v_back := k.id;
        END IF;
    END LOOP;
    IF v_sold IS NULL AND v_back IS NULL THEN
        -- Everything is still there and stays there.
        RETURN jsonb_build_object('ok', false, 'reason', 'nothing');
    END IF;
    IF v_back IS NOT NULL THEN
        PERFORM public.wholesale_stock_short(p_tenant_id, public.wholesale_goods_of(v_back, 1));
        PERFORM public.wholesale_stock_move(p_tenant_id, public.wholesale_goods_of(v_back, 1), 'wholesale_trial:back', v_back, s.name);
    END IF;
    RETURN jsonb_build_object('ok', true, 'sold', v_sold, 'back', v_back);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_count(uuid, uuid, uuid, jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_count(uuid, uuid, uuid, jsonb, boolean) TO authenticated, service_role;

-- Crosses out a whole count, or brings it back. Only wholesale_void calls it,
-- with the shop's row locked.
CREATE OR REPLACE FUNCTION public.wholesale_void_count(p_tenant_id uuid, p_shop_id uuid, p_count_id uuid, p_void boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_sold  uuid;
    v_back  uuid;
    v_goods jsonb;
    v_short jsonb;
BEGIN
    SELECT (array_agg(m.id) FILTER (WHERE m.kind = 'sold'))[1], (array_agg(m.id) FILTER (WHERE m.kind = 'tback'))[1]
      INTO v_sold, v_back
      FROM public.wholesale_moves m WHERE m.count_id = p_count_id AND m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id;
    IF public.wholesale_counted_after(coalesce(v_sold, v_back)) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'newer');
    END IF;
    IF p_void AND EXISTS (SELECT 1 FROM public.wholesale_lines l JOIN public.wholesale_moves k ON k.id = l.move_id WHERE l.source_id = v_sold AND k.voided_at IS NULL) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'returned');
    END IF;
    IF NOT p_void THEN
        -- Only what still stands at the shop can be counted out of it again,
        -- and it is owed at the price it has there now.
        IF EXISTS (
            SELECT 1
              FROM (SELECT l.item_ref, sum(l.qty) AS qty FROM public.wholesale_lines l WHERE l.move_id IN (v_sold, v_back) GROUP BY l.item_ref) c
              LEFT JOIN public.wholesale_trial(p_tenant_id, p_shop_id) t ON t.item_ref = c.item_ref
             WHERE coalesce(t.pieces, 0) < c.qty
        ) THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'gone');
        END IF;
        UPDATE public.wholesale_lines l SET price = t.price, cost = t.cost
          FROM public.wholesale_trial(p_tenant_id, p_shop_id) t
         WHERE l.move_id IN (v_sold, v_back) AND t.item_ref = l.item_ref;
        UPDATE public.wholesale_moves m SET amount = (SELECT sum(l.qty::bigint * l.price) FROM public.wholesale_lines l WHERE l.move_id = m.id) WHERE m.id IN (v_sold, v_back);
    END IF;
    IF v_back IS NOT NULL THEN
        v_goods := public.wholesale_goods_of(v_back, CASE WHEN p_void THEN -1 ELSE 1 END);
        v_short := public.wholesale_stock_short(p_tenant_id, v_goods);
        IF v_short <> '[]'::jsonb THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'short', 'items', v_short);
        END IF;
        PERFORM public.wholesale_stock_move(p_tenant_id, v_goods, CASE WHEN p_void THEN 'wholesale_trial:void' ELSE 'wholesale_trial:restore' END, v_back,
                                            (SELECT s.name FROM public.wholesale_shops s WHERE s.id = p_shop_id));
    END IF;
    UPDATE public.wholesale_moves
       SET voided_at = CASE WHEN p_void THEN now() END, voided_by = CASE WHEN p_void THEN auth.uid() END, rev = rev + 1, updated_at = now()
     WHERE id IN (v_sold, v_back);
    RETURN jsonb_build_object('ok', true, 'id', coalesce(v_sold, v_back), 'rev', (SELECT m.rev FROM public.wholesale_moves m WHERE m.id = coalesce(v_sold, v_back)));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_void_count(uuid, uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_void_count(uuid, uuid, uuid, boolean) TO service_role;

-- Takes a move out of the account, or puts it back, with its goods. A count of
-- goods on trial goes as a whole, whichever of its two lines was pressed.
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
    IF m.count_id IS NOT NULL THEN
        RETURN public.wholesale_void_count(p_tenant_id, m.shop_id, m.count_id, p_void);
    END IF;

    IF m.kind IN ('list', 'trial') AND p_void THEN
        IF m.stage <> 'pack' THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'left');
        END IF;
        IF EXISTS (SELECT 1 FROM public.wholesale_lines l JOIN public.wholesale_moves k ON k.id = l.move_id WHERE l.source_id = m.id AND k.voided_at IS NULL) THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'returned');
        END IF;
        IF public.wholesale_counted_after(m.id) THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'counted');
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

    IF m.kind IN ('list', 'trial', 'back') THEN
        v_goods := public.wholesale_goods_of(m.id, CASE WHEN (m.kind <> 'back') = p_void THEN 1 ELSE -1 END);
        v_short := public.wholesale_stock_short(p_tenant_id, v_goods);
        IF v_short <> '[]'::jsonb THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'short', 'items', v_short);
        END IF;
        PERFORM public.wholesale_stock_move(p_tenant_id, v_goods, 
                                            CASE m.kind WHEN 'trial' THEN 'wholesale_trial:' ELSE 'wholesale:' END || CASE WHEN p_void THEN 'void' ELSE 'restore' END, m.id,
                                            coalesce('#' || m.list_no || ' · ', '') || s.name);
    END IF;

    IF NOT p_void THEN
        -- The list the shop sent is answered again.
        UPDATE public.wholesale_asks SET status = 'accepted', decided_at = now(), decided_by = auth.uid() WHERE move_id = m.id AND status = 'waiting';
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

-- The three lines all prices follow, and the products he priced by hand. A
-- price he did not touch keeps the dollar it was written at.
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
    c       public.wholesale_settings%ROWTYPE;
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
           SET percent_rate = CASE WHEN wholesale_settings.price_percent = EXCLUDED.price_percent THEN wholesale_settings.percent_rate ELSE wholesale_settings.price_rate END,
               price_percent = EXCLUDED.price_percent, big_off = EXCLUDED.big_off, bulk_dozens = EXCLUDED.bulk_dozens,
               bulk_off = EXCLUDED.bulk_off, updated_at = now(), updated_by = auth.uid();
    END IF;
    IF v_asked > 0 THEN
        c := public.wholesale_rules(p_tenant_id);
        INSERT INTO public.wholesale_prices (tenant_id, product_id, variant_id, price, at_rate, keep_online, updated_by)
        SELECT p_tenant_id, p.id, v.id, CASE WHEN s.same THEN w.price ELSE x.price END,
               CASE WHEN x.price IS NULL THEN NULL WHEN s.same THEN w.at_rate ELSE c.price_rate END,
               greatest(coalesce(x.keep_online, 0), 0), auth.uid()
          FROM jsonb_to_recordset(p_items) x(product_id uuid, variant_id uuid, price integer, keep_online integer)
          JOIN public.products p ON p.id = x.product_id AND p.tenant_id = p_tenant_id
          LEFT JOIN public.product_variants v ON v.id = x.variant_id AND v.product_id = p.id AND v.tenant_id = p_tenant_id
          LEFT JOIN public.wholesale_prices w ON w.product_id = p.id AND w.variant_id IS NOT DISTINCT FROM v.id
         CROSS JOIN LATERAL (SELECT coalesce(x.price IS NOT NULL AND w.price IS NOT NULL
                AND x.price = public.wholesale_plain_price(round(coalesce(v.price, p.website_price, p.price, 0))::integer, NULL, w.price, w.at_rate, c), false) AS same) s
         WHERE (x.variant_id IS NULL) = (v.id IS NULL)
         ORDER BY p.id, v.id
        ON CONFLICT ON CONSTRAINT wholesale_prices_one DO UPDATE
           SET price = EXCLUDED.price, at_rate = EXCLUDED.at_rate, keep_online = EXCLUDED.keep_online, updated_at = now(), updated_by = auth.uid();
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

-- 4. Each shop's own page ---------------------------------------------------------

-- The merchant's side: the link is made, sent, closed and opened again (the same
-- link), or changed for a new one, after which the old one opens nothing.
CREATE OR REPLACE FUNCTION public.wholesale_set_link(p_tenant_id uuid, p_shop_id uuid, p_what text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_id  uuid := gen_random_uuid();
    -- The two ends of a random uuid: 96 bits, none of them the fixed ones.
    v_new text := left(replace(v_id::text, '-', ''), 12) || right(replace(v_id::text, '-', ''), 12);
    s     public.wholesale_shops%ROWTYPE;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_what IS NULL OR p_what NOT IN ('open', 'new', 'close', 'sent') THEN
        RAISE EXCEPTION 'unknown step' USING ERRCODE = '22023';
    END IF;
    UPDATE public.wholesale_shops w
       SET link_code = CASE p_what WHEN 'new' THEN v_new WHEN 'open' THEN coalesce(w.link_code, v_new) ELSE w.link_code END,
           link_closed_at = CASE p_what WHEN 'close' THEN now() WHEN 'sent' THEN w.link_closed_at END,
           link_sent_on = CASE p_what WHEN 'new' THEN NULL WHEN 'sent' THEN public.wholesale_today() ELSE w.link_sent_on END,
           link_seen_at = CASE p_what WHEN 'new' THEN NULL ELSE w.link_seen_at END,
           updated_at = now()
     WHERE w.id = p_shop_id AND w.tenant_id = p_tenant_id
    RETURNING * INTO s;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    RETURN jsonb_build_object('ok', true, 'code', CASE WHEN s.link_closed_at IS NULL THEN s.link_code END);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_set_link(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_set_link(uuid, uuid, text) TO authenticated, service_role;

-- His answer to a list a shop sent: decline it, or put it back in the line (the
-- way back, also after he accepted it and crossed the list out). Accepting it
-- is wholesale_save_list with its ask_id.
CREATE OR REPLACE FUNCTION public.wholesale_answer_ask(p_tenant_id uuid, p_ask_id uuid, p_what text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_shop uuid;
    v_done integer;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_what IS NULL OR p_what NOT IN ('decline', 'wait') THEN
        RAISE EXCEPTION 'unknown answer' USING ERRCODE = '22023';
    END IF;
    SELECT a.shop_id INTO v_shop FROM public.wholesale_asks a WHERE a.id = p_ask_id AND a.tenant_id = p_tenant_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'the shop''s list was not found' USING ERRCODE = 'P0002';
    END IF;
    PERFORM 1 FROM public.wholesale_shops s WHERE s.id = v_shop FOR UPDATE;
    UPDATE public.wholesale_asks a
       SET status = CASE p_what WHEN 'decline' THEN 'declined' ELSE 'waiting' END,
           decided_at = CASE p_what WHEN 'decline' THEN now() END, decided_by = CASE p_what WHEN 'decline' THEN auth.uid() END
     WHERE a.id = p_ask_id
       AND CASE p_what WHEN 'decline' THEN a.status = 'waiting'
                ELSE a.status = 'declined'
                     OR a.status = 'accepted' AND NOT EXISTS (SELECT 1 FROM public.wholesale_moves m WHERE m.id = a.move_id AND m.voided_at IS NULL) END;
    GET DIAGNOSTICS v_done = ROW_COUNT;
    IF v_done = 0 AND NOT EXISTS (SELECT 1 FROM public.wholesale_asks a WHERE a.id = p_ask_id AND a.status = CASE p_what WHEN 'decline' THEN 'declined' ELSE 'waiting' END) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'answered');
    END IF;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_answer_ask(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_answer_ask(uuid, uuid, text) TO authenticated, service_role;

-- How many lists wait for him: the number beside «lists» in the menu.
CREATE OR REPLACE FUNCTION public.wholesale_asks_waiting(p_tenant_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    RETURN (SELECT count(*) FROM public.wholesale_asks a WHERE a.tenant_id = p_tenant_id AND a.status = 'waiting');
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_asks_waiting(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_asks_waiting(uuid) TO authenticated, service_role;

-- The shop's side. These are for the store's own server only, never for a
-- browser: whose page it is comes from the code in the link, on every call.

-- Whose key is it? Nobody's while wholesale is off, the merchant's bill is
-- unpaid, the link is closed or the shop is put away.
CREATE OR REPLACE FUNCTION public.wholesale_link_shop(p_tenant_id uuid, p_code text)
 RETURNS SETOF public.wholesale_shops
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT s.*
      FROM public.wholesale_shops s
      JOIN public.tenants t ON t.id = s.tenant_id AND t.wholesale_on
     WHERE s.tenant_id = p_tenant_id AND s.link_code = p_code AND s.link_closed_at IS NULL AND s.archived_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.tenant_billing_lock(p_tenant_id));
$function$;
REVOKE ALL ON FUNCTION public.wholesale_link_shop(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_link_shop(uuid, text) TO service_role;

-- What this shop can order and for how much: its own price for one dozen and
-- from the merchant's big quantity, and how many dozens there are (99 = a lot).
-- What is gone stays only if the shop bought it before. Never a cost, never the
-- number of pieces.
CREATE OR REPLACE FUNCTION public.wholesale_link_goods(p_tenant_id uuid, p_shop_id uuid)
 RETURNS TABLE(product_id uuid, variant_id uuid, name text, full_name text, image text, price integer, bulk_price integer, dozens integer, in_stock boolean, had boolean, place bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    WITH had AS (
        SELECT DISTINCT l.product_id, l.variant_id
          FROM public.wholesale_moves m
          JOIN public.wholesale_lines l ON l.move_id = m.id
         WHERE m.tenant_id = p_tenant_id AND m.shop_id = p_shop_id AND m.kind IN ('list', 'trial') AND m.voided_at IS NULL AND l.product_id IS NOT NULL
    ), goods AS (
        SELECT i.*, x.price AS special, h.product_id IS NOT NULL AS had, greatest(i.free - i.keep_online, 0) AS open
          FROM public.wholesale_items(p_tenant_id) i
          LEFT JOIN public.wholesale_specials(p_tenant_id, p_shop_id) x ON x.product_id = i.product_id AND x.variant_id IS NOT DISTINCT FROM i.variant_id
          LEFT JOIN had h ON h.product_id = i.product_id AND h.variant_id IS NOT DISTINCT FROM i.variant_id
         -- A product with no price anywhere is not offered for a guess.
         WHERE i.online > 0 OR i.hand IS NOT NULL OR x.price IS NOT NULL
    )
    SELECT g.product_id, g.variant_id,
           coalesce(nullif(btrim(g.short_name), ''), g.name) || coalesce(' · ' || g.variant_name, ''), g.name || coalesce(' · ' || g.variant_name, ''), g.image,
           public.wholesale_price_for(g.price, g.cost, g.special, s.level, 12, c),
           public.wholesale_price_for(g.price, g.cost, g.special, s.level, c.bulk_dozens * 12, c),
           least(g.open / 12, 99), g.open > 0, g.had,
           row_number() OVER (ORDER BY g.open >= 12 DESC, g.open > 0 DESC, g.created_at DESC, g.product_id, g.place, g.variant_id)
      FROM goods g
      JOIN public.wholesale_shops s ON s.id = p_shop_id AND s.tenant_id = p_tenant_id
     CROSS JOIN public.wholesale_rules(p_tenant_id) c
     WHERE g.open > 0 OR g.had;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_link_goods(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_link_goods(uuid, uuid) TO service_role;

-- The whole page: the shop's account, its lists, what it sent, its goods on
-- trial and what it can order. NULL when the link opens nothing.
CREATE OR REPLACE FUNCTION public.wholesale_link_open(p_tenant_id uuid, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.wholesale_shops%ROWTYPE;
    v_page jsonb;
BEGIN
    SELECT * INTO s FROM public.wholesale_link_shop(p_tenant_id, p_code);
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    WITH book AS MATERIALIZED (
        SELECT * FROM public.wholesale_book(p_tenant_id, s.id)
    ), newest AS (
        SELECT m.*, b.adds, b.balance FROM book b JOIN public.wholesale_moves m ON m.id = b.move_id ORDER BY m.day DESC, m.seq DESC LIMIT 30
    ), lists AS (
        SELECT m.* FROM public.wholesale_moves m
         WHERE m.tenant_id = p_tenant_id AND m.shop_id = s.id AND m.kind IN ('list', 'trial') AND m.voided_at IS NULL
         ORDER BY m.day DESC, m.seq DESC LIMIT 12
    ), goods AS (
        SELECT l.move_id, jsonb_agg(jsonb_build_object('name', l.name, 'image', coalesce(v.image_url, p.image_url), 'qty', l.qty, 'price', l.price) ORDER BY l.id) AS lines
          FROM public.wholesale_lines l
          LEFT JOIN public.products p ON p.id = l.product_id
          LEFT JOIN public.product_variants v ON v.id = l.variant_id
         WHERE l.move_id IN (SELECT n.id FROM newest n WHERE n.kind IN ('sold', 'back', 'tback') UNION SELECT x.id FROM lists x)
         GROUP BY l.move_id
    )
    SELECT jsonb_build_object(
        'today', public.wholesale_today(),
        'shop', jsonb_build_object('name', s.name, 'contact', s.contact),
        'balance', coalesce((SELECT n.balance FROM newest n ORDER BY n.day DESC, n.seq DESC LIMIT 1), 0),
        'settled', CASE WHEN s.settled_on IS NOT NULL THEN jsonb_build_object('on', s.settled_on, 'balance', s.settled_balance,
                        'since', (SELECT count(*) FROM book b WHERE b.seq > s.settled_seq AND b.adds <> 0)) END,
        'differs', s.differs_at IS NOT NULL,
        'points', (SELECT coalesce(jsonb_agg(h.balance ORDER BY h.day, h.seq), '[]'::jsonb) FROM (SELECT b.* FROM book b WHERE b.adds <> 0 ORDER BY b.day DESC, b.seq DESC LIMIT 7) h),
        'moves', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'day', n.day, 'amount', n.amount, 'adds', n.adds, 'balance', n.balance,
                                'list_no', n.list_no, 'method', n.method, 'lines', coalesce(g.lines, '[]'::jsonb)) ORDER BY n.day DESC, n.seq DESC), '[]'::jsonb)
                    FROM newest n LEFT JOIN goods g ON g.move_id = n.id AND n.kind IN ('sold', 'back', 'tback')),
        'lists', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'list_no', x.list_no, 'day', x.day, 'amount', x.amount, 'off', x.off,
                                'stage', x.stage, 'cartons', x.cartons, 'note', x.note, 'lines', coalesce(g.lines, '[]'::jsonb),
                                -- What it asked for and did not get.
                                'cut', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', q.name, 'missing', q.qty - coalesce(got.qty, 0))), '[]'::jsonb)
                                          FROM public.wholesale_asks a
                                         CROSS JOIN LATERAL jsonb_to_recordset(a.lines) q(product_id uuid, variant_id uuid, name text, qty integer)
                                          LEFT JOIN LATERAL (SELECT sum(l.qty)::integer AS qty FROM public.wholesale_lines l
                                                              WHERE l.move_id = x.id AND l.product_id = q.product_id AND l.variant_id IS NOT DISTINCT FROM q.variant_id) got ON true
                                         WHERE a.move_id = x.id AND a.status = 'accepted' AND q.qty > coalesce(got.qty, 0))
                            ) ORDER BY x.day DESC, x.seq DESC), '[]'::jsonb)
                    FROM lists x LEFT JOIN goods g ON g.move_id = x.id),
        -- Waiting for the merchant, or turned down in the last two weeks.
        'asks', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'day', (a.at AT TIME ZONE 'Asia/Baghdad')::date,
                                'waiting', a.status = 'waiting', 'note', a.note, 'lines', a.lines) ORDER BY a.at DESC), '[]'::jsonb)
                   FROM public.wholesale_asks a
                  WHERE a.shop_id = s.id
                    AND (a.status = 'waiting' OR a.at > now() - interval '14 days' AND (a.status = 'declined' OR a.status = 'accepted' AND NOT EXISTS (
                            SELECT 1 FROM public.wholesale_moves m WHERE m.id = a.move_id AND m.voided_at IS NULL)))),
        'trial', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'image', coalesce(v.image_url, p.image_url), 'price', t.price, 'pieces', t.pieces)
                                ORDER BY t.pieces::bigint * t.price DESC, t.name), '[]'::jsonb)
                    FROM public.wholesale_trial(p_tenant_id, s.id) t
                    LEFT JOIN public.products p ON p.id = t.product_id
                    LEFT JOIN public.product_variants v ON v.id = t.variant_id),
        'bulk_dozens', (SELECT r.bulk_dozens FROM public.wholesale_rules(p_tenant_id) r),
        'goods', (SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', o.product_id, 'variant_id', o.variant_id, 'name', o.name, 'image', o.image,
                                'price', o.price, 'bulk_price', o.bulk_price, 'dozens', o.dozens, 'in_stock', o.in_stock, 'had', o.had) ORDER BY o.place), '[]'::jsonb)
                    FROM public.wholesale_link_goods(p_tenant_id, s.id) o
                   WHERE o.place <= 1500))
      INTO v_page;
    RETURN v_page;
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_link_open(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_link_open(uuid, text) TO service_role;

-- A line in the notification center for whoever may see the money.
CREATE OR REPLACE FUNCTION public.wholesale_tell(p_shop public.wholesale_shops, p_type text, p_entity_type text, p_entity_id uuid, p_payload jsonb)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    INSERT INTO public.notifications (tenant_id, type, category, audience, actor_name, entity_type, entity_id, entity_label, payload, priority, group_key)
    VALUES (p_shop.tenant_id, p_type, 'finance', 'tenant', p_shop.name, p_entity_type, p_entity_id, p_shop.name,
            jsonb_build_object('shop_id', p_shop.id) || p_payload,
            CASE WHEN p_type = 'wholesale.agreed' THEN 'normal' ELSE 'high' END, p_type || ':' || p_entity_id::text);
$function$;
REVOKE ALL ON FUNCTION public.wholesale_tell(public.wholesale_shops, text, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_tell(public.wholesale_shops, text, text, uuid, jsonb) TO service_role;

-- The shop sends a list: [{product_id, variant_id, qty, price}], in dozens, with
-- the prices it saw. It waits for the merchant and changes nothing until then.
CREATE OR REPLACE FUNCTION public.wholesale_link_ask(p_tenant_id uuid, p_code text, p_id uuid, p_items jsonb, p_note text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s       public.wholesale_shops%ROWTYPE;
    v_lines jsonb;
    v_asked integer;
    v_found integer;
    v_same  boolean;
BEGIN
    SELECT * INTO s FROM public.wholesale_link_shop(p_tenant_id, p_code);
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'closed');
    END IF;
    IF p_id IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 200 THEN
        RAISE EXCEPTION 'the list is not complete' USING ERRCODE = '22023';
    END IF;
    PERFORM 1 FROM public.wholesale_shops w WHERE w.id = s.id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.wholesale_asks a WHERE a.id = p_id) THEN
        IF NOT EXISTS (SELECT 1 FROM public.wholesale_asks a WHERE a.id = p_id AND a.shop_id = s.id) THEN
            RAISE EXCEPTION 'the shop''s list was not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN jsonb_build_object('ok', true, 'id', p_id);
    END IF;
    IF (SELECT count(*) FROM public.wholesale_asks a WHERE a.shop_id = s.id AND a.status = 'waiting') >= 5 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'many');
    END IF;

    SELECT count(*), count(DISTINCT (i.product_id, i.variant_id)) FILTER (WHERE g.product_id IS NOT NULL AND g.in_stock),
           bool_and(i.price = x.price) FILTER (WHERE g.product_id IS NOT NULL),
           jsonb_agg(jsonb_build_object('product_id', i.product_id, 'variant_id', i.variant_id, 'name', g.full_name, 'qty', i.qty, 'price', x.price) ORDER BY i.place)
      INTO v_asked, v_found, v_same, v_lines
      FROM (SELECT (e.x->>'product_id')::uuid AS product_id, nullif(e.x->>'variant_id', '')::uuid AS variant_id, (e.x->>'qty')::integer AS qty, (e.x->>'price')::integer AS price, e.place
              FROM jsonb_array_elements(p_items) WITH ORDINALITY e(x, place)) i
      LEFT JOIN public.wholesale_link_goods(p_tenant_id, s.id) g ON g.product_id = i.product_id AND g.variant_id IS NOT DISTINCT FROM i.variant_id
     CROSS JOIN public.wholesale_rules(p_tenant_id) c
     CROSS JOIN LATERAL (SELECT CASE WHEN i.qty >= c.bulk_dozens * 12 THEN g.bulk_price ELSE g.price END AS price) x
     WHERE i.qty BETWEEN 12 AND 12000 AND i.qty % 12 = 0;
    IF v_asked IS DISTINCT FROM jsonb_array_length(p_items) THEN
        RAISE EXCEPTION 'a line of the list is not right' USING ERRCODE = '22023';
    END IF;
    IF v_found <> v_asked THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'gone');
    END IF;
    IF v_same IS NOT TRUE THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'price');
    END IF;

    INSERT INTO public.wholesale_asks (id, tenant_id, shop_id, lines, note)
    VALUES (p_id, p_tenant_id, s.id, v_lines, nullif(left(btrim(coalesce(p_note, '')), 200), ''));
    PERFORM public.wholesale_tell(s, 'wholesale.asked', 'wholesale_ask', p_id,
        (SELECT jsonb_build_object('pieces', sum(l.qty), 'amount', sum(l.qty::bigint * l.price)) FROM jsonb_to_recordset(v_lines) l(qty integer, price integer)));
    RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_link_ask(uuid, text, uuid, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_link_ask(uuid, text, uuid, jsonb, text) TO service_role;

-- The shop changed its mind before the merchant answered.
CREATE OR REPLACE FUNCTION public.wholesale_link_drop_ask(p_tenant_id uuid, p_code text, p_ask_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.wholesale_shops%ROWTYPE;
BEGIN
    SELECT * INTO s FROM public.wholesale_link_shop(p_tenant_id, p_code);
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'closed');
    END IF;
    PERFORM 1 FROM public.wholesale_shops w WHERE w.id = s.id FOR UPDATE;
    UPDATE public.wholesale_asks a SET status = 'dropped', decided_at = now() WHERE a.id = p_ask_id AND a.shop_id = s.id AND a.status = 'waiting';
    IF NOT FOUND AND NOT EXISTS (SELECT 1 FROM public.wholesale_asks a WHERE a.id = p_ask_id AND a.shop_id = s.id AND a.status = 'dropped') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'answered');
    END IF;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_link_drop_ask(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_link_drop_ask(uuid, text, uuid) TO service_role;

-- What the shop says without words: it opened its page ('seen'), the number is
-- right ('agree', only for the number it is looking at), or it is not ('differ').
CREATE OR REPLACE FUNCTION public.wholesale_link_say(p_tenant_id uuid, p_code text, p_what text, p_balance bigint DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s         public.wholesale_shops%ROWTYPE;
    v_balance bigint;
    v_seq     bigint;
BEGIN
    SELECT * INTO s FROM public.wholesale_link_shop(p_tenant_id, p_code);
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'closed');
    END IF;
    IF p_what = 'seen' THEN
        UPDATE public.wholesale_shops SET link_seen_at = now() WHERE id = s.id AND (link_seen_at IS NULL OR link_seen_at < now() - interval '10 minutes');
        RETURN jsonb_build_object('ok', true);
    END IF;
    IF p_what IS NULL OR p_what NOT IN ('agree', 'differ') OR p_balance IS NULL THEN
        RAISE EXCEPTION 'unknown word' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO s FROM public.wholesale_shops w WHERE w.id = s.id FOR UPDATE;
    SELECT coalesce(sum(b.adds), 0) INTO v_balance FROM public.wholesale_book(p_tenant_id, s.id) b;
    IF v_balance <> p_balance THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    IF p_what = 'agree' THEN
        SELECT coalesce(max(m.seq), 0) INTO v_seq FROM public.wholesale_moves m WHERE m.shop_id = s.id;
        IF s.settled_on = public.wholesale_today() AND s.settled_seq = v_seq AND s.settled_balance = v_balance AND s.differs_at IS NULL THEN
            RETURN jsonb_build_object('ok', true);
        END IF;
        UPDATE public.wholesale_shops
           SET settled_on = public.wholesale_today(), settled_balance = v_balance, settled_seq = v_seq, settled_by = 'shop', differs_at = NULL, updated_at = now()
         WHERE id = s.id;
        PERFORM public.wholesale_tell(s, 'wholesale.agreed', 'wholesale_shop', s.id, jsonb_build_object('amount', v_balance));
    ELSIF s.differs_at IS NULL THEN
        UPDATE public.wholesale_shops SET differs_at = now(), updated_at = now() WHERE id = s.id;
        PERFORM public.wholesale_tell(s, 'wholesale.differs', 'wholesale_shop', s.id, jsonb_build_object('amount', v_balance));
    END IF;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_link_say(uuid, text, text, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_link_say(uuid, text, text, bigint) TO service_role;

-- 5. The dollar ----------------------------------------------------------------------

-- Writes today's rate. With p_follow every wholesale price moves with it, and
-- with p_costs what the pieces cost too: from then on an online sale counts its
-- profit on the new cost. The first rate ever written moves nothing: the prices
-- as they stand are the prices at that rate. p_from is the rate he saw.
CREATE OR REPLACE FUNCTION public.wholesale_save_rate(p_tenant_id uuid, p_id uuid, p_rate integer, p_from integer DEFAULT NULL, p_follow boolean DEFAULT true, p_costs boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    c       public.wholesale_settings%ROWTYPE;
    v_price integer;
    v_costs jsonb := '[]'::jsonb;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_id IS NULL OR p_rate IS NULL OR p_rate NOT BETWEEN 100 AND 100000 OR p_follow IS NULL OR p_costs IS NULL THEN
        RAISE EXCEPTION 'which rate' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.wholesale_settings (tenant_id) VALUES (p_tenant_id) ON CONFLICT (tenant_id) DO NOTHING;
    SELECT * INTO c FROM public.wholesale_settings w WHERE w.tenant_id = p_tenant_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.wholesale_rates r WHERE r.id = p_id) THEN
        IF NOT EXISTS (SELECT 1 FROM public.wholesale_rates r WHERE r.id = p_id AND r.tenant_id = p_tenant_id) THEN
            RAISE EXCEPTION 'rate not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN jsonb_build_object('ok', true, 'id', p_id);
    END IF;
    IF c.usd_rate IS DISTINCT FROM p_from THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;

    v_price := CASE WHEN p_follow OR c.price_rate IS NULL THEN p_rate ELSE c.price_rate END;
    IF c.price_rate IS NULL THEN
        UPDATE public.wholesale_prices SET at_rate = p_rate WHERE tenant_id = p_tenant_id AND price IS NOT NULL;
    ELSIF p_costs AND v_price <> c.price_rate THEN
        IF public.can_see_product_cost(p_tenant_id) IS NOT TRUE THEN
            RAISE EXCEPTION 'not allowed to change what products cost' USING ERRCODE = '42501';
        END IF;
        -- One lock with new orders, so neither waits for the other half way.
        PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || p_tenant_id::text, 0));
        SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', x.product_id, 'variant_id', x.variant_id, 'from', x.cost, 'to', x.new_cost)), '[]'::jsonb)
          INTO v_costs
          FROM (SELECT o.*, round(o.cost * v_price / c.price_rate / 5) * 5 AS new_cost
                  FROM (SELECT p.id AS product_id, NULL::uuid AS variant_id, p.cost
                          FROM public.products p WHERE p.tenant_id = p_tenant_id AND p.id IN (SELECT i.product_id FROM public.wholesale_items(p_tenant_id) i)
                        UNION ALL
                        SELECT v.product_id, v.id, v.cost
                          FROM public.product_variants v WHERE v.tenant_id = p_tenant_id AND v.id IN (SELECT i.variant_id FROM public.wholesale_items(p_tenant_id) i)) o
                 WHERE o.cost > 0) x
         WHERE x.new_cost > 0 AND x.new_cost <> x.cost;
        PERFORM public.wholesale_put_costs(p_tenant_id, v_costs, false);
    END IF;

    INSERT INTO public.wholesale_rates (id, tenant_id, rate, costs, created_by, before)
    VALUES (p_id, p_tenant_id, p_rate, v_costs, auth.uid(),
            jsonb_build_object('usd_rate', c.usd_rate, 'usd_at', c.usd_at, 'price_rate', c.price_rate, 'percent_rate', c.percent_rate, 'usd_follow', c.usd_follow, 'usd_costs', c.usd_costs));
    UPDATE public.wholesale_settings
       SET usd_rate = p_rate, usd_at = now(), price_rate = v_price, percent_rate = coalesce(percent_rate, v_price),
           usd_follow = p_follow, usd_costs = p_costs, updated_at = now(), updated_by = auth.uid()
     WHERE tenant_id = p_tenant_id;
    RETURN jsonb_build_object('ok', true, 'id', p_id, 'costs', jsonb_array_length(v_costs));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_rate(uuid, uuid, integer, integer, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_rate(uuid, uuid, integer, integer, boolean, boolean) TO authenticated, service_role;

-- Writes the costs of a rate, or puts the old ones back. A cost someone changed
-- since then is theirs and stays.
CREATE OR REPLACE FUNCTION public.wholesale_put_costs(p_tenant_id uuid, p_costs jsonb, p_back boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    UPDATE public.products p SET cost = CASE WHEN p_back THEN x."from" ELSE x."to" END
      FROM jsonb_to_recordset(p_costs) x(product_id uuid, variant_id uuid, "from" numeric, "to" numeric)
     WHERE x.variant_id IS NULL AND p.id = x.product_id AND p.tenant_id = p_tenant_id AND p.cost = CASE WHEN p_back THEN x."to" ELSE x."from" END;
    UPDATE public.product_variants v SET cost = CASE WHEN p_back THEN x."from" ELSE x."to" END
      FROM jsonb_to_recordset(p_costs) x(product_id uuid, variant_id uuid, "from" numeric, "to" numeric)
     WHERE v.id = x.variant_id AND v.tenant_id = p_tenant_id AND v.cost = CASE WHEN p_back THEN x."to" ELSE x."from" END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_put_costs(uuid, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_put_costs(uuid, jsonb, boolean) TO service_role;

-- Takes the newest rate back: every price and cost is what it was before it. A
-- price he wrote after that rate stays as he wrote it.
CREATE OR REPLACE FUNCTION public.wholesale_undo_rate(p_tenant_id uuid, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    c     public.wholesale_settings%ROWTYPE;
    r     public.wholesale_rates%ROWTYPE;
    b     public.wholesale_settings%ROWTYPE;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO c FROM public.wholesale_settings w WHERE w.tenant_id = p_tenant_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.wholesale_rates w WHERE w.id = p_id AND w.tenant_id = p_tenant_id AND w.undone_at IS NOT NULL) THEN
        RETURN jsonb_build_object('ok', true, 'id', p_id);
    END IF;
    SELECT * INTO r FROM public.wholesale_rates w WHERE w.tenant_id = p_tenant_id AND w.undone_at IS NULL ORDER BY w.seq DESC LIMIT 1;
    IF r.id IS DISTINCT FROM p_id OR r.id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    b := jsonb_populate_record(c, r.before);

    IF b.price_rate IS NULL THEN
        UPDATE public.wholesale_prices SET at_rate = NULL WHERE tenant_id = p_tenant_id;
        b.percent_rate := NULL;
    ELSE
        UPDATE public.wholesale_prices SET at_rate = b.price_rate WHERE tenant_id = p_tenant_id AND at_rate = c.price_rate AND updated_at > r.at;
        IF c.percent_rate IS DISTINCT FROM b.percent_rate THEN
            -- The percent was written after that rate.
            b.percent_rate := b.price_rate;
        END IF;
    END IF;
    IF r.costs <> '[]'::jsonb THEN
        IF public.can_see_product_cost(p_tenant_id) IS NOT TRUE THEN
            RAISE EXCEPTION 'not allowed to change what products cost' USING ERRCODE = '42501';
        END IF;
        PERFORM pg_advisory_xact_lock(hashtextextended('create_order_atomic:' || p_tenant_id::text, 0));
        PERFORM public.wholesale_put_costs(p_tenant_id, r.costs, true);
    END IF;
    UPDATE public.wholesale_settings
       SET usd_rate = b.usd_rate, usd_at = b.usd_at, price_rate = b.price_rate, percent_rate = b.percent_rate,
           usd_follow = b.usd_follow, usd_costs = b.usd_costs, updated_at = now(), updated_by = auth.uid()
     WHERE tenant_id = p_tenant_id;
    UPDATE public.wholesale_rates SET undone_at = now() WHERE id = r.id;
    RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_undo_rate(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_undo_rate(uuid, uuid) TO authenticated, service_role;

-- 6. The stock pages and the notification center know them -----------------------------
-- As they are live, with the new lines added.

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
        UNION ALL
        -- Goods on trial left the shelf before anyone bought them: they are sold on the day of the count.
        SELECT m.at, 'sold', l.product_id, l.variant_id, NULL, l.qty, NULL, NULL
          FROM public.wholesale_moves m
          JOIN public.wholesale_lines l ON l.move_id = m.id
         WHERE m.tenant_id = p_tenant_id AND m.kind = 'sold' AND m.voided_at IS NULL
           AND m.at >= p_from AND m.at < p_to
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
        UNION ALL
        -- Goods on trial, on the day a count said they were sold.
        SELECT x.ref, l.qty, m.at
          FROM public.wholesale_moves m
          JOIN public.wholesale_lines l ON l.move_id = m.id
         CROSS JOIN LATERAL (VALUES (l.product_id::text), (l.variant_id::text)) x(ref)
         WHERE m.tenant_id = p_tenant_id AND m.kind = 'sold' AND m.voided_at IS NULL
           AND m.at >= v_now - interval '365 days'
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

-- What a shop does on its own page: a list it sent and a number it says is wrong
-- need him, a number it agreed on is news about money.
CREATE OR REPLACE FUNCTION public.notification_kind(p_type text, p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE
SET search_path TO ''
AS $$
    SELECT CASE
        WHEN p_type IN (
            'inventory.out_of_stock', 'inventory.low_stock', 'inventory.low', 'inventory.bulk_low', 'inventory.ad_low_stock',
            'order.sla_breached', 'order.customer_reply', 'order.shopper_request',
            'prime.returning', 'prime.cancelled', 'prime.price_changed', 'prime.partial', 'prime.ticket_reply',
            'delivery.export_failed',
            'finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed',
            'whatsapp.custom_rejected',
            'wholesale.asked', 'wholesale.differs'
        ) THEN 'attention'
        WHEN p_type IN ('order.created', 'customer.cart_recovered') THEN 'new_orders'
        WHEN p_type IN ('order.status_changed', 'order.updated', 'order.bulk_status_changed') THEN 'changes'
        WHEN p_type LIKE 'prime.%' OR p_type LIKE 'delivery.%' OR p_category = 'delivery' THEN 'delivery'
        WHEN p_category IN ('chat', 'team', 'support') THEN 'team'
        WHEN p_category = 'finance' OR p_type LIKE 'wallet.%' OR p_type LIKE 'billing.%' THEN 'money'
        ELSE 'other'
    END
$$;

-- «يحتاجك», as in 20261225094237, with two lines more: a list a shop sent, until
-- he answers it, and a shop that says the number is wrong, until the two agree.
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
                        WHEN c.type = 'inventory.ad_low_stock' THEN 'ad_stock:' || c.entity_id::text
                        ELSE coalesce(c.entity_id::text, c.id::text) END)
               c.*
        FROM candidates c
        ORDER BY CASE WHEN c.type IN ('finance.wallet_empty', 'finance.wallet_low', 'wallet.auto_refill_failed')
                      THEN 'wallet'
                        WHEN c.type = 'order.shopper_request' THEN 'asked:' || c.entity_id::text
                        WHEN c.type = 'inventory.ad_low_stock' THEN 'ad_stock:' || c.entity_id::text
                        ELSE coalesce(c.entity_id::text, c.id::text) END,
                 c.created_at DESC
    ),
    -- The products whose ad runs now, read only when a line asks for them.
    running AS (
        SELECT a.product_id, CASE WHEN a.closed THEN 0 ELSE greatest(a.free, 0) END AS pieces, a.closed
        FROM public.ads_live_products(v_tenant) a
        WHERE EXISTS (SELECT 1 FROM latest l WHERE l.type = 'inventory.ad_low_stock')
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
               CASE WHEN l.type = 'inventory.ad_low_stock' THEN l.payload || jsonb_build_object('stock', a.pieces, 'closed', a.closed)
                    WHEN p.id IS NOT NULL THEN l.payload || jsonb_build_object('stock', p.stock_quantity)
                    ELSE l.payload END,
               l.priority, l.created_at
        FROM latest l
        LEFT JOIN public.products p
               ON l.type LIKE 'inventory.%' AND p.id = l.entity_id AND p.tenant_id = v_tenant
        LEFT JOIN running a ON l.type = 'inventory.ad_low_stock' AND a.product_id = l.entity_id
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
            -- Until its ad stops or more pieces come in.
            WHEN l.type = 'inventory.ad_low_stock' THEN
                a.pieces <= (l.payload ->> 'stock')::integer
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
            WHEN l.type = 'wholesale.asked' THEN
                EXISTS (SELECT 1 FROM public.wholesale_asks w WHERE w.id = l.entity_id AND w.tenant_id = v_tenant AND w.status = 'waiting')
            WHEN l.type = 'wholesale.differs' THEN
                EXISTS (SELECT 1 FROM public.wholesale_shops w WHERE w.id = l.entity_id AND w.tenant_id = v_tenant AND w.differs_at IS NOT NULL)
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

