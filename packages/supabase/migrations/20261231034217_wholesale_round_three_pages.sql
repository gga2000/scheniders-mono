-- Wholesale round three, part 2 of 2: the pages of rounds one and two, now with
-- the shutter, the steps and the new goods. The rules stand in part 1.

SET LOCAL lock_timeout = '4s';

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

    WITH plans AS MATERIALIZED (
        SELECT * FROM public.wholesale_plan_state(p_tenant_id, NULL)
    ), book AS MATERIALIZED (
        -- While a plan is kept, the debts in it are not late: only its steps can be.
        SELECT b.shop_id, b.kind, b.day, b.seq, b.adds, b.balance, b.owed,
               b.late AND NOT EXISTS (SELECT 1 FROM plans p WHERE p.shop_id = b.shop_id AND p.agreed_on IS NOT NULL AND b.seq < p.seq) AS late
          FROM public.wholesale_book(p_tenant_id, NULL) b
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
               'balance', coalesce(p.balance, 0),
               'late', coalesce(p.late, 0) + CASE WHEN l.agreed_on IS NOT NULL THEN l.late ELSE 0 END,
               'late_since', least(p.late_since, CASE WHEN l.agreed_on IS NOT NULL AND l.late > 0 THEN l.next_on END), 'oldest', p.oldest,
               'plan', CASE WHEN l.still > 0 THEN to_jsonb(l) - 'shop_id' - 'seq' END,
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
      LEFT JOIN plans l ON l.shop_id = s.id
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
        -- The shutter: down since, and until when the shops were told.
        'shut', (SELECT jsonb_build_object('at', c.shut_at, 'until', c.shut_until) FROM public.wholesale_settings c WHERE c.tenant_id = p_tenant_id AND c.shut_at IS NOT NULL),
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
    -- The debts before this place in the book come down in agreed steps.
    v_plan_seq bigint;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO s FROM public.wholesale_shops w WHERE w.id = p_shop_id AND w.tenant_id = p_tenant_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT p.seq INTO v_plan_seq FROM public.wholesale_plan_state(p_tenant_id, p_shop_id) p WHERE p.agreed_on IS NOT NULL;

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
               'balance', b.balance, 'owed', coalesce(b.owed, 0), 'late', coalesce(b.late, false) AND n.seq >= coalesce(v_plan_seq, 0),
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
        'plan', public.wholesale_plan_card(p_tenant_id, p_shop_id),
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
    v_shut boolean;
    v_page jsonb;
BEGIN
    SELECT * INTO s FROM public.wholesale_link_shop(p_tenant_id, p_code);
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;
    v_shut := EXISTS (SELECT 1 FROM public.wholesale_settings c WHERE c.tenant_id = p_tenant_id AND c.shut_at IS NOT NULL);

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
                                'waiting', a.status = 'waiting', 'note', a.note,
                                -- With the photos: while the shutter is down the goods are not here to take them from.
                                'lines', (SELECT coalesce(jsonb_agg(q.line || jsonb_build_object('image', coalesce(v.image_url, p.image_url)) ORDER BY q.place), '[]'::jsonb)
                                            FROM jsonb_array_elements(a.lines) WITH ORDINALITY q(line, place)
                                            LEFT JOIN public.products p ON p.id = (q.line->>'product_id')::uuid
                                            LEFT JOIN public.product_variants v ON v.id = (q.line->>'variant_id')::uuid)) ORDER BY a.at DESC), '[]'::jsonb)
                   FROM public.wholesale_asks a
                  WHERE a.shop_id = s.id
                    AND (a.status = 'waiting' OR a.at > now() - interval '14 days' AND (a.status = 'declined' OR a.status = 'accepted' AND NOT EXISTS (
                            SELECT 1 FROM public.wholesale_moves m WHERE m.id = a.move_id AND m.voided_at IS NULL)))),
        'trial', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'image', coalesce(v.image_url, p.image_url), 'price', t.price, 'pieces', t.pieces)
                                ORDER BY t.pieces::bigint * t.price DESC, t.name), '[]'::jsonb)
                    FROM public.wholesale_trial(p_tenant_id, s.id) t
                    LEFT JOIN public.products p ON p.id = t.product_id
                    LEFT JOIN public.product_variants v ON v.id = t.variant_id),
        'plan', public.wholesale_plan_card(p_tenant_id, s.id),
        -- The shutter is down: no goods and no prices, and when he is back. NULL once that time has passed.
        'shut', CASE WHEN v_shut THEN (SELECT jsonb_build_object('until', CASE WHEN c.shut_until > now() THEN c.shut_until END) FROM public.wholesale_settings c WHERE c.tenant_id = p_tenant_id) END,
        'bulk_dozens', (SELECT r.bulk_dozens FROM public.wholesale_rules(p_tenant_id) r),
        'goods', (SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', o.product_id, 'variant_id', o.variant_id, 'name', o.name, 'image', o.image,
                                'price', o.price, 'bulk_price', o.bulk_price, 'dozens', o.dozens, 'in_stock', o.in_stock, 'had', o.had, 'fresh', n.product_id IS NOT NULL) ORDER BY o.place), '[]'::jsonb)
                    FROM public.wholesale_link_goods(p_tenant_id, s.id) o
                    LEFT JOIN (SELECT DISTINCT g.product_id, g.variant_id
                                 FROM public.wholesale_fresh_shops w
                                 JOIN public.wholesale_fresh f ON f.id = w.fresh_id AND f.taken_back_at IS NULL AND f.at > now() - interval '14 days'
                                CROSS JOIN LATERAL jsonb_to_recordset(f.goods) g(product_id uuid, variant_id uuid)
                                WHERE w.shop_id = s.id) n ON n.product_id = o.product_id AND n.variant_id IS NOT DISTINCT FROM o.variant_id
                   WHERE NOT v_shut AND o.place <= 1500))
      INTO v_page;
    RETURN v_page;
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_link_open(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_link_open(uuid, text) TO service_role;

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
    IF EXISTS (SELECT 1 FROM public.wholesale_settings c WHERE c.tenant_id = p_tenant_id AND c.shut_at IS NOT NULL) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'shut');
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
