-- Money audit round 1 (PG-12): admin "All customers", what a person spent.
--
-- "Spent" added up delivered prices and never took a refund off, so it read
-- 3 million over the shop's own Customers page, and 81 people whose only
-- purchase was paid back still showed money spent. It now adds up
-- customer_order_facts.spend_delta, the rule of that page (refunds and
-- cheaper exchanges come off), instead of a second rule of its own.
--
-- No row changes here: the numbers of a person move at their next rebuild
-- (a new or changed order), and everybody's at the next full rebuild
-- (admin_all_stores_refresh(true), the nightly job).
-- Rollback: the body from 20261224153503_all_stores_writes_only_changes.sql.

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
            order_id uuid PRIMARY KEY, person_key text NOT NULL, tenant_id uuid NOT NULL, created_at timestamptz NOT NULL,
            name text, city text, gov text, price numeric, status text, is_return boolean, spend numeric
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
    SELECT o.id, n.label, o.tenant_id, o.created_at, nullif(btrim(o.customer_name), ''), nullif(btrim(o.city), ''),
           nullif(o.governorate_code, ''), coalesce(o.price, 0), o.status, coalesce(o.is_return, false), 0
      FROM _acr_nodes n
      JOIN public.admin_customer_order_keys k ON k.k1 = n.phone
      JOIN public.orders o ON o.id = k.order_id;

    -- What each order adds to (or, for a refund, takes off) its customer's
    -- spending: the shop's own Customers page rule, read from the same view.
    -- Everybody: the view once. A few people: both keys are given as values,
    -- so the view reads those customers alone.
    IF _seed IS NULL THEN
        UPDATE _acr_orders a
           SET spend = f.spend_delta
          FROM public.customer_order_facts f
         WHERE f.id = a.order_id AND f.spend_delta <> 0;
    ELSE
        UPDATE _acr_orders a
           SET spend = f.spend_delta
          FROM (SELECT DISTINCT o.tenant_id, public.normalize_phone_for_search(o.phone) AS norm_phone
                  FROM _acr_orders x
                  JOIN public.orders o ON o.id = x.order_id) c
          CROSS JOIN LATERAL (
              SELECT v.id, v.spend_delta
                FROM public.customer_order_facts v
               WHERE v.tenant_id = c.tenant_id AND v.norm_phone = c.norm_phone
              OFFSET 0 -- keeps the planner from joining the whole view instead
          ) f
         WHERE a.order_id = f.id;
    END IF;

    ANALYZE _acr_orders;

    INSERT INTO _acr_shops
        (person_key, tenant_id, orders, delivered, refused, spent, first_order_at, last_order_at)
    SELECT a.person_key, a.tenant_id,
           count(*) FILTER (WHERE NOT a.is_return),
           count(*) FILTER (WHERE NOT a.is_return AND a.status IN ('delivered', 'completed')),
           count(*) FILTER (WHERE NOT a.is_return AND a.status = 'rejected'),
           coalesce(sum(a.spend), 0)::bigint,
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
               coalesce(sum(a.spend), 0)::bigint AS spent,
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

REVOKE ALL ON FUNCTION public.admin_customers_rebuild(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customers_rebuild(text[]) TO service_role;
