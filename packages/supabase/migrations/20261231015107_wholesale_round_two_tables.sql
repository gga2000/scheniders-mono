-- Wholesale («الجملة»), round two, part 1 of 3: each shop's own link, goods on
-- trial (تصريف), and prices that move with the dollar.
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
