-- Wholesale round two, part 3 of 3: each shop's own page, the dollar, and the
-- stock pages and notification center that know them. The rules stand in part 1.

SET LOCAL lock_timeout = '4s';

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
