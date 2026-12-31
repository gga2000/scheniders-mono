-- Wholesale round two, part 2 of 3: the functions of round one, now with goods
-- on trial, the shops' links and the dollar. The rules stand in part 1.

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
