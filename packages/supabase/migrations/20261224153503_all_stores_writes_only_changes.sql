-- The nightly "all stores" recount wrote every customer again each night, about
-- 50 s of index writes at 500 shops, and TRUNCATE kept the staff pages waiting.
-- Same numbers: they are worked out on the side, then only what differs is written.

CREATE OR REPLACE FUNCTION public.admin_customers_rebuild(_seed text[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    _changed integer;
    _people integer;
BEGIN
    -- Work tables live until the end of the transaction; a second call in the
    -- same transaction (a join, then a refresh) reuses them.
    IF to_regclass('pg_temp._acr_nodes') IS NULL THEN
        CREATE TEMP TABLE _acr_nodes (phone text PRIMARY KEY, label text NOT NULL) ON COMMIT DROP;
        CREATE TEMP TABLE _acr_edges (a text NOT NULL, b text NOT NULL) ON COMMIT DROP;
        CREATE TEMP TABLE _acr_old (person_key text PRIMARY KEY) ON COMMIT DROP;
        CREATE TEMP TABLE _acr_orders (
            person_key text NOT NULL, tenant_id uuid NOT NULL, created_at timestamptz NOT NULL,
            name text, city text, gov text, price numeric, status text, is_return boolean
        ) ON COMMIT DROP;
        CREATE TEMP TABLE _acr_shops (LIKE public.admin_customer_person_shops) ON COMMIT DROP;
        CREATE TEMP TABLE _acr_people (LIKE public.admin_customer_people) ON COMMIT DROP;
    END IF;
    TRUNCATE _acr_nodes, _acr_edges, _acr_old, _acr_orders, _acr_shops, _acr_people;

    IF _seed IS NULL THEN
        INSERT INTO _acr_nodes (phone, label)
        SELECT k, k FROM (
            SELECT k1 AS k FROM public.admin_customer_order_keys
            UNION SELECT k2 FROM public.admin_customer_order_keys WHERE k2 IS NOT NULL
        ) x;
        INSERT INTO _acr_old SELECT person_key FROM public.admin_customer_people;
    ELSE
        INSERT INTO _acr_old
        SELECT DISTINCT p.person_key FROM public.admin_customer_phones p WHERE p.phone = ANY (_seed);

        INSERT INTO _acr_nodes (phone, label)
        WITH RECURSIVE start AS (
            SELECT unnest(_seed) AS phone
            UNION
            SELECT p.phone FROM public.admin_customer_phones p JOIN _acr_old o ON o.person_key = p.person_key
        ),
        closure(phone) AS (
            SELECT phone FROM start WHERE phone IS NOT NULL
            UNION
            SELECT n.other
              FROM closure c
              CROSS JOIN LATERAL (
                  SELECT k.k2 AS other FROM public.admin_customer_order_keys k WHERE k.k1 = c.phone AND k.k2 IS NOT NULL
                  UNION ALL
                  SELECT k.k1 FROM public.admin_customer_order_keys k WHERE k.k2 = c.phone
                  UNION ALL
                  SELECT l.phone_b FROM public.admin_customer_links l WHERE l.phone_a = c.phone AND l.undone_at IS NULL
                  UNION ALL
                  SELECT l.phone_a FROM public.admin_customer_links l WHERE l.phone_b = c.phone AND l.undone_at IS NULL
              ) n
        )
        SELECT phone, phone FROM closure;
    END IF;

    INSERT INTO _acr_edges (a, b)
    SELECT k.k1, k.k2 FROM public.admin_customer_order_keys k
      JOIN _acr_nodes n ON n.phone = k.k1
     WHERE k.k2 IS NOT NULL
    UNION
    SELECT l.phone_a, l.phone_b FROM public.admin_customer_links l
      JOIN _acr_nodes n ON n.phone = l.phone_a
      JOIN _acr_nodes m ON m.phone = l.phone_b
     WHERE l.undone_at IS NULL;
    INSERT INTO _acr_edges (a, b) SELECT b, a FROM _acr_edges;
    ANALYZE _acr_nodes;
    ANALYZE _acr_edges;

    -- Each phone takes the smallest label among its neighbours until none moves.
    LOOP
        UPDATE _acr_nodes n
           SET label = m.label
          FROM (
              SELECT e.a AS phone, min(o.label) AS label
                FROM _acr_edges e
                JOIN _acr_nodes o ON o.phone = e.b
               GROUP BY e.a
          ) m
         WHERE m.phone = n.phone AND m.label < n.label;
        GET DIAGNOSTICS _changed = ROW_COUNT;
        EXIT WHEN _changed = 0;
    END LOOP;

    -- A person exists only while one of their phones is the first number of a
    -- counted order (a second number alone makes nobody).
    INSERT INTO _acr_orders
    SELECT n.label, o.tenant_id, o.created_at, nullif(btrim(o.customer_name), ''), nullif(btrim(o.city), ''),
           nullif(o.governorate_code, ''), coalesce(o.price, 0), o.status, coalesce(o.is_return, false)
      FROM _acr_nodes n
      JOIN public.admin_customer_order_keys k ON k.k1 = n.phone
      JOIN public.orders o ON o.id = k.order_id;

    ANALYZE _acr_orders;

    INSERT INTO _acr_shops
        (person_key, tenant_id, orders, delivered, refused, spent, first_order_at, last_order_at)
    SELECT a.person_key, a.tenant_id,
           count(*) FILTER (WHERE NOT a.is_return),
           count(*) FILTER (WHERE NOT a.is_return AND a.status IN ('delivered', 'completed')),
           count(*) FILTER (WHERE NOT a.is_return AND a.status = 'rejected'),
           coalesce(sum(a.price) FILTER (WHERE NOT a.is_return AND a.status IN ('delivered', 'completed')), 0)::bigint,
           min(a.created_at), max(a.created_at)
      FROM _acr_orders a
     GROUP BY a.person_key, a.tenant_id;

    -- Most used name, city and governorate: purchases first, then any order,
    -- then the newest. Worked out once per person, not per row.
    INSERT INTO _acr_people
        (person_key, phones, name, city, governorate_code, first_order_at, last_order_at,
         orders, delivered, refused, open, spent, shops, tenant_ids, refreshed_at)
    WITH names AS (
        SELECT DISTINCT ON (x.person_key) x.person_key, x.v
          FROM (SELECT person_key, name AS v, count(*) FILTER (WHERE NOT is_return) AS nr, count(*) AS n,
                       max(created_at) AS m
                  FROM _acr_orders WHERE name IS NOT NULL GROUP BY 1, 2) x
         ORDER BY x.person_key, x.nr DESC, x.n DESC, x.m DESC
    ),
    cities AS (
        SELECT DISTINCT ON (x.person_key) x.person_key, x.v
          FROM (SELECT person_key, city AS v, count(*) FILTER (WHERE NOT is_return) AS nr, count(*) AS n,
                       max(created_at) AS m
                  FROM _acr_orders WHERE city IS NOT NULL GROUP BY 1, 2) x
         ORDER BY x.person_key, x.nr DESC, x.n DESC, x.m DESC
    ),
    govs AS (
        SELECT DISTINCT ON (x.person_key) x.person_key, x.v
          FROM (SELECT person_key, gov AS v, count(*) FILTER (WHERE NOT is_return) AS nr, count(*) AS n,
                       max(created_at) AS m
                  FROM _acr_orders WHERE gov IS NOT NULL GROUP BY 1, 2) x
         ORDER BY x.person_key, x.nr DESC, x.n DESC, x.m DESC
    ),
    phones AS (
        SELECT n.label AS person_key, array_agg(n.phone ORDER BY n.phone) AS v
          FROM _acr_nodes n GROUP BY n.label
    ),
    shops AS (
        SELECT s.person_key, array_agg(s.tenant_id ORDER BY s.spent DESC, s.orders DESC, s.tenant_id) AS v
          FROM _acr_shops s
         GROUP BY s.person_key
    ),
    totals AS (
        SELECT a.person_key,
               min(a.created_at) AS first_at, max(a.created_at) AS last_at,
               count(*) FILTER (WHERE NOT a.is_return) AS orders,
               count(*) FILTER (WHERE NOT a.is_return AND a.status IN ('delivered', 'completed')) AS delivered,
               count(*) FILTER (WHERE NOT a.is_return AND a.status = 'rejected') AS refused,
               count(*) FILTER (WHERE NOT a.is_return
                                AND a.status IN ('new', 'contacted', 'confirmed', 'in_transit', 'no_response', 'suspended', 'return_pending')) AS open,
               coalesce(sum(a.price) FILTER (WHERE NOT a.is_return AND a.status IN ('delivered', 'completed')), 0)::bigint AS spent,
               count(DISTINCT a.tenant_id) AS shops
          FROM _acr_orders a
         GROUP BY a.person_key
    )
    SELECT t.person_key, ph.v, nm.v, ct.v, gv.v, t.first_at, t.last_at,
           t.orders, t.delivered, t.refused, t.open, t.spent, t.shops, sh.v, now()
      FROM totals t
      JOIN phones ph ON ph.person_key = t.person_key
      JOIN shops sh ON sh.person_key = t.person_key
      LEFT JOIN names nm ON nm.person_key = t.person_key
      LEFT JOIN cities ct ON ct.person_key = t.person_key
      LEFT JOIN govs gv ON gv.person_key = t.person_key;
    GET DIAGNOSTICS _people = ROW_COUNT;
    ANALYZE _acr_shops;
    ANALYZE _acr_people;

    -- Only the rows that differ are written: on most nights almost nobody
    -- changed, and every row written touches up to nine indexes. So a person's
    -- refreshed_at is the last time their numbers moved.
    IF _seed IS NULL THEN
        DELETE FROM public.admin_customer_person_shops s
         WHERE NOT EXISTS (SELECT 1 FROM _acr_shops a WHERE a.person_key = s.person_key AND a.tenant_id = s.tenant_id);
        DELETE FROM public.admin_customer_people p
         WHERE NOT EXISTS (SELECT 1 FROM _acr_people a WHERE a.person_key = p.person_key);
        DELETE FROM public.admin_customer_phones p
         WHERE NOT EXISTS (SELECT 1 FROM _acr_nodes n JOIN _acr_people a ON a.person_key = n.label
                            WHERE n.phone = p.phone);
    ELSE
        DELETE FROM public.admin_customer_person_shops s
         USING (SELECT o.person_key FROM _acr_old o UNION SELECT n.phone FROM _acr_nodes n) k
         WHERE s.person_key = k.person_key
           AND NOT EXISTS (SELECT 1 FROM _acr_shops a WHERE a.person_key = s.person_key AND a.tenant_id = s.tenant_id);
        DELETE FROM public.admin_customer_people p
         USING (SELECT o.person_key FROM _acr_old o UNION SELECT n.phone FROM _acr_nodes n) k
         WHERE p.person_key = k.person_key
           AND NOT EXISTS (SELECT 1 FROM _acr_people a WHERE a.person_key = p.person_key);
        -- An old person's phones are all among the nodes, so the nodes are enough.
        DELETE FROM public.admin_customer_phones p
         USING _acr_nodes k
         WHERE p.phone = k.phone
           AND NOT EXISTS (SELECT 1 FROM _acr_people a WHERE a.person_key = k.label);
    END IF;

    INSERT INTO public.admin_customer_person_shops AS s
    SELECT a.*
      FROM _acr_shops a
      LEFT JOIN public.admin_customer_person_shops w ON w.person_key = a.person_key AND w.tenant_id = a.tenant_id
     WHERE (w.orders, w.delivered, w.refused, w.spent, w.first_order_at, w.last_order_at)
           IS DISTINCT FROM (a.orders, a.delivered, a.refused, a.spent, a.first_order_at, a.last_order_at)
    ON CONFLICT (person_key, tenant_id) DO UPDATE
       SET orders = EXCLUDED.orders, delivered = EXCLUDED.delivered, refused = EXCLUDED.refused,
           spent = EXCLUDED.spent, first_order_at = EXCLUDED.first_order_at, last_order_at = EXCLUDED.last_order_at;

    INSERT INTO public.admin_customer_people AS p
    SELECT a.*
      FROM _acr_people a
      LEFT JOIN public.admin_customer_people w ON w.person_key = a.person_key
     WHERE (w.phones, w.name, w.city, w.governorate_code, w.first_order_at, w.last_order_at,
            w.orders, w.delivered, w.refused, w.open, w.spent, w.shops, w.tenant_ids)
           IS DISTINCT FROM
           (a.phones, a.name, a.city, a.governorate_code, a.first_order_at, a.last_order_at,
            a.orders, a.delivered, a.refused, a.open, a.spent, a.shops, a.tenant_ids)
    ON CONFLICT (person_key) DO UPDATE
       SET phones = EXCLUDED.phones, name = EXCLUDED.name, city = EXCLUDED.city,
           governorate_code = EXCLUDED.governorate_code, first_order_at = EXCLUDED.first_order_at,
           last_order_at = EXCLUDED.last_order_at, orders = EXCLUDED.orders, delivered = EXCLUDED.delivered,
           refused = EXCLUDED.refused, open = EXCLUDED.open, spent = EXCLUDED.spent, shops = EXCLUDED.shops,
           tenant_ids = EXCLUDED.tenant_ids, refreshed_at = EXCLUDED.refreshed_at;

    INSERT INTO public.admin_customer_phones AS p (phone, person_key)
    SELECT n.phone, n.label
      FROM _acr_nodes n
      JOIN _acr_people a ON a.person_key = n.label
      LEFT JOIN public.admin_customer_phones w ON w.phone = n.phone
     WHERE w.person_key IS DISTINCT FROM n.label
    ON CONFLICT (phone) DO UPDATE SET person_key = EXCLUDED.person_key;

    INSERT INTO public.admin_customer_tokens (phone)
    SELECT n.phone FROM _acr_nodes n
     WHERE NOT EXISTS (SELECT 1 FROM public.admin_customer_tokens t WHERE t.phone = n.phone)
    ON CONFLICT (phone) DO NOTHING;

    RETURN _people;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_all_stores_refresh(_full boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    _start timestamptz := clock_timestamp();
    _mark timestamptz := now();
    _since timestamptz;
    _orders integer := 0;
    _people integer := 0;
    _dirty text[];
    _shops uuid[];
    _days date[];
BEGIN
    IF NOT pg_try_advisory_xact_lock(hashtext('admin_all_stores_refresh')) THEN
        RETURN jsonb_build_object('skipped', true);
    END IF;

    SELECT watermark INTO _since FROM public.admin_all_stores_state WHERE id FOR UPDATE;
    _full := _full OR _since IS NULL;

    IF _full THEN
        IF to_regclass('pg_temp._aas_keys') IS NULL THEN
            CREATE TEMP TABLE _aas_keys (order_id uuid PRIMARY KEY, tenant_id uuid NOT NULL, k1 text NOT NULL, k2 text)
                ON COMMIT DROP;
        END IF;
        TRUNCATE _aas_keys;
        INSERT INTO _aas_keys (order_id, tenant_id, k1, k2)
        SELECT o.id, o.tenant_id, k.k1, nullif(public.loyalty_phone_key(o.secondary_phone), k.k1)
          FROM public.orders o
          CROSS JOIN LATERAL (SELECT public.loyalty_phone_key(o.phone) AS k1) k
          JOIN public.tenants t ON t.id = o.tenant_id
         WHERE k.k1 IS NOT NULL
           AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false);
        GET DIAGNOSTICS _orders = ROW_COUNT;
        ANALYZE _aas_keys;
        -- No TRUNCATE: it would lock the staff pages out until the job ends.
        DELETE FROM public.admin_customer_order_keys k
         WHERE NOT EXISTS (SELECT 1 FROM _aas_keys a WHERE a.order_id = k.order_id);
        INSERT INTO public.admin_customer_order_keys (order_id, tenant_id, k1, k2)
        SELECT a.order_id, a.tenant_id, a.k1, a.k2
          FROM _aas_keys a
          LEFT JOIN public.admin_customer_order_keys w ON w.order_id = a.order_id
         WHERE (w.tenant_id, w.k1, w.k2) IS DISTINCT FROM (a.tenant_id, a.k1, a.k2)
        ON CONFLICT (order_id) DO UPDATE
           SET tenant_id = EXCLUDED.tenant_id, k1 = EXCLUDED.k1, k2 = EXCLUDED.k2;
        _people := public.admin_customers_rebuild(NULL);

        SELECT array_agg(x.tenant_id), array_agg(x.day) INTO _shops, _days
          FROM (
               SELECT DISTINCT o.tenant_id, (o.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day
                 FROM public.orders o
                 JOIN public.tenants t ON t.id = o.tenant_id
                WHERE NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false)
           ) x;
        DELETE FROM public.admin_shop_day_stats s
         WHERE NOT EXISTS (SELECT 1 FROM unnest(_shops, _days) AS u(t, d) WHERE u.t = s.tenant_id AND u.d = s.day);
        PERFORM public.admin_shop_days_rebuild(_shops, _days);

        UPDATE public.admin_all_stores_state
           SET watermark = _mark, last_run_at = _mark, last_full_at = _mark,
               last_ms = (extract(epoch FROM clock_timestamp() - _start) * 1000)::integer,
               last_orders = _orders, last_people = _people
         WHERE id;
        RETURN jsonb_build_object('full', true, 'orders', _orders, 'people', _people,
                                  'ms', (extract(epoch FROM clock_timestamp() - _start) * 1000)::integer);
    END IF;

    IF to_regclass('pg_temp._aas_changed') IS NULL THEN
        CREATE TEMP TABLE _aas_changed (
            id uuid PRIMARY KEY, tenant_id uuid NOT NULL, day date NOT NULL, k1 text, k2 text, counts boolean NOT NULL
        ) ON COMMIT DROP;
    END IF;
    TRUNCATE _aas_changed;
    INSERT INTO _aas_changed
    SELECT o.id, o.tenant_id, (o.created_at AT TIME ZONE 'Asia/Baghdad')::date, k.k1,
           nullif(public.loyalty_phone_key(o.secondary_phone), k.k1),
           k.k1 IS NOT NULL
           AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false)
      FROM public.orders o
      CROSS JOIN LATERAL (SELECT public.loyalty_phone_key(o.phone) AS k1) k
      JOIN public.tenants t ON t.id = o.tenant_id
     WHERE o.updated_at > _since - interval '15 minutes';
    GET DIAGNOSTICS _orders = ROW_COUNT;

    IF _orders > 0 THEN
        -- Phones before and after: both sides' people are rebuilt.
        SELECT array_agg(DISTINCT p) INTO _dirty FROM (
            SELECT k.k1 AS p FROM public.admin_customer_order_keys k JOIN _aas_changed c ON c.id = k.order_id
            UNION ALL
            SELECT k.k2 FROM public.admin_customer_order_keys k JOIN _aas_changed c ON c.id = k.order_id
            UNION ALL
            SELECT c.k1 FROM _aas_changed c WHERE c.counts
            UNION ALL
            SELECT c.k2 FROM _aas_changed c WHERE c.counts
        ) x WHERE p IS NOT NULL;

        DELETE FROM public.admin_customer_order_keys k
         USING _aas_changed c WHERE c.id = k.order_id AND NOT c.counts;
        INSERT INTO public.admin_customer_order_keys (order_id, tenant_id, k1, k2)
        SELECT c.id, c.tenant_id, c.k1, c.k2 FROM _aas_changed c WHERE c.counts
        ON CONFLICT (order_id) DO UPDATE
           SET tenant_id = EXCLUDED.tenant_id, k1 = EXCLUDED.k1, k2 = EXCLUDED.k2;

        IF _dirty IS NOT NULL THEN
            _people := public.admin_customers_rebuild(_dirty);
        END IF;

        PERFORM public.admin_shop_days_rebuild(array_agg(x.tenant_id), array_agg(x.day))
           FROM (SELECT DISTINCT c.tenant_id, c.day FROM _aas_changed c) x;
    END IF;

    UPDATE public.admin_all_stores_state
       SET watermark = _mark, last_run_at = _mark,
           last_ms = (extract(epoch FROM clock_timestamp() - _start) * 1000)::integer,
           last_orders = _orders, last_people = _people
     WHERE id;
    RETURN jsonb_build_object('full', false, 'orders', _orders, 'people', _people,
                              'ms', (extract(epoch FROM clock_timestamp() - _start) * 1000)::integer);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_shop_days_rebuild(_tenant_ids uuid[], _days date[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
    WITH pairs AS (
        SELECT x.tenant_id, x.day
          FROM (SELECT DISTINCT t AS tenant_id, d AS day FROM unnest(_tenant_ids, _days) AS u(t, d)) x
         WHERE x.tenant_id IN (SELECT s.id FROM (SELECT DISTINCT unnest(_tenant_ids) AS id) s
                                WHERE public.admin_is_customer_shop(s.id))
    ),
    -- Counted per status first, so each status is put in its group once per
    -- shop and day instead of nine times per order.
    by_status AS MATERIALIZED (
        SELECT p.tenant_id, p.day, x.gov, public.admin_order_group(x.status) AS g, x.n, x.returns, x.value
          FROM pairs p
         -- One shop's one day at a time, straight from the (shop, date) index.
         CROSS JOIN LATERAL (
            SELECT coalesce(o.governorate_code, '') AS gov, o.status,
                   count(*) AS n,
                   count(*) FILTER (WHERE coalesce(o.is_return, false)) AS returns,
                   sum(o.price) FILTER (WHERE NOT coalesce(o.is_return, false)) AS value
              FROM public.orders o
             WHERE o.tenant_id = p.tenant_id
               AND o.created_at >= (p.day::timestamp AT TIME ZONE 'Asia/Baghdad')
               AND o.created_at < ((p.day + 1)::timestamp AT TIME ZONE 'Asia/Baghdad')
               AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
             GROUP BY 1, 2
         ) x
    ),
    fresh AS MATERIALIZED (
        SELECT b.tenant_id, b.day, b.gov AS governorate_code,
               sum(b.n - b.returns) AS orders,
               coalesce(sum(b.value), 0)::bigint AS value,
               sum(b.returns) AS returns,
               coalesce(sum(b.n) FILTER (WHERE b.g = 'new'), 0) AS g_new,
               coalesce(sum(b.n) FILTER (WHERE b.g = 'confirmed'), 0) AS g_confirmed,
               coalesce(sum(b.n) FILTER (WHERE b.g = 'courier'), 0) AS g_courier,
               coalesce(sum(b.n) FILTER (WHERE b.g = 'delivered'), 0) AS g_delivered,
               coalesce(sum(b.n) FILTER (WHERE b.g = 'refused'), 0) AS g_refused,
               coalesce(sum(b.n) FILTER (WHERE b.g = 'cancelled'), 0) AS g_cancelled,
               coalesce(sum(b.n) FILTER (WHERE b.g = 'no_answer'), 0) AS g_no_answer,
               coalesce(sum(b.n) FILTER (WHERE b.g = 'on_hold'), 0) AS g_on_hold,
               coalesce(sum(b.n) FILTER (WHERE b.g = 'refunded'), 0) AS g_refunded
          FROM by_status b
         GROUP BY b.tenant_id, b.day, b.gov
    ),
    -- Only the rows that differ are written.
    gone AS (
        DELETE FROM public.admin_shop_day_stats s
         USING (SELECT DISTINCT t, d FROM unnest(_tenant_ids, _days) AS u(t, d)) p
         WHERE s.tenant_id = p.t AND s.day = p.d
           AND NOT EXISTS (SELECT 1 FROM fresh a
                            WHERE a.tenant_id = s.tenant_id AND a.day = s.day AND a.governorate_code = s.governorate_code)
    )
    INSERT INTO public.admin_shop_day_stats AS s
        (tenant_id, day, governorate_code, orders, value, returns, g_new, g_confirmed, g_courier,
         g_delivered, g_refused, g_cancelled, g_no_answer, g_on_hold, g_refunded)
    SELECT a.tenant_id, a.day, a.governorate_code, a.orders, a.value, a.returns, a.g_new, a.g_confirmed, a.g_courier,
           a.g_delivered, a.g_refused, a.g_cancelled, a.g_no_answer, a.g_on_hold, a.g_refunded
      FROM fresh a
      LEFT JOIN public.admin_shop_day_stats w
        ON w.tenant_id = a.tenant_id AND w.day = a.day AND w.governorate_code = a.governorate_code
     WHERE (w.orders, w.value, w.returns, w.g_new, w.g_confirmed, w.g_courier, w.g_delivered, w.g_refused,
            w.g_cancelled, w.g_no_answer, w.g_on_hold, w.g_refunded)
           IS DISTINCT FROM
           (a.orders, a.value, a.returns, a.g_new, a.g_confirmed, a.g_courier, a.g_delivered, a.g_refused,
            a.g_cancelled, a.g_no_answer, a.g_on_hold, a.g_refunded)
    ON CONFLICT (tenant_id, day, governorate_code) DO UPDATE
       SET orders = EXCLUDED.orders, value = EXCLUDED.value, returns = EXCLUDED.returns,
           g_new = EXCLUDED.g_new, g_confirmed = EXCLUDED.g_confirmed, g_courier = EXCLUDED.g_courier,
           g_delivered = EXCLUDED.g_delivered, g_refused = EXCLUDED.g_refused, g_cancelled = EXCLUDED.g_cancelled,
           g_no_answer = EXCLUDED.g_no_answer, g_on_hold = EXCLUDED.g_on_hold, g_refunded = EXCLUDED.g_refunded;
END;
$function$;
