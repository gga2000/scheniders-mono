-- Admin app, package 5 "All stores": the people rebuild was too slow.
--
-- The first full fill on live (5,872 orders, 5,130 people) took 18 seconds:
-- each person's most used name, city and governorate was looked up with its
-- own scan of the work table. They are now worked out once for everyone, and
-- the work table is analysed before the joins. Same answer, same rights.
-- Rollback: run admin_customers_rebuild from 20261216050000_admin_all_stores.sql.

-- Rebuild every person that holds one of _seed's phones. The phones of the
-- people they belonged to are taken in too (a removed second number can split
-- a person), then everything joined to them by an order or a "Same person"
-- link. _seed NULL rebuilds everyone.
-- A definer function: its work tables belong to one owner whoever calls it
-- (the nightly job or a "Same person" click). The service role only.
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
    END IF;
    TRUNCATE _acr_nodes, _acr_edges, _acr_old, _acr_orders;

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

    DELETE FROM public.admin_customer_person_shops s
     USING _acr_old o WHERE s.person_key = o.person_key;
    DELETE FROM public.admin_customer_person_shops s
     USING _acr_nodes n WHERE s.person_key = n.phone;
    DELETE FROM public.admin_customer_people p
     USING _acr_old o WHERE p.person_key = o.person_key;
    DELETE FROM public.admin_customer_people p
     USING _acr_nodes n WHERE p.person_key = n.phone;
    IF _seed IS NULL THEN
        DELETE FROM public.admin_customer_phones;
    ELSE
        DELETE FROM public.admin_customer_phones p
         USING _acr_nodes n WHERE p.phone = n.phone;
        DELETE FROM public.admin_customer_phones p
         USING _acr_old o WHERE p.person_key = o.person_key;
    END IF;

    -- A person exists only while one of their phones is the first number of a
    -- counted order (a second number alone makes nobody).
    INSERT INTO _acr_orders
    SELECT n.label, o.tenant_id, o.created_at, nullif(btrim(o.customer_name), ''), nullif(btrim(o.city), ''),
           nullif(o.governorate_code, ''), coalesce(o.price, 0), o.status, coalesce(o.is_return, false)
      FROM _acr_nodes n
      JOIN public.admin_customer_order_keys k ON k.k1 = n.phone
      JOIN public.orders o ON o.id = k.order_id;

    ANALYZE _acr_orders;

    INSERT INTO public.admin_customer_phones (phone, person_key)
    SELECT n.phone, n.label
      FROM _acr_nodes n
     WHERE n.label IN (SELECT DISTINCT a.person_key FROM _acr_orders a);

    INSERT INTO public.admin_customer_tokens (phone)
    SELECT n.phone FROM _acr_nodes n
    ON CONFLICT (phone) DO NOTHING;

    INSERT INTO public.admin_customer_person_shops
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
    INSERT INTO public.admin_customer_people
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
          FROM public.admin_customer_person_shops s
         WHERE s.person_key IN (SELECT DISTINCT label FROM _acr_nodes)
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
    RETURN _people;
END;
$function$;

