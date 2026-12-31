-- Wholesale («الجملة»), round four: the merchant's own side of the money.
--
--   * a supplier's bill becomes stock. What it cost to bring the goods here
--     (shipping, customs, porters) is spread over the pieces, so each one is
--     written at what it really cost at his door. The bill can be crossed out
--     again: the pieces leave the shelf and the costs go back;
--   * what he owes a supplier is kept in the money of the bill. A debt in
--     dollars is a debt in dollars, whatever the dollar does;
--   * what is in his hand, what the shops will bring and what he has to pay
--     stand on one line, so the day it runs short is seen weeks before;
--   * «I need ten million by Thursday»: the shops he asks, and what came since.
--
-- Purchase orders (packaging and supplies, on the Products page) stay as they
-- are: they know no dollar, no shipping, no debt and no way back.

SET LOCAL lock_timeout = '4s';

-- 1. Tables -----------------------------------------------------------------------

ALTER TABLE public.wholesale_settings
    -- What he had in his hand when he last wrote it, and what a day brings from
    -- his store and his till after its costs. NULL = never written.
    ADD COLUMN cash_amount bigint CHECK (cash_amount >= 0),
    ADD COLUMN cash_daily  bigint NOT NULL DEFAULT 0 CHECK (cash_daily >= 0),
    ADD COLUMN cash_day    date,
    -- Its place in the book: the payments after it are added to it.
    ADD COLUMN cash_seq    bigint,
    ADD CONSTRAINT wholesale_settings_cash CHECK ((cash_amount IS NULL) = (cash_day IS NULL) AND (cash_amount IS NULL) = (cash_seq IS NULL));

CREATE TABLE public.wholesale_suppliers (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    name       text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX wholesale_suppliers_one ON public.wholesale_suppliers (tenant_id, lower(btrim(name)));

-- What he owes: a supplier's bill with its goods, or only the debt.
CREATE TABLE public.wholesale_bills (
    id          uuid PRIMARY KEY,
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    supplier_id uuid NOT NULL REFERENCES public.wholesale_suppliers(id) ON DELETE CASCADE,
    seq         bigint NOT NULL DEFAULT nextval('public.wholesale_seq'),
    at          timestamptz NOT NULL DEFAULT now(),
    day         date NOT NULL,
    currency    text NOT NULL CHECK (currency IN ('usd', 'iqd')),
    -- The dollar the bill was counted at.
    rate        integer CHECK (rate BETWEEN 100 AND 100000),
    -- What the supplier is owed, in the bill's own money.
    total       numeric(14,2) NOT NULL CHECK (total > 0),
    due_on      date,
    note        text CHECK (char_length(note) <= 200),
    -- What it took to bring the goods here. Shipping is in the bill's money, the porters are paid in dinars.
    shipping    numeric(14,2) NOT NULL DEFAULT 0 CHECK (shipping >= 0),
    customs     numeric(4,1) NOT NULL DEFAULT 0 CHECK (customs BETWEEN 0 AND 100),
    work        bigint NOT NULL DEFAULT 0 CHECK (work >= 0),
    -- How the shipping and the porters are shared: by what a piece is worth, or the same on every piece.
    spread      text NOT NULL DEFAULT 'value' CHECK (spread IN ('value', 'piece')),
    -- [{product_id, variant_id, from, to}]: the costs it changed.
    costs       jsonb NOT NULL DEFAULT '[]'::jsonb,
    voided_at   timestamptz,
    -- The bill that was written in its place.
    replaced_by uuid REFERENCES public.wholesale_bills(id) ON DELETE SET NULL,
    rev         integer NOT NULL DEFAULT 1,
    created_by  uuid,
    CONSTRAINT wholesale_bills_rate CHECK ((currency = 'usd') = (rate IS NOT NULL))
);
CREATE INDEX wholesale_bills_tenant ON public.wholesale_bills (tenant_id, seq);
CREATE INDEX wholesale_bills_supplier ON public.wholesale_bills (supplier_id);
CREATE INDEX wholesale_bills_replaced ON public.wholesale_bills (replaced_by) WHERE replaced_by IS NOT NULL;

CREATE TABLE public.wholesale_bill_lines (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    bill_id    uuid NOT NULL REFERENCES public.wholesale_bills(id) ON DELETE CASCADE,
    -- NULL = something on the bill that he does not sell. It carries its share, and adds no stock.
    product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
    variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
    name       text NOT NULL,
    qty        integer NOT NULL CHECK (qty > 0),
    -- One piece, in the bill's own money. A carton's price shared by its pieces is not a round one.
    unit       numeric(14,4) NOT NULL CHECK (unit > 0),
    -- One piece at his door, in dinars.
    landed     integer NOT NULL CHECK (landed >= 0),
    -- This bill made the product.
    made       boolean NOT NULL DEFAULT false
);
CREATE INDEX wholesale_bill_lines_bill ON public.wholesale_bill_lines (bill_id);
CREATE INDEX wholesale_bill_lines_tenant ON public.wholesale_bill_lines (tenant_id);
CREATE INDEX wholesale_bill_lines_product ON public.wholesale_bill_lines (product_id);
CREATE INDEX wholesale_bill_lines_variant ON public.wholesale_bill_lines (variant_id) WHERE variant_id IS NOT NULL;

CREATE TABLE public.wholesale_bill_pays (
    id         uuid PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    bill_id    uuid NOT NULL REFERENCES public.wholesale_bills(id) ON DELETE CASCADE,
    seq        bigint NOT NULL DEFAULT nextval('public.wholesale_seq'),
    at         timestamptz NOT NULL DEFAULT now(),
    day        date NOT NULL,
    -- In the bill's money, and the dinars that left his hand.
    amount     numeric(14,2) NOT NULL CHECK (amount > 0),
    dinars     bigint NOT NULL CHECK (dinars > 0),
    voided_at  timestamptz,
    created_by uuid
);
CREATE INDEX wholesale_bill_pays_bill ON public.wholesale_bill_pays (bill_id);
CREATE INDEX wholesale_bill_pays_tenant ON public.wholesale_bill_pays (tenant_id, seq);

-- «I need this much by that day», and the shops he asked.
CREATE TABLE public.wholesale_goals (
    id         uuid PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    seq        bigint NOT NULL DEFAULT nextval('public.wholesale_seq'),
    at         timestamptz NOT NULL DEFAULT now(),
    amount     bigint NOT NULL CHECK (amount > 0),
    by_on      date NOT NULL,
    closed_at  timestamptz,
    created_by uuid
);
CREATE UNIQUE INDEX wholesale_goals_one ON public.wholesale_goals (tenant_id) WHERE closed_at IS NULL;
CREATE INDEX wholesale_goals_tenant ON public.wholesale_goals (tenant_id);
CREATE TABLE public.wholesale_goal_shops (
    goal_id uuid NOT NULL REFERENCES public.wholesale_goals(id) ON DELETE CASCADE,
    shop_id uuid NOT NULL REFERENCES public.wholesale_shops(id) ON DELETE CASCADE,
    amount  bigint NOT NULL CHECK (amount > 0),
    sent_on date,
    PRIMARY KEY (goal_id, shop_id)
);
CREATE INDEX wholesale_goal_shops_shop ON public.wholesale_goal_shops (shop_id);

ALTER TABLE public.wholesale_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_bill_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_bill_pays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_goal_shops ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wholesale_suppliers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_bills FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_bill_lines FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_bill_pays FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_goals FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_goal_shops FROM PUBLIC, anon, authenticated;

-- 2. Parts (not callable by members) -------------------------------------------------

-- As before, and goods off a supplier's bill came in: they are not a return,
-- and when the bill is crossed out they are not a sale.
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
        VALUES (r.product_id, p_tenant_id,
                CASE WHEN p_reason = 'manual:received' THEN 'received'
                     WHEN p_reason LIKE 'wholesale\_trial:%' OR p_reason LIKE 'wholesale\_bill:%' THEN 'adjusted'
                     WHEN r.delta < 0 THEN 'sold' ELSE 'returned' END,
                r.delta, v_after - r.delta, v_after, p_move_id::text, p_note, auth.uid()::text);
        INSERT INTO public.inventory_ledger (tenant_id, product_id, variant_id, order_id, delta_reserved, delta_stock, delta_open_box, reason)
        VALUES (p_tenant_id, r.product_id, r.variant_id, NULL, 0, r.delta, 0, p_reason);
    END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_stock_move(uuid, jsonb, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_stock_move(uuid, jsonb, text, uuid, text) TO service_role;

-- Writes changed costs, or puts the old ones back. A cost someone changed since
-- then is theirs and stays. «from» is NULL where none was written.
CREATE OR REPLACE FUNCTION public.wholesale_put_costs(p_tenant_id uuid, p_costs jsonb, p_back boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    UPDATE public.products p SET cost = CASE WHEN p_back THEN x."from" ELSE x."to" END
      FROM jsonb_to_recordset(p_costs) x(product_id uuid, variant_id uuid, "from" numeric, "to" numeric)
     WHERE x.variant_id IS NULL AND p.id = x.product_id AND p.tenant_id = p_tenant_id AND p.cost IS NOT DISTINCT FROM CASE WHEN p_back THEN x."to" ELSE x."from" END;
    UPDATE public.product_variants v SET cost = CASE WHEN p_back THEN x."from" ELSE x."to" END
      FROM jsonb_to_recordset(p_costs) x(product_id uuid, variant_id uuid, "from" numeric, "to" numeric)
     WHERE v.id = x.variant_id AND v.tenant_id = p_tenant_id AND v.cost IS NOT DISTINCT FROM CASE WHEN p_back THEN x."to" ELSE x."from" END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_put_costs(uuid, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_put_costs(uuid, jsonb, boolean) TO service_role;

-- A bill's goods as stock changes: p_sign 1 = on the shelf, -1 = off it.
CREATE OR REPLACE FUNCTION public.wholesale_bill_goods(p_bill_id uuid, p_sign integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', l.product_id, 'variant_id', l.variant_id, 'delta', p_sign * l.qty)), '[]'::jsonb)
      FROM public.wholesale_bill_lines l WHERE l.bill_id = p_bill_id AND l.product_id IS NOT NULL;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_bill_goods(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_bill_goods(uuid, integer) TO service_role;

-- The goods of a bill go on the shelf. A cost becomes the average of what was
-- there and what came; where none was written it becomes the new one. A size or
-- a colour gets a cost of its own. Call after wholesale_stock_short.
CREATE OR REPLACE FUNCTION public.wholesale_bill_in(p_tenant_id uuid, p_bill_id uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_costs jsonb;
BEGIN
    SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', x.product_id, 'variant_id', x.variant_id, 'from', x.own,
                       'to', greatest(1, round((x.stock * coalesce(x.cost, x.worth / x.qty) + x.worth) / (x.stock + x.qty))))), '[]'::jsonb)
      INTO v_costs
      FROM (SELECT c.product_id, c.variant_id, c.qty, c.worth,
                   CASE WHEN c.variant_id IS NULL THEN p.cost ELSE v.cost END AS own,
                   coalesce(nullif(v.cost, 0), nullif(p.cost, 0)) AS cost,
                   greatest(coalesce(CASE WHEN c.variant_id IS NULL THEN p.stock_quantity ELSE v.stock_quantity END, 0), 0) AS stock
              FROM (SELECT l.product_id, l.variant_id, sum(l.qty)::numeric AS qty, sum(l.qty::numeric * l.landed) AS worth
                      FROM public.wholesale_bill_lines l
                     WHERE l.bill_id = p_bill_id AND l.product_id IS NOT NULL
                     GROUP BY l.product_id, l.variant_id) c
              JOIN public.products p ON p.id = c.product_id AND p.tenant_id = p_tenant_id
              LEFT JOIN public.product_variants v ON v.id = c.variant_id AND v.tenant_id = p_tenant_id) x;
    PERFORM public.wholesale_put_costs(p_tenant_id, v_costs, false);
    PERFORM public.wholesale_stock_move(p_tenant_id, public.wholesale_bill_goods(p_bill_id, 1), 'manual:received', p_bill_id, p_note);
    UPDATE public.wholesale_bills SET costs = v_costs WHERE id = p_bill_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_bill_in(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_bill_in(uuid, uuid, text) TO service_role;

-- And off it again, with the costs as they were. Call after wholesale_stock_short.
CREATE OR REPLACE FUNCTION public.wholesale_bill_out(p_tenant_id uuid, p_bill_id uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    PERFORM public.wholesale_stock_move(p_tenant_id, public.wholesale_bill_goods(p_bill_id, -1), 'wholesale_bill:out', p_bill_id, p_note);
    PERFORM public.wholesale_put_costs(p_tenant_id, (SELECT b.costs FROM public.wholesale_bills b WHERE b.id = p_bill_id), true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_bill_out(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_bill_out(uuid, uuid, text) TO service_role;

-- The products a bill made and nobody finished yet go away with it, and come
-- back with it. One he already gave a price or put in his store is his.
CREATE OR REPLACE FUNCTION public.wholesale_bill_made(p_tenant_id uuid, p_bill_id uuid, p_away boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    UPDATE public.products p
       SET is_archived = p_away, status = CASE WHEN p_away THEN 'archived' ELSE 'draft' END
     WHERE p.tenant_id = p_tenant_id AND p.price = 0 AND p.status = CASE WHEN p_away THEN 'draft' ELSE 'archived' END
       AND p.id IN (SELECT l.product_id FROM public.wholesale_bill_lines l WHERE l.bill_id = p_bill_id AND l.made);
$function$;
REVOKE ALL ON FUNCTION public.wholesale_bill_made(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_bill_made(uuid, uuid, boolean) TO service_role;

-- 3. The supplier's bill ---------------------------------------------------------------

-- A bill, or only a debt when it has no lines:
--   {id, supplier, day, currency, rate, total, due_on, note, shipping, customs, work, spread,
--    lines: [{product_id, variant_id, name, qty, unit, made}],
--    paid: {id, amount} | null, replaces: uuid | null, rev: of the one it replaces}
-- A line with «made» makes the product under the id the app gave it: not in the
-- store and with no price until he finishes it. One piece costs, at his door,
-- its part of the bill, its customs, and its part of the shipping and the
-- porters. The same rule as landedCosts() in apps/platform/lib/wholesale/landed.ts.
CREATE OR REPLACE FUNCTION public.wholesale_save_bill(p_tenant_id uuid, p_bill jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    b          public.wholesale_bills%ROWTYPE;
    o          public.wholesale_bills%ROWTYPE;
    v_name     text := btrim(coalesce(p_bill->>'supplier', ''));
    v_lines    jsonb := coalesce(p_bill->'lines', '[]'::jsonb);
    v_replaces uuid := (p_bill->>'replaces')::uuid;
    v_paid     jsonb := p_bill->'paid';
    v_sum      numeric;
    v_pieces   numeric;
    v_rate     numeric;
    v_short    jsonb;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    b := jsonb_populate_record(NULL::public.wholesale_bills, p_bill - 'costs' - 'tenant_id' - 'rev');
    IF b.id IS NULL OR v_name = '' OR b.day IS NULL OR b.day NOT BETWEEN public.wholesale_today() - 400 AND public.wholesale_today()
       OR b.currency IS NULL OR b.total IS NULL OR b.total <= 0 OR (b.currency = 'usd') <> (b.rate IS NOT NULL) OR jsonb_typeof(v_lines) <> 'array' OR jsonb_array_length(v_lines) > 200
       OR b.due_on < b.day THEN
        RAISE EXCEPTION 'which bill' USING ERRCODE = '22023';
    END IF;
    IF b.currency = 'iqd' AND (b.total <> trunc(b.total) OR coalesce(b.shipping, 0) <> trunc(coalesce(b.shipping, 0))) THEN
        RAISE EXCEPTION 'dinars are whole' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(v_paid) = 'object' AND ((v_paid->>'amount')::numeric > b.total OR b.currency = 'iqd' AND (v_paid->>'amount')::numeric <> trunc((v_paid->>'amount')::numeric)) THEN
        RAISE EXCEPTION 'how much was paid' USING ERRCODE = '22023';
    END IF;
    IF v_lines <> '[]'::jsonb AND (public.can_see_product_cost(p_tenant_id) IS NOT TRUE OR public.has_tenant_permission(p_tenant_id, 'products.edit') IS NOT TRUE) THEN
        RAISE EXCEPTION 'not allowed to change what products cost' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) l(name text, qty integer, unit numeric)
                WHERE btrim(coalesce(l.name, '')) = '' OR l.qty IS NULL OR l.qty NOT BETWEEN 1 AND 1000000 OR l.unit IS NULL OR l.unit <= 0) THEN
        RAISE EXCEPTION 'a line needs a name, how many and a price' USING ERRCODE = '22023';
    END IF;

    -- One bill at a time in a shop.
    INSERT INTO public.wholesale_settings (tenant_id) VALUES (p_tenant_id) ON CONFLICT (tenant_id) DO NOTHING;
    PERFORM 1 FROM public.wholesale_settings w WHERE w.tenant_id = p_tenant_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.wholesale_bills w WHERE w.id = b.id) THEN
        IF NOT EXISTS (SELECT 1 FROM public.wholesale_bills w WHERE w.id = b.id AND w.tenant_id = p_tenant_id) THEN
            RAISE EXCEPTION 'bill not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN jsonb_build_object('ok', true, 'id', b.id);
    END IF;
    IF v_replaces IS NOT NULL THEN
        SELECT * INTO o FROM public.wholesale_bills w WHERE w.id = v_replaces AND w.tenant_id = p_tenant_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'bill not found' USING ERRCODE = 'P0002';
        END IF;
        IF o.voided_at IS NOT NULL OR o.rev IS DISTINCT FROM (p_bill->>'rev')::integer THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'changed');
        END IF;
        IF o.currency <> b.currency AND EXISTS (SELECT 1 FROM public.wholesale_bill_pays y WHERE y.bill_id = o.id AND y.voided_at IS NULL) THEN
            RAISE EXCEPTION 'it was already paid in the other money' USING ERRCODE = '22023';
        END IF;
        IF o.costs <> '[]'::jsonb AND public.can_see_product_cost(p_tenant_id) IS NOT TRUE THEN
            RAISE EXCEPTION 'not allowed to change what products cost' USING ERRCODE = '42501';
        END IF;
    END IF;

    -- Every line is one of his own goods, one of its sizes where it has sizes, or made here.
    IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) l(product_id uuid, variant_id uuid, made boolean)
                WHERE l.product_id IS NOT NULL
                  AND CASE WHEN EXISTS (SELECT 1 FROM public.products p WHERE p.id = l.product_id)
                           THEN NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = l.product_id AND p.tenant_id = p_tenant_id)
                                OR CASE WHEN l.variant_id IS NULL
                                        THEN EXISTS (SELECT 1 FROM public.product_variants v WHERE v.product_id = l.product_id)
                                        ELSE NOT EXISTS (SELECT 1 FROM public.product_variants v WHERE v.id = l.variant_id AND v.product_id = l.product_id AND v.tenant_id = p_tenant_id) END
                           ELSE l.made IS NOT TRUE OR l.variant_id IS NOT NULL END) THEN
        RAISE EXCEPTION 'not one of his goods' USING ERRCODE = '22023';
    END IF;

    -- What the bill before it put on the shelf leaves first: only what is still there can.
    v_short := public.wholesale_stock_short(p_tenant_id, public.wholesale_bill_goods(o.id, -1)
        || (SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', l.product_id, 'variant_id', l.variant_id, 'delta', l.qty)), '[]'::jsonb)
              FROM jsonb_to_recordset(v_lines) l(product_id uuid, variant_id uuid, qty integer)
             WHERE EXISTS (SELECT 1 FROM public.products p WHERE p.id = l.product_id)));
    IF v_short <> '[]'::jsonb THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'short', 'items', v_short);
    END IF;

    INSERT INTO public.products (id, tenant_id, name, price, status, is_visible, product_type)
    SELECT DISTINCT ON (l.product_id) l.product_id, p_tenant_id, left(btrim(l.name), 200), 0, 'draft', false, 'physical'
      FROM jsonb_to_recordset(v_lines) l(product_id uuid, name text, made boolean)
     WHERE l.made AND l.product_id IS NOT NULL
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.wholesale_suppliers (tenant_id, name) VALUES (p_tenant_id, v_name)
    ON CONFLICT (tenant_id, lower(btrim(name))) DO UPDATE SET name = excluded.name
    RETURNING id INTO b.supplier_id;

    v_rate := coalesce(b.rate, 1);
    INSERT INTO public.wholesale_bills (id, tenant_id, supplier_id, day, currency, rate, total, due_on, note, shipping, customs, work, spread, created_by)
    VALUES (b.id, p_tenant_id, b.supplier_id, b.day, b.currency, b.rate, b.total, b.due_on, nullif(btrim(b.note), ''),
            coalesce(b.shipping, 0), coalesce(b.customs, 0), coalesce(b.work, 0), coalesce(b.spread, 'value'), auth.uid())
    RETURNING * INTO b;

    SELECT sum(l.qty * l.unit), sum(l.qty) INTO v_sum, v_pieces FROM jsonb_to_recordset(v_lines) l(qty integer, unit numeric);
    INSERT INTO public.wholesale_bill_lines (tenant_id, bill_id, product_id, variant_id, name, qty, unit, landed, made)
    SELECT p_tenant_id, b.id, l.product_id, l.variant_id, left(btrim(l.name), 200), l.qty, l.unit,
           round(l.unit * b.total * v_rate / v_sum * (1 + b.customs / 100)
                 + (b.shipping * v_rate + b.work) * CASE b.spread WHEN 'piece' THEN 1 / v_pieces ELSE l.unit / v_sum END),
           coalesce(l.made, false) AND l.product_id IS NOT NULL
      FROM jsonb_to_recordset(v_lines) l(product_id uuid, variant_id uuid, name text, qty integer, unit numeric, made boolean);

    IF o.id IS NOT NULL THEN
        PERFORM public.wholesale_bill_out(p_tenant_id, o.id, v_name);
        UPDATE public.wholesale_bills SET voided_at = now(), replaced_by = b.id, rev = rev + 1 WHERE id = o.id;
        UPDATE public.wholesale_bill_pays SET bill_id = b.id WHERE bill_id = o.id;
        -- A product the old bill made and the new one does not name goes away with it.
        UPDATE public.wholesale_bill_lines l SET made = false
         WHERE l.bill_id = o.id AND l.product_id IN (SELECT n.product_id FROM public.wholesale_bill_lines n WHERE n.bill_id = b.id);
        PERFORM public.wholesale_bill_made(p_tenant_id, o.id, true);
    END IF;
    PERFORM public.wholesale_bill_in(p_tenant_id, b.id, v_name);

    IF jsonb_typeof(v_paid) = 'object' AND (v_paid->>'amount')::numeric > 0 THEN
        INSERT INTO public.wholesale_bill_pays (id, tenant_id, bill_id, day, amount, dinars, created_by)
        VALUES ((v_paid->>'id')::uuid, p_tenant_id, b.id, public.wholesale_today(), (v_paid->>'amount')::numeric, round((v_paid->>'amount')::numeric * v_rate), auth.uid());
    END IF;
    RETURN jsonb_build_object('ok', true, 'id', b.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_bill(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_bill(uuid, jsonb) TO authenticated, service_role;

-- One bill with its goods and what was paid on it.
CREATE OR REPLACE FUNCTION public.wholesale_bill(p_tenant_id uuid, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_bill jsonb;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT jsonb_build_object(
               'today', public.wholesale_today(), 'usd_rate', (SELECT c.usd_rate FROM public.wholesale_settings c WHERE c.tenant_id = p_tenant_id),
               'id', b.id, 'supplier', s.name, 'day', b.day, 'currency', b.currency, 'rate', b.rate, 'total', b.total, 'due_on', b.due_on, 'note', b.note,
               'shipping', b.shipping, 'customs', b.customs, 'work', b.work, 'spread', b.spread, 'voided', b.voided_at IS NOT NULL, 'replaced', b.replaced_by IS NOT NULL, 'rev', b.rev,
               'lines', (SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', l.product_id, 'variant_id', l.variant_id, 'name', l.name, 'qty', l.qty, 'unit', l.unit,
                                    'landed', l.landed, 'made', l.made, 'image', coalesce(v.image_url, p.image_url),
                                    -- What the piece is written at now, and whether it still waits for a price.
                                    'cost', round(coalesce(nullif(v.cost, 0), nullif(p.cost, 0))),
                                    'unpriced', p.id IS NOT NULL AND coalesce(v.price, p.website_price, p.price, 0) = 0) ORDER BY l.id), '[]'::jsonb)
                           FROM public.wholesale_bill_lines l
                           LEFT JOIN public.products p ON p.id = l.product_id
                           LEFT JOIN public.product_variants v ON v.id = l.variant_id
                          WHERE l.bill_id = b.id),
               'pays', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'day', y.day, 'amount', y.amount, 'dinars', y.dinars) ORDER BY y.seq), '[]'::jsonb)
                          FROM public.wholesale_bill_pays y WHERE y.bill_id = b.id AND y.voided_at IS NULL))
      INTO v_bill
      FROM public.wholesale_bills b JOIN public.wholesale_suppliers s ON s.id = b.supplier_id
     WHERE b.id = p_id AND b.tenant_id = p_tenant_id;
    IF v_bill IS NULL THEN
        RAISE EXCEPTION 'bill not found' USING ERRCODE = 'P0002';
    END IF;
    RETURN v_bill;
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_bill(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_bill(uuid, uuid) TO authenticated, service_role;

-- Crosses a bill out, goods and debt, or brings it back. Pieces that were sold
-- since then cannot leave the shelf: it says which.
CREATE OR REPLACE FUNCTION public.wholesale_void_bill(p_tenant_id uuid, p_id uuid, p_void boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    b       public.wholesale_bills%ROWTYPE;
    v_name  text;
    v_short jsonb;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    PERFORM 1 FROM public.wholesale_settings w WHERE w.tenant_id = p_tenant_id FOR UPDATE;
    SELECT * INTO b FROM public.wholesale_bills w WHERE w.id = p_id AND w.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND OR p_void IS NULL THEN
        RAISE EXCEPTION 'bill not found' USING ERRCODE = 'P0002';
    END IF;
    IF (b.voided_at IS NOT NULL) = p_void THEN
        RETURN jsonb_build_object('ok', true, 'id', b.id);
    END IF;
    IF b.replaced_by IS NOT NULL THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    IF b.costs <> '[]'::jsonb AND (public.can_see_product_cost(p_tenant_id) IS NOT TRUE OR public.has_tenant_permission(p_tenant_id, 'products.edit') IS NOT TRUE) THEN
        RAISE EXCEPTION 'not allowed to change what products cost' USING ERRCODE = '42501';
    END IF;
    SELECT s.name INTO v_name FROM public.wholesale_suppliers s WHERE s.id = b.supplier_id;
    v_short := public.wholesale_stock_short(p_tenant_id, public.wholesale_bill_goods(b.id, CASE WHEN p_void THEN -1 ELSE 1 END));
    IF v_short <> '[]'::jsonb THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'short', 'items', v_short);
    END IF;
    IF p_void THEN
        PERFORM public.wholesale_bill_out(p_tenant_id, b.id, v_name);
        PERFORM public.wholesale_bill_made(p_tenant_id, b.id, true);
    ELSE
        PERFORM public.wholesale_bill_made(p_tenant_id, b.id, false);
        PERFORM public.wholesale_bill_in(p_tenant_id, b.id, v_name);
    END IF;
    UPDATE public.wholesale_bills SET voided_at = CASE WHEN p_void THEN now() END, rev = rev + 1 WHERE id = b.id;
    RETURN jsonb_build_object('ok', true, 'id', b.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_void_bill(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_void_bill(uuid, uuid, boolean) TO authenticated, service_role;

-- The supplier waits until another day. NULL = no day was said.
CREATE OR REPLACE FUNCTION public.wholesale_set_bill_due(p_tenant_id uuid, p_id uuid, p_due_on date DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    UPDATE public.wholesale_bills b SET due_on = p_due_on
     WHERE b.id = p_id AND b.tenant_id = p_tenant_id AND b.voided_at IS NULL AND (p_due_on IS NULL OR p_due_on BETWEEN b.day AND public.wholesale_today() + 730);
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_set_bill_due(uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_set_bill_due(uuid, uuid, date) TO authenticated, service_role;

-- He paid the supplier, all of it or a part, in the bill's money. p_rate is the
-- dollar he paid it at: it says how many dinars left his hand.
CREATE OR REPLACE FUNCTION public.wholesale_pay_bill(p_tenant_id uuid, p_id uuid, p_bill_id uuid, p_amount numeric, p_rate integer DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    b      public.wholesale_bills%ROWTYPE;
    v_left numeric;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_rate NOT BETWEEN 100 AND 100000 THEN
        RAISE EXCEPTION 'how much' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO b FROM public.wholesale_bills w WHERE w.id = p_bill_id AND w.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'bill not found' USING ERRCODE = 'P0002';
    END IF;
    IF EXISTS (SELECT 1 FROM public.wholesale_bill_pays y WHERE y.id = p_id) THEN
        IF NOT EXISTS (SELECT 1 FROM public.wholesale_bill_pays y WHERE y.id = p_id AND y.bill_id = b.id) THEN
            RAISE EXCEPTION 'payment not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN jsonb_build_object('ok', true, 'id', p_id);
    END IF;
    IF b.currency = 'iqd' AND p_amount <> trunc(p_amount) THEN
        RAISE EXCEPTION 'dinars are whole' USING ERRCODE = '22023';
    END IF;
    SELECT b.total - coalesce(sum(y.amount), 0) INTO v_left FROM public.wholesale_bill_pays y WHERE y.bill_id = b.id AND y.voided_at IS NULL;
    -- Someone paid it, crossed it out or wrote it again meanwhile.
    IF b.voided_at IS NOT NULL OR p_amount > v_left THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    INSERT INTO public.wholesale_bill_pays (id, tenant_id, bill_id, day, amount, dinars, created_by)
    VALUES (p_id, p_tenant_id, b.id, public.wholesale_today(), p_amount, greatest(1, round(p_amount * CASE b.currency WHEN 'usd' THEN coalesce(p_rate, b.rate) ELSE 1 END)), auth.uid());
    RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_pay_bill(uuid, uuid, uuid, numeric, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_pay_bill(uuid, uuid, uuid, numeric, integer) TO authenticated, service_role;

-- That payment was a mistake, or it was right after all.
CREATE OR REPLACE FUNCTION public.wholesale_void_bill_pay(p_tenant_id uuid, p_id uuid, p_void boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    y public.wholesale_bill_pays%ROWTYPE;
    b public.wholesale_bills%ROWTYPE;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO y FROM public.wholesale_bill_pays w WHERE w.id = p_id AND w.tenant_id = p_tenant_id;
    IF NOT FOUND OR p_void IS NULL THEN
        RAISE EXCEPTION 'payment not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO b FROM public.wholesale_bills w WHERE w.id = y.bill_id FOR UPDATE;
    IF NOT p_void AND b.total < y.amount + (SELECT coalesce(sum(o.amount), 0) FROM public.wholesale_bill_pays o WHERE o.bill_id = b.id AND o.voided_at IS NULL AND o.id <> y.id) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    UPDATE public.wholesale_bill_pays SET voided_at = CASE WHEN p_void THEN coalesce(voided_at, now()) END WHERE id = y.id;
    RETURN jsonb_build_object('ok', true, 'id', y.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_void_bill_pay(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_void_bill_pay(uuid, uuid, boolean) TO authenticated, service_role;

-- 4. What he has and what he needs -----------------------------------------------------

-- What is in his hand now, and what a day brings from his store and his till.
CREATE OR REPLACE FUNCTION public.wholesale_set_cash(p_tenant_id uuid, p_amount bigint, p_daily bigint DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.wholesale_settings (tenant_id) VALUES (p_tenant_id) ON CONFLICT (tenant_id) DO NOTHING;
    UPDATE public.wholesale_settings
       SET cash_amount = p_amount, cash_daily = coalesce(p_daily, 0),
           cash_day = CASE WHEN p_amount IS NOT NULL THEN public.wholesale_today() END,
           cash_seq = CASE WHEN p_amount IS NOT NULL THEN nextval('public.wholesale_seq') END,
           updated_at = now(), updated_by = auth.uid()
     WHERE tenant_id = p_tenant_id;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_set_cash(uuid, bigint, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_set_cash(uuid, bigint, bigint) TO authenticated, service_role;

-- What the shops owe him with its day, what he owes with its day, what is in his
-- hand, how each shop usually pays, and the money he is collecting now.
CREATE OR REPLACE FUNCTION public.wholesale_sides(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_today date := public.wholesale_today();
    c       public.wholesale_settings%ROWTYPE;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO c FROM public.wholesale_settings w WHERE w.tenant_id = p_tenant_id;
    RETURN (
        WITH pays AS MATERIALIZED (
            SELECT m.shop_id, m.day, m.seq, m.amount FROM public.wholesale_moves m
             WHERE m.tenant_id = p_tenant_id AND m.kind = 'pay' AND m.voided_at IS NULL
        ), paid AS (
            SELECT y.bill_id, sum(y.amount) AS amount, max(y.day) AS last_on FROM public.wholesale_bill_pays y
             WHERE y.tenant_id = p_tenant_id AND y.voided_at IS NULL GROUP BY y.bill_id
        )
        SELECT jsonb_build_object(
            'today', v_today,
            'rate', c.usd_rate,
            'cash', CASE WHEN c.cash_amount IS NOT NULL THEN jsonb_build_object('day', c.cash_day, 'daily', c.cash_daily,
                        'now', c.cash_amount + c.cash_daily * (v_today - c.cash_day)
                               + coalesce((SELECT sum(p.amount) FROM pays p WHERE p.seq > c.cash_seq), 0)
                               - coalesce((SELECT sum(y.dinars) FROM public.wholesale_bill_pays y WHERE y.tenant_id = p_tenant_id AND y.voided_at IS NULL AND y.seq > c.cash_seq), 0)) END,
            'debts', (SELECT coalesce(jsonb_agg(jsonb_build_object('shop_id', b.shop_id, 'owed', b.owed, 'day', b.day,
                                'due_on', coalesce((SELECT m.due_on FROM public.wholesale_moves m WHERE m.id = b.move_id), b.day + 30)) ORDER BY b.day, b.seq), '[]'::jsonb)
                        FROM public.wholesale_book(p_tenant_id, NULL) b
                        JOIN public.wholesale_shops s ON s.id = b.shop_id AND s.archived_at IS NULL
                       WHERE b.owed > 0),
            -- How a shop pays: its last eight days with a payment.
            'habits', (SELECT coalesce(jsonb_agg(jsonb_build_object('shop_id', h.shop_id, 'pays', h.pays, 'usual', h.usual, 'most', h.most, 'gap', h.gap)), '[]'::jsonb)
                         FROM (SELECT d.shop_id, count(*) AS pays, round(percentile_cont(0.5) WITHIN GROUP (ORDER BY d.amount))::bigint AS usual, max(d.amount) AS most,
                                      CASE WHEN count(*) >= 3 THEN round((max(d.day) - min(d.day))::numeric / (count(*) - 1))::integer END AS gap
                                 FROM (SELECT x.shop_id, x.day, sum(x.amount)::bigint AS amount, row_number() OVER (PARTITION BY x.shop_id ORDER BY x.day DESC) AS k
                                         FROM pays x GROUP BY x.shop_id, x.day) d
                                WHERE d.k <= 8 GROUP BY d.shop_id) h),
            'suppliers', (SELECT coalesce(jsonb_agg(s.name ORDER BY s.created_at DESC), '[]'::jsonb) FROM public.wholesale_suppliers s WHERE s.tenant_id = p_tenant_id),
            -- What is still owed, and the last twenty that were paid.
            'bills', (SELECT coalesce(jsonb_agg(x.bill ORDER BY x.paid_on DESC NULLS FIRST, x.due_on NULLS LAST, x.seq), '[]'::jsonb)
                        FROM (SELECT b.seq, b.due_on, CASE WHEN coalesce(p.amount, 0) >= b.total THEN p.last_on END AS paid_on,
                                     row_number() OVER (PARTITION BY coalesce(p.amount, 0) >= b.total ORDER BY b.seq DESC) AS k,
                                     jsonb_build_object('id', b.id, 'supplier', s.name, 'day', b.day, 'currency', b.currency, 'rate', b.rate, 'total', b.total, 'paid', coalesce(p.amount, 0),
                                         'due_on', b.due_on, 'paid_on', CASE WHEN coalesce(p.amount, 0) >= b.total THEN p.last_on END,
                                         'pieces', (SELECT coalesce(sum(l.qty), 0) FROM public.wholesale_bill_lines l WHERE l.bill_id = b.id)) AS bill
                                FROM public.wholesale_bills b
                                JOIN public.wholesale_suppliers s ON s.id = b.supplier_id
                                LEFT JOIN paid p ON p.bill_id = b.id
                               WHERE b.tenant_id = p_tenant_id AND b.voided_at IS NULL) x
                       WHERE x.paid_on IS NULL OR x.k <= 20),
            'goal', (SELECT jsonb_build_object('id', g.id, 'day', (g.at AT TIME ZONE 'Asia/Baghdad')::date, 'amount', g.amount, 'by_on', g.by_on,
                                'got', coalesce((SELECT sum(p.amount) FROM pays p WHERE p.seq > g.seq), 0),
                                'shops', (SELECT coalesce(jsonb_agg(jsonb_build_object('shop_id', w.shop_id, 'amount', w.amount, 'sent_on', w.sent_on,
                                                    -- Goes under the message, for a shop whose own page is open.
                                                    'link_code', CASE WHEN s.link_closed_at IS NULL AND public.has_tenant_permission(p_tenant_id, 'system.financials.edit') THEN s.link_code END,
                                                    'got', coalesce((SELECT sum(p.amount) FROM pays p WHERE p.shop_id = w.shop_id AND p.seq > g.seq), 0)) ORDER BY w.amount DESC, w.shop_id), '[]'::jsonb)
                                            FROM public.wholesale_goal_shops w JOIN public.wholesale_shops s ON s.id = w.shop_id WHERE w.goal_id = g.id))
                       FROM public.wholesale_goals g WHERE g.tenant_id = p_tenant_id AND g.closed_at IS NULL)));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_sides(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_sides(uuid) TO authenticated, service_role;

-- He needs this much by that day, and these are the shops he asks:
-- p_shops [{shop_id, amount}]. It takes the place of the one before it.
CREATE OR REPLACE FUNCTION public.wholesale_save_goal(p_tenant_id uuid, p_id uuid, p_amount bigint, p_by_on date, p_shops jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_by_on IS NULL OR p_by_on NOT BETWEEN public.wholesale_today() AND public.wholesale_today() + 90
       OR p_shops IS NULL OR jsonb_typeof(p_shops) <> 'array' OR jsonb_array_length(p_shops) NOT BETWEEN 1 AND 200 THEN
        RAISE EXCEPTION 'how much, by when, from whom' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_shops) x(shop_id uuid, amount bigint)
                WHERE x.amount IS NULL OR x.amount <= 0 OR NOT EXISTS (SELECT 1 FROM public.wholesale_shops s WHERE s.id = x.shop_id AND s.tenant_id = p_tenant_id)) THEN
        RAISE EXCEPTION 'not one of his shops' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.wholesale_settings (tenant_id) VALUES (p_tenant_id) ON CONFLICT (tenant_id) DO NOTHING;
    PERFORM 1 FROM public.wholesale_settings w WHERE w.tenant_id = p_tenant_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.wholesale_goals g WHERE g.id = p_id) THEN
        IF NOT EXISTS (SELECT 1 FROM public.wholesale_goals g WHERE g.id = p_id AND g.tenant_id = p_tenant_id) THEN
            RAISE EXCEPTION 'goal not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN jsonb_build_object('ok', true, 'id', p_id);
    END IF;
    UPDATE public.wholesale_goals SET closed_at = now() WHERE tenant_id = p_tenant_id AND closed_at IS NULL;
    INSERT INTO public.wholesale_goals (id, tenant_id, amount, by_on, created_by) VALUES (p_id, p_tenant_id, p_amount, p_by_on, auth.uid());
    INSERT INTO public.wholesale_goal_shops (goal_id, shop_id, amount)
    SELECT p_id, x.shop_id, sum(x.amount) FROM jsonb_to_recordset(p_shops) x(shop_id uuid, amount bigint) GROUP BY x.shop_id;
    RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_goal(uuid, uuid, bigint, date, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_goal(uuid, uuid, bigint, date, jsonb) TO authenticated, service_role;

-- The message to a shop went ('sent'); he is done with it ('close'), and the way back ('open').
CREATE OR REPLACE FUNCTION public.wholesale_mark_goal(p_tenant_id uuid, p_id uuid, p_what text, p_shop_id uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_what IS NULL OR p_what NOT IN ('sent', 'close', 'open') THEN
        RAISE EXCEPTION 'unknown step' USING ERRCODE = '22023';
    END IF;
    PERFORM 1 FROM public.wholesale_settings w WHERE w.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT EXISTS (SELECT 1 FROM public.wholesale_goals g WHERE g.id = p_id AND g.tenant_id = p_tenant_id) THEN
        RAISE EXCEPTION 'goal not found' USING ERRCODE = 'P0002';
    END IF;
    IF p_what = 'sent' THEN
        UPDATE public.wholesale_goal_shops w SET sent_on = public.wholesale_today() WHERE w.goal_id = p_id AND w.shop_id = p_shop_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
        END IF;
        UPDATE public.wholesale_shops s SET reminded_on = public.wholesale_today() WHERE s.id = p_shop_id AND s.tenant_id = p_tenant_id;
    ELSIF p_what = 'open' AND EXISTS (SELECT 1 FROM public.wholesale_goals g WHERE g.tenant_id = p_tenant_id AND g.closed_at IS NULL AND g.id <> p_id) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    ELSE
        UPDATE public.wholesale_goals SET closed_at = CASE p_what WHEN 'close' THEN coalesce(closed_at, now()) END WHERE id = p_id;
    END IF;
    RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_mark_goal(uuid, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_mark_goal(uuid, uuid, text, uuid) TO authenticated, service_role;
