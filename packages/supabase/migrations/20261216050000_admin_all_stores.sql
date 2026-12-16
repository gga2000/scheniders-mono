-- Admin app, package 5 "All stores" (ideas 31-34): every order from every
-- shop as one live stream, and every customer as one person across shops.
--
-- Who may read it: the service role only (the admin app's server). The app
-- lets super admins (Ali) in; the writes below check that again themselves.
-- Nothing here is readable by a shop: every table has row level security on
-- and no policy, and anon/authenticated hold no right on any of it.
--
-- Which orders count: the console's real orders (admin_order_counts: not
-- deleted, not an abandoned cart, not a test, not guide practice, not a stock
-- take), from customer shops only (not the demo store, not a lead's prospect
-- store).
--
-- A customer is one phone number (loyalty_phone_key, 07XXXXXXXXX). When one
-- order carries two numbers, both lead to the same person. Two numbers never
-- seen on one order stay two people until a super admin joins them with
-- "Same person", which can be undone (admin_customer_links keeps both steps).
--
-- The pages never read the raw orders for their numbers: summary tables are
-- kept by admin_all_stores_refresh(), which pg_cron runs every 10 minutes for
-- the orders changed since its last run, and once a night in full.
-- Today's numbers on the orders page are counted live (one day of orders).
--
-- Phones leave the database half hidden (0770 ••• 4412). The full number only
-- comes from admin_customer_reveal, which writes who asked and when to the
-- Activity log in the same step.
--
-- Rollback: SELECT cron.unschedule('admin-all-stores-refresh');
--           SELECT cron.unschedule('admin-all-stores-rebuild');
--           DROP FUNCTION the admin_all_* / admin_customer* functions below;
--           DROP TABLE admin_shop_day_stats, admin_customer_person_shops,
--           admin_customer_people, admin_customer_phones, admin_customer_links,
--           admin_customer_order_keys, admin_customer_tokens, admin_all_stores_state;
--           DROP INDEX idx_orders_updated_at.

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------

-- One status group per order, the chips on the All orders page.
CREATE OR REPLACE FUNCTION public.admin_order_group(_status text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
    SELECT CASE _status
        WHEN 'new' THEN 'new'
        WHEN 'contacted' THEN 'new'
        WHEN 'confirmed' THEN 'confirmed'
        WHEN 'in_transit' THEN 'courier'
        WHEN 'return_pending' THEN 'courier'
        WHEN 'delivered' THEN 'delivered'
        WHEN 'completed' THEN 'delivered'
        WHEN 'rejected' THEN 'refused'
        WHEN 'cancelled' THEN 'cancelled'
        WHEN 'no_response' THEN 'no_answer'
        WHEN 'suspended' THEN 'on_hold'
        WHEN 'refund_delivered' THEN 'refunded'
        ELSE 'new'
    END
$function$;

-- A phone as the admin app may show it: 0770 ••• 4412. Never the middle digits.
CREATE OR REPLACE FUNCTION public.admin_mask_phone(_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
    SELECT CASE
        WHEN d IS NULL OR length(d) < 6 THEN NULL
        ELSE left(d, 4) || ' ••• ' || right(d, 4)
    END
    FROM (SELECT coalesce(public.loyalty_phone_key(_phone),
                          nullif(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), '')) AS d) x
$function$;

-- A shop whose orders and customers count here.
CREATE OR REPLACE FUNCTION public.admin_is_customer_shop(_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.tenants t
         WHERE t.id = _tenant_id
           AND NOT coalesce(t.is_demo, false)
           AND NOT coalesce(t.is_prospect, false)
    )
$function$;

-- The refresh finds changed orders by updated_at (set on every update by
-- trg_orders_updated_at; new rows carry now()).
CREATE INDEX IF NOT EXISTS idx_orders_updated_at ON public.orders USING btree (updated_at);

-- ---------------------------------------------------------------------------
-- Summary tables (service role only)
-- ---------------------------------------------------------------------------

-- The phone keys of every counted order: k1 its phone, k2 its second phone.
CREATE TABLE public.admin_customer_order_keys (
    order_id uuid PRIMARY KEY REFERENCES public.orders (id) ON DELETE CASCADE,
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    k1 text NOT NULL,
    k2 text,
    CONSTRAINT admin_customer_order_keys_k2 CHECK (k2 IS NULL OR k2 <> k1)
);
CREATE INDEX admin_customer_order_keys_k1 ON public.admin_customer_order_keys (k1);
CREATE INDEX admin_customer_order_keys_k2 ON public.admin_customer_order_keys (k2) WHERE k2 IS NOT NULL;

-- "Same person" joins made by hand. An undone join keeps its row.
CREATE TABLE public.admin_customer_links (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_a text NOT NULL,
    phone_b text NOT NULL,
    linked_by uuid NOT NULL,
    linked_at timestamptz NOT NULL DEFAULT now(),
    undone_by uuid,
    undone_at timestamptz,
    CONSTRAINT admin_customer_links_order CHECK (phone_a < phone_b),
    CONSTRAINT admin_customer_links_undo CHECK ((undone_at IS NULL) = (undone_by IS NULL))
);
CREATE UNIQUE INDEX admin_customer_links_live ON public.admin_customer_links (phone_a, phone_b) WHERE undone_at IS NULL;
CREATE INDEX admin_customer_links_live_b ON public.admin_customer_links (phone_b) WHERE undone_at IS NULL;

-- Which person each phone belongs to.
CREATE TABLE public.admin_customer_phones (
    phone text PRIMARY KEY,
    person_key text NOT NULL
);
CREATE INDEX admin_customer_phones_person ON public.admin_customer_phones (person_key);
CREATE INDEX admin_customer_phones_trgm ON public.admin_customer_phones USING gin (phone extensions.gin_trgm_ops);

-- A stable, meaningless id per phone. The pages and the API name people and
-- numbers by these, never by the number itself. Never deleted, so an id the
-- page holds still opens the right person after a refresh.
CREATE TABLE public.admin_customer_tokens (
    phone text PRIMARY KEY,
    token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);

-- One row per person. person_key is the person's smallest phone.
CREATE TABLE public.admin_customer_people (
    person_key text PRIMARY KEY,
    phones text[] NOT NULL,
    name text,
    city text,
    governorate_code text,
    first_order_at timestamptz NOT NULL,
    last_order_at timestamptz NOT NULL,
    orders integer NOT NULL,
    delivered integer NOT NULL,
    refused integer NOT NULL,
    open integer NOT NULL,
    spent bigint NOT NULL,
    shops integer NOT NULL,
    tenant_ids uuid[] NOT NULL,
    refreshed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_customer_people_spent ON public.admin_customer_people (spent DESC, person_key);
CREATE INDEX admin_customer_people_last ON public.admin_customer_people (last_order_at DESC, person_key);
CREATE INDEX admin_customer_people_first ON public.admin_customer_people (first_order_at DESC, person_key);
CREATE INDEX admin_customer_people_orders ON public.admin_customer_people (orders DESC, person_key);
CREATE INDEX admin_customer_people_shops ON public.admin_customer_people (shops DESC, spent DESC, person_key);
CREATE INDEX admin_customer_people_refused ON public.admin_customer_people (refused DESC, person_key);
CREATE INDEX admin_customer_people_gov ON public.admin_customer_people (governorate_code);
CREATE INDEX admin_customer_people_name_trgm ON public.admin_customer_people
    USING gin (public.normalize_arabic_text_for_search(name) extensions.gin_trgm_ops);

-- One row per person and shop.
CREATE TABLE public.admin_customer_person_shops (
    person_key text NOT NULL,
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    orders integer NOT NULL,
    delivered integer NOT NULL,
    refused integer NOT NULL,
    spent bigint NOT NULL,
    first_order_at timestamptz NOT NULL,
    last_order_at timestamptz NOT NULL,
    PRIMARY KEY (person_key, tenant_id)
);
CREATE INDEX admin_customer_person_shops_tenant ON public.admin_customer_person_shops (tenant_id);

-- One row per shop, Baghdad day the order was made, and governorate.
CREATE TABLE public.admin_shop_day_stats (
    tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    day date NOT NULL,
    governorate_code text NOT NULL DEFAULT '',
    orders integer NOT NULL,
    value bigint NOT NULL,
    returns integer NOT NULL,
    g_new integer NOT NULL,
    g_confirmed integer NOT NULL,
    g_courier integer NOT NULL,
    g_delivered integer NOT NULL,
    g_refused integer NOT NULL,
    g_cancelled integer NOT NULL,
    g_no_answer integer NOT NULL,
    g_on_hold integer NOT NULL,
    g_refunded integer NOT NULL,
    PRIMARY KEY (tenant_id, day, governorate_code)
);
CREATE INDEX admin_shop_day_stats_day ON public.admin_shop_day_stats (day);

-- The refresh's own clock.
CREATE TABLE public.admin_all_stores_state (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    watermark timestamptz,
    last_run_at timestamptz,
    last_full_at timestamptz,
    last_ms integer,
    last_orders integer,
    last_people integer
);
INSERT INTO public.admin_all_stores_state (id) VALUES (true);

DO $grants$
DECLARE
    _t text;
BEGIN
    FOREACH _t IN ARRAY ARRAY[
        'admin_customer_order_keys', 'admin_customer_links', 'admin_customer_phones',
        'admin_customer_people', 'admin_customer_person_shops', 'admin_shop_day_stats',
        'admin_all_stores_state', 'admin_customer_tokens'
    ] LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', _t);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', _t);
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', _t);
    END LOOP;
END;
$grants$;

-- ---------------------------------------------------------------------------
-- Rebuilding people
-- ---------------------------------------------------------------------------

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

    INSERT INTO public.admin_customer_phones (phone, person_key)
    SELECT n.phone, n.label
      FROM _acr_nodes n
     WHERE EXISTS (SELECT 1 FROM _acr_orders a WHERE a.person_key = n.label);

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

    INSERT INTO public.admin_customer_people
        (person_key, phones, name, city, governorate_code, first_order_at, last_order_at,
         orders, delivered, refused, open, spent, shops, tenant_ids, refreshed_at)
    SELECT a.person_key,
           (SELECT array_agg(p.phone ORDER BY p.phone) FROM public.admin_customer_phones p WHERE p.person_key = a.person_key),
           (SELECT x.name FROM _acr_orders x WHERE x.person_key = a.person_key AND x.name IS NOT NULL
             GROUP BY x.name ORDER BY count(*) FILTER (WHERE NOT x.is_return) DESC, count(*) DESC, max(x.created_at) DESC LIMIT 1),
           (SELECT x.city FROM _acr_orders x WHERE x.person_key = a.person_key AND x.city IS NOT NULL
             GROUP BY x.city ORDER BY count(*) FILTER (WHERE NOT x.is_return) DESC, count(*) DESC, max(x.created_at) DESC LIMIT 1),
           (SELECT x.gov FROM _acr_orders x WHERE x.person_key = a.person_key AND x.gov IS NOT NULL
             GROUP BY x.gov ORDER BY count(*) FILTER (WHERE NOT x.is_return) DESC, count(*) DESC, max(x.created_at) DESC LIMIT 1),
           min(a.created_at), max(a.created_at),
           count(*) FILTER (WHERE NOT a.is_return),
           count(*) FILTER (WHERE NOT a.is_return AND a.status IN ('delivered', 'completed')),
           count(*) FILTER (WHERE NOT a.is_return AND a.status = 'rejected'),
           count(*) FILTER (WHERE NOT a.is_return
                            AND a.status IN ('new', 'contacted', 'confirmed', 'in_transit', 'no_response', 'suspended', 'return_pending')),
           coalesce(sum(a.price) FILTER (WHERE NOT a.is_return AND a.status IN ('delivered', 'completed')), 0)::bigint,
           count(DISTINCT a.tenant_id),
           (SELECT array_agg(s.tenant_id ORDER BY s.spent DESC, s.orders DESC, s.tenant_id)
              FROM public.admin_customer_person_shops s WHERE s.person_key = a.person_key),
           now()
      FROM _acr_orders a
     GROUP BY a.person_key;
    GET DIAGNOSTICS _people = ROW_COUNT;
    RETURN _people;
END;
$function$;

-- Rewrite the day rows of the given (shop, day) pairs from the orders.
CREATE OR REPLACE FUNCTION public.admin_shop_days_rebuild(_tenant_ids uuid[], _days date[])
RETURNS void
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
    DELETE FROM public.admin_shop_day_stats s
     USING (SELECT DISTINCT t, d FROM unnest(_tenant_ids, _days) AS u(t, d)) p
     WHERE s.tenant_id = p.t AND s.day = p.d;

    WITH pairs AS (
        SELECT DISTINCT t AS tenant_id, d AS day FROM unnest(_tenant_ids, _days) AS u(t, d)
    )
    INSERT INTO public.admin_shop_day_stats
        (tenant_id, day, governorate_code, orders, value, returns, g_new, g_confirmed, g_courier,
         g_delivered, g_refused, g_cancelled, g_no_answer, g_on_hold, g_refunded)
    SELECT o.tenant_id, p.day, coalesce(o.governorate_code, ''),
           count(*) FILTER (WHERE NOT coalesce(o.is_return, false)),
           coalesce(sum(o.price) FILTER (WHERE NOT coalesce(o.is_return, false)), 0)::bigint,
           count(*) FILTER (WHERE coalesce(o.is_return, false)),
           count(*) FILTER (WHERE public.admin_order_group(o.status) = 'new'),
           count(*) FILTER (WHERE public.admin_order_group(o.status) = 'confirmed'),
           count(*) FILTER (WHERE public.admin_order_group(o.status) = 'courier'),
           count(*) FILTER (WHERE public.admin_order_group(o.status) = 'delivered'),
           count(*) FILTER (WHERE public.admin_order_group(o.status) = 'refused'),
           count(*) FILTER (WHERE public.admin_order_group(o.status) = 'cancelled'),
           count(*) FILTER (WHERE public.admin_order_group(o.status) = 'no_answer'),
           count(*) FILTER (WHERE public.admin_order_group(o.status) = 'on_hold'),
           count(*) FILTER (WHERE public.admin_order_group(o.status) = 'refunded')
      FROM pairs p
      JOIN public.orders o
        ON o.tenant_id = p.tenant_id
       AND o.created_at >= (p.day::timestamp AT TIME ZONE 'Asia/Baghdad')
       AND o.created_at < ((p.day + 1)::timestamp AT TIME ZONE 'Asia/Baghdad')
     WHERE public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
       AND public.admin_is_customer_shop(o.tenant_id)
     GROUP BY o.tenant_id, p.day, coalesce(o.governorate_code, '');
END;
$function$;

-- The job: bring the summary tables up to date. Incremental from the last
-- run (with a 15-minute overlap for late commits); _full rebuilds all of it.
-- Two runs never overlap: a second caller returns at once.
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
BEGIN
    IF NOT pg_try_advisory_xact_lock(hashtext('admin_all_stores_refresh')) THEN
        RETURN jsonb_build_object('skipped', true);
    END IF;

    SELECT watermark INTO _since FROM public.admin_all_stores_state WHERE id FOR UPDATE;
    _full := _full OR _since IS NULL;

    IF _full THEN
        TRUNCATE public.admin_customer_order_keys;
        INSERT INTO public.admin_customer_order_keys (order_id, tenant_id, k1, k2)
        SELECT o.id, o.tenant_id, k.k1, nullif(public.loyalty_phone_key(o.secondary_phone), k.k1)
          FROM public.orders o
          CROSS JOIN LATERAL (SELECT public.loyalty_phone_key(o.phone) AS k1) k
          JOIN public.tenants t ON t.id = o.tenant_id
         WHERE k.k1 IS NOT NULL
           AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false);
        GET DIAGNOSTICS _orders = ROW_COUNT;
        _people := public.admin_customers_rebuild(NULL);

        TRUNCATE public.admin_shop_day_stats;
        PERFORM public.admin_shop_days_rebuild(array_agg(x.tenant_id), array_agg(x.day))
           FROM (
               SELECT DISTINCT o.tenant_id, (o.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day
                 FROM public.orders o
                 JOIN public.tenants t ON t.id = o.tenant_id
                WHERE NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false)
           ) x;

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

-- The phone behind a person or number id (admin_customer_tokens).
CREATE OR REPLACE FUNCTION public.admin_customer_phone_of(_token uuid)
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    SELECT phone FROM public.admin_customer_tokens WHERE token = _token
$function$;

-- ---------------------------------------------------------------------------
-- Reads for the All orders page
-- ---------------------------------------------------------------------------

-- The first day a range covers, in Baghdad days ('today', '7d', '30d', 'all').
CREATE OR REPLACE FUNCTION public.admin_range_start(_range text, _today date)
RETURNS date
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
    SELECT CASE _range
        WHEN 'today' THEN _today
        WHEN '7d' THEN _today - 6
        WHEN '30d' THEN _today - 29
        ELSE NULL
    END
$function$;

-- One page of the stream, newest first. Keyset paging by (created_at, id).
CREATE OR REPLACE FUNCTION public.admin_all_orders(
    _tenant_id uuid DEFAULT NULL,
    _gov text DEFAULT NULL,
    _group text DEFAULT NULL,
    _search text DEFAULT NULL,
    _range text DEFAULT 'today',
    _before_at timestamptz DEFAULT NULL,
    _before_id uuid DEFAULT NULL,
    _limit integer DEFAULT 40,
    _now timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH clock AS (
        SELECT public.admin_range_start(_range, (_now AT TIME ZONE 'Asia/Baghdad')::date) AS first_day
    ),
    q AS (
        SELECT nullif(btrim(coalesce(_search, '')), '') AS raw,
               nullif(public.search_fold_phone(coalesce(_search, '')), '') AS digits
    ),
    picked AS (
        SELECT o.*
          FROM public.orders o
          CROSS JOIN clock c
          CROSS JOIN q
         WHERE public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND public.admin_is_customer_shop(o.tenant_id)
           AND (c.first_day IS NULL OR o.created_at >= (c.first_day::timestamp AT TIME ZONE 'Asia/Baghdad'))
           AND (_tenant_id IS NULL OR o.tenant_id = _tenant_id)
           AND (_gov IS NULL OR o.governorate_code = _gov)
           AND (_group IS NULL
                OR (_group = 'returns' AND coalesce(o.is_return, false))
                OR (_group <> 'returns' AND public.admin_order_group(o.status) = _group))
           AND (q.raw IS NULL
                OR (q.digits IS NOT NULL AND length(q.digits) >= 4
                    AND (public.normalize_phone_for_search(o.phone) LIKE '%' || q.digits || '%'
                         OR public.normalize_phone_for_search(o.secondary_phone) LIKE '%' || q.digits || '%'))
                OR lower(o.order_id) LIKE '%' || lower(q.raw) || '%'
                OR public.normalize_arabic_text_for_search(o.customer_name)
                   LIKE '%' || public.normalize_arabic_text_for_search(q.raw) || '%')
           AND (_before_at IS NULL OR (o.created_at, o.id) < (_before_at, _before_id))
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT least(greatest(coalesce(_limit, 40), 1), 100) + 1
    ),
    numbered AS (
        SELECT p.*, row_number() OVER (ORDER BY p.created_at DESC, p.id DESC) AS rn FROM picked p
    )
    SELECT jsonb_build_object(
        'orders', coalesce(jsonb_agg(jsonb_build_object(
            'id', n.id,
            'code', n.order_id,
            'at', n.created_at,
            'status', n.status,
            'group', public.admin_order_group(n.status),
            'name', nullif(btrim(n.customer_name), ''),
            'phone', public.admin_mask_phone(n.phone),
            'second_phone', public.loyalty_phone_key(n.secondary_phone) IS NOT NULL
                            AND public.loyalty_phone_key(n.secondary_phone) IS DISTINCT FROM public.loyalty_phone_key(n.phone),
            'city', nullif(btrim(n.city), ''),
            'gov', n.governorate_code,
            'price', coalesce(n.price, 0),
            'is_return', coalesce(n.is_return, false),
            'is_replacement', coalesce(n.is_replacement, false),
            'source', n.source,
            'items', (
                SELECT coalesce(jsonb_agg(jsonb_build_object(
                           'name', i.value ->> 'name',
                           'qty', coalesce((i.value ->> 'quantity')::numeric, 1),
                           'image', i.value ->> 'image_url',
                           'variant', nullif(i.value ->> 'variant_name', '')
                       ) ORDER BY i.ordinality), '[]'::jsonb)
                  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(n.items) = 'array' THEN n.items ELSE '[]'::jsonb END)
                       WITH ORDINALITY i
                 WHERE i.ordinality <= 3
            ),
            'item_lines', CASE WHEN jsonb_typeof(n.items) = 'array' THEN jsonb_array_length(n.items) ELSE 0 END,
            'shop', jsonb_build_object(
                'id', t.id, 'name', t.business_name, 'code', public.merchant_code(t),
                'logo', t.branding ->> 'logo_url'),
            'person', tk.token
        ) ORDER BY n.created_at DESC, n.id DESC) FILTER (WHERE n.rn <= least(greatest(coalesce(_limit, 40), 1), 100)), '[]'::jsonb),
        'has_more', count(*) > least(greatest(coalesce(_limit, 40), 1), 100)
    )
    FROM numbered n
    JOIN public.tenants t ON t.id = n.tenant_id
    LEFT JOIN public.admin_customer_phones cp ON cp.phone = public.loyalty_phone_key(n.phone)
    LEFT JOIN public.admin_customer_tokens tk ON tk.phone = coalesce(cp.person_key, public.loyalty_phone_key(n.phone))
$function$;

-- The numbers above the stream: today against the same weekday last week,
-- orders by hour, delivered share of 30 days, and for the chosen range the
-- status counts, busiest shops and governorates. Past days come from
-- admin_shop_day_stats, today is counted live.
CREATE OR REPLACE FUNCTION public.admin_all_orders_strip(
    _tenant_id uuid DEFAULT NULL,
    _gov text DEFAULT NULL,
    _range text DEFAULT 'today',
    _now timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH clock AS (
        SELECT (_now AT TIME ZONE 'Asia/Baghdad')::date AS today,
               ((_now AT TIME ZONE 'Asia/Baghdad')::date)::timestamp AT TIME ZONE 'Asia/Baghdad' AS today_start,
               (((_now AT TIME ZONE 'Asia/Baghdad')::date - 7)::timestamp AT TIME ZONE 'Asia/Baghdad') AS lastweek_start
    ),
    live AS MATERIALIZED (
        SELECT o.tenant_id, coalesce(o.governorate_code, '') AS gov, o.created_at, o.status,
               coalesce(o.is_return, false) AS is_return, coalesce(o.price, 0) AS price
          FROM public.orders o
          CROSS JOIN clock c
         WHERE o.created_at >= c.today_start
           AND o.created_at <= _now
           AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND public.admin_is_customer_shop(o.tenant_id)
           AND (_tenant_id IS NULL OR o.tenant_id = _tenant_id)
           AND (_gov IS NULL OR o.governorate_code = _gov)
    ),
    lastweek AS (
        SELECT count(*) AS n
          FROM public.orders o
          CROSS JOIN clock c
         WHERE o.created_at >= c.lastweek_start
           AND o.created_at <= _now - interval '7 days'
           AND NOT coalesce(o.is_return, false)
           AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND public.admin_is_customer_shop(o.tenant_id)
           AND (_tenant_id IS NULL OR o.tenant_id = _tenant_id)
           AND (_gov IS NULL OR o.governorate_code = _gov)
    ),
    -- Day rows for the range: stored days before today, live rows for today.
    rows AS (
        SELECT s.tenant_id, s.governorate_code AS gov, s.orders, s.value, s.returns,
               s.g_new, s.g_confirmed, s.g_courier, s.g_delivered, s.g_refused, s.g_cancelled,
               s.g_no_answer, s.g_on_hold, s.g_refunded
          FROM public.admin_shop_day_stats s
          CROSS JOIN clock c
         WHERE s.day < c.today
           AND (public.admin_range_start(_range, c.today) IS NULL OR s.day >= public.admin_range_start(_range, c.today))
           AND (_tenant_id IS NULL OR s.tenant_id = _tenant_id)
           AND (_gov IS NULL OR s.governorate_code = _gov)
        UNION ALL
        SELECT l.tenant_id, l.gov,
               count(*) FILTER (WHERE NOT l.is_return), coalesce(sum(l.price) FILTER (WHERE NOT l.is_return), 0),
               count(*) FILTER (WHERE l.is_return),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'new'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'confirmed'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'courier'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'delivered'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'refused'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'cancelled'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'no_answer'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'on_hold'),
               count(*) FILTER (WHERE public.admin_order_group(l.status) = 'refunded')
          FROM live l
         GROUP BY l.tenant_id, l.gov
    ),
    month AS (
        SELECT coalesce(sum(s.g_delivered), 0) AS delivered, coalesce(sum(s.g_delivered + s.g_refused), 0) AS ended
          FROM public.admin_shop_day_stats s
          CROSS JOIN clock c
         WHERE s.day >= c.today - 29
           AND (_tenant_id IS NULL OR s.tenant_id = _tenant_id)
           AND (_gov IS NULL OR s.governorate_code = _gov)
    ),
    hours AS (
        SELECT jsonb_agg(coalesce(x.n, 0) ORDER BY h.h) AS arr
          FROM generate_series(0, 23) AS h(h)
          LEFT JOIN (
              SELECT extract(hour FROM l.created_at AT TIME ZONE 'Asia/Baghdad')::integer AS h, count(*) AS n
                FROM live l WHERE NOT l.is_return GROUP BY 1
          ) x ON x.h = h.h
    ),
    shops AS (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', t.id, 'name', t.business_name, 'code', public.merchant_code(t),
                   'logo', t.branding ->> 'logo_url', 'orders', s.n, 'value', s.v
               ) ORDER BY s.n DESC, s.v DESC), '[]'::jsonb) AS arr
          FROM (
              SELECT r.tenant_id, sum(r.orders) AS n, sum(r.value) AS v FROM rows r
               GROUP BY 1 HAVING sum(r.orders) > 0 ORDER BY 2 DESC, 3 DESC LIMIT 6
          ) s
          JOIN public.tenants t ON t.id = s.tenant_id
    ),
    govs AS (
        SELECT coalesce(jsonb_agg(jsonb_build_object('code', g.gov, 'orders', g.n) ORDER BY g.n DESC), '[]'::jsonb) AS arr
          FROM (
              SELECT r.gov, sum(r.orders) AS n FROM rows r
               WHERE r.gov <> '' GROUP BY 1 HAVING sum(r.orders) > 0 ORDER BY 2 DESC LIMIT 8
          ) g
    ),
    totals AS (
        SELECT coalesce(sum(orders), 0) AS orders, coalesce(sum(value), 0) AS value,
               jsonb_build_object(
                   'new', coalesce(sum(g_new), 0), 'confirmed', coalesce(sum(g_confirmed), 0),
                   'courier', coalesce(sum(g_courier), 0), 'delivered', coalesce(sum(g_delivered), 0),
                   'refused', coalesce(sum(g_refused), 0), 'cancelled', coalesce(sum(g_cancelled), 0),
                   'no_answer', coalesce(sum(g_no_answer), 0), 'on_hold', coalesce(sum(g_on_hold), 0),
                   'refunded', coalesce(sum(g_refunded), 0), 'returns', coalesce(sum(returns), 0),
                   'all', coalesce(sum(orders + returns), 0)
               ) AS groups,
               count(DISTINCT tenant_id) FILTER (WHERE orders > 0) AS shops
          FROM rows
    )
    SELECT jsonb_build_object(
        'today', jsonb_build_object(
            'orders', (SELECT count(*) FROM live WHERE NOT is_return),
            'value', (SELECT coalesce(sum(price), 0) FROM live WHERE NOT is_return),
            'last_week_same_time', (SELECT n FROM lastweek),
            'shops', (SELECT count(DISTINCT tenant_id) FROM live WHERE NOT is_return),
            'hours', (SELECT arr FROM hours),
            'hour_now', extract(hour FROM _now AT TIME ZONE 'Asia/Baghdad')::integer
        ),
        'shops_total', (SELECT count(*) FROM public.tenants t
                         WHERE NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false)
                           AND t.status::text <> 'cancelled'),
        'delivered_30d', (SELECT jsonb_build_object('delivered', delivered, 'ended', ended) FROM month),
        'range', jsonb_build_object(
            'orders', (SELECT orders FROM totals),
            'value', (SELECT value FROM totals),
            'shops', (SELECT shops FROM totals),
            'groups', (SELECT groups FROM totals),
            'top_shops', (SELECT arr FROM shops),
            'governorates', (SELECT arr FROM govs)
        ),
        'refreshed_at', (SELECT last_run_at FROM public.admin_all_stores_state WHERE id)
    )
$function$;

-- The shops a filter can pick, busiest first.
CREATE OR REPLACE FUNCTION public.admin_all_stores_shops()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.business_name, 'code', public.merchant_code(t),
               'logo', t.branding ->> 'logo_url', 'orders', coalesce(s.n, 0)
           ) ORDER BY coalesce(s.n, 0) DESC, t.business_name), '[]'::jsonb)
      FROM public.tenants t
      LEFT JOIN (SELECT tenant_id, sum(orders) AS n FROM public.admin_shop_day_stats GROUP BY 1) s ON s.tenant_id = t.id
     WHERE NOT coalesce(t.is_demo, false) AND NOT coalesce(t.is_prospect, false)
$function$;

-- ---------------------------------------------------------------------------
-- Reads for the All customers page
-- ---------------------------------------------------------------------------

-- The numbers above the list.
CREATE OR REPLACE FUNCTION public.admin_customers_summary()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH p AS (SELECT * FROM public.admin_customer_people),
    usual AS (
        SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY o.price) AS v
          FROM public.admin_customer_order_keys k
          JOIN public.orders o ON o.id = k.order_id
         WHERE o.status IN ('delivered', 'completed') AND NOT coalesce(o.is_return, false) AND o.price > 0
    ),
    top_line AS (
        SELECT percentile_disc(0.95) WITHIN GROUP (ORDER BY spent) AS v FROM p WHERE spent > 0
    ),
    govs AS (
        SELECT coalesce(jsonb_agg(jsonb_build_object('code', g.code, 'people', g.n) ORDER BY g.n DESC), '[]'::jsonb) AS arr
          FROM (SELECT governorate_code AS code, count(*) AS n FROM p WHERE governorate_code IS NOT NULL
                 GROUP BY 1 ORDER BY 2 DESC LIMIT 6) g
    )
    SELECT jsonb_build_object(
        'people', (SELECT count(*) FROM p),
        'many_shops', (SELECT count(*) FROM p WHERE shops >= 2),
        'buyers', (SELECT count(*) FROM p WHERE delivered >= 1),
        'repeat', (SELECT count(*) FROM p WHERE delivered >= 2),
        'spent', (SELECT coalesce(sum(spent), 0) FROM p),
        'usual_order', (SELECT v FROM usual),
        'refuse_often', (SELECT count(*) FROM p WHERE refused >= 3),
        'new_week', (SELECT count(*) FROM p WHERE first_order_at >= now() - interval '7 days'),
        'top_line', (SELECT v FROM top_line),
        'governorates', (SELECT arr FROM govs),
        'refreshed_at', (SELECT last_run_at FROM public.admin_all_stores_state WHERE id)
    )
$function$;

-- One page of people. _segment: 'top', 'many_shops', 'refuse', 'new', 'repeat'.
-- _sort: 'spent', 'orders', 'shops', 'last', 'first', 'refused', 'delivered_share'.
CREATE OR REPLACE FUNCTION public.admin_customers_list(
    _search text DEFAULT NULL,
    _gov text DEFAULT NULL,
    _tenant_id uuid DEFAULT NULL,
    _segment text DEFAULT NULL,
    _sort text DEFAULT 'spent',
    _desc boolean DEFAULT true,
    _limit integer DEFAULT 40,
    _offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH q AS (
        SELECT nullif(btrim(coalesce(_search, '')), '') AS raw,
               nullif(public.search_fold_phone(coalesce(_search, '')), '') AS digits
    ),
    top_line AS (
        SELECT percentile_disc(0.95) WITHIN GROUP (ORDER BY spent) AS v
          FROM public.admin_customer_people WHERE spent > 0
    ),
    kept AS (
        SELECT p.*,
               CASE WHEN p.delivered + p.refused > 0
                    THEN p.delivered::numeric / (p.delivered + p.refused) END AS share
          FROM public.admin_customer_people p
          CROSS JOIN q
          CROSS JOIN top_line tl
         WHERE (_gov IS NULL OR p.governorate_code = _gov)
           AND (_tenant_id IS NULL OR _tenant_id = ANY (p.tenant_ids))
           AND (_segment IS NULL
                OR (_segment = 'top' AND p.spent > 0 AND p.spent >= tl.v)
                OR (_segment = 'many_shops' AND p.shops >= 2)
                OR (_segment = 'refuse' AND p.refused >= 3)
                OR (_segment = 'new' AND p.first_order_at >= now() - interval '7 days')
                OR (_segment = 'repeat' AND p.delivered >= 2))
           AND (q.raw IS NULL
                OR (q.digits IS NOT NULL AND length(q.digits) >= 4
                    AND EXISTS (SELECT 1 FROM public.admin_customer_phones cp
                                 WHERE cp.person_key = p.person_key
                                   AND cp.phone LIKE '%' || q.digits || '%'))
                OR public.normalize_arabic_text_for_search(p.name)
                   LIKE '%' || public.normalize_arabic_text_for_search(q.raw) || '%')
    ),
    page AS (
        SELECT k.*, count(*) OVER () AS total
          FROM kept k
         ORDER BY
             CASE WHEN _desc THEN
                 CASE _sort
                     WHEN 'orders' THEN k.orders::numeric
                     WHEN 'shops' THEN k.shops::numeric
                     WHEN 'refused' THEN k.refused::numeric
                     WHEN 'delivered_share' THEN coalesce(k.share, -1)
                     WHEN 'last' THEN extract(epoch FROM k.last_order_at)::numeric
                     WHEN 'first' THEN extract(epoch FROM k.first_order_at)::numeric
                     ELSE k.spent::numeric
                 END
             END DESC NULLS LAST,
             CASE WHEN NOT _desc THEN
                 CASE _sort
                     WHEN 'orders' THEN k.orders::numeric
                     WHEN 'shops' THEN k.shops::numeric
                     WHEN 'refused' THEN k.refused::numeric
                     WHEN 'delivered_share' THEN coalesce(k.share, 2)
                     WHEN 'last' THEN extract(epoch FROM k.last_order_at)::numeric
                     WHEN 'first' THEN extract(epoch FROM k.first_order_at)::numeric
                     ELSE k.spent::numeric
                 END
             END ASC NULLS LAST,
             k.spent DESC, k.person_key
         LIMIT least(greatest(coalesce(_limit, 40), 1), 100)
        OFFSET greatest(coalesce(_offset, 0), 0)
    )
    SELECT jsonb_build_object(
        'total', coalesce((SELECT max(total) FROM page),
                          CASE WHEN coalesce(_offset, 0) > 0 THEN (SELECT count(*) FROM kept) ELSE 0 END),
        'rows', coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                'key', (SELECT tk.token FROM public.admin_customer_tokens tk WHERE tk.phone = pg.person_key),
                'name', pg.name,
                'phone', public.admin_mask_phone(pg.person_key),
                'phones', cardinality(pg.phones),
                'city', pg.city,
                'gov', pg.governorate_code,
                'first_at', pg.first_order_at,
                'last_at', pg.last_order_at,
                'orders', pg.orders,
                'delivered', pg.delivered,
                'refused', pg.refused,
                'open', pg.open,
                'spent', pg.spent,
                'shops', pg.shops,
                'top', (SELECT tl.v FROM top_line tl) IS NOT NULL AND pg.spent > 0 AND pg.spent >= (SELECT tl.v FROM top_line tl),
                'shop_list', (
                    SELECT coalesce(jsonb_agg(jsonb_build_object(
                               'id', t.id, 'name', t.business_name, 'code', public.merchant_code(t),
                               'logo', t.branding ->> 'logo_url', 'spent', s.spent, 'orders', s.orders
                           ) ORDER BY u.ord), '[]'::jsonb)
                      FROM unnest(pg.tenant_ids[1:5]) WITH ORDINALITY u(tid, ord)
                      JOIN public.tenants t ON t.id = u.tid
                      LEFT JOIN public.admin_customer_person_shops s
                        ON s.person_key = pg.person_key AND s.tenant_id = u.tid
                )
            ) ORDER BY pg.rn)
            FROM (SELECT p2.*, row_number() OVER () AS rn FROM page p2) pg
        ), '[]'::jsonb)
    )
$function$;

-- One person: their numbers, spend per shop and every order across shops.
-- _key is the id of any of the person's numbers (the list's key or an order's person).
CREATE OR REPLACE FUNCTION public.admin_customer_detail(_key uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    WITH me AS (
        SELECT p.*
          FROM public.admin_customer_phones cp
          JOIN public.admin_customer_people p ON p.person_key = cp.person_key
         WHERE cp.phone = public.admin_customer_phone_of(_key)
    ),
    my_orders AS (
        SELECT o.*, k.k1, k.k2
          FROM me
          JOIN public.admin_customer_phones cp ON cp.person_key = me.person_key
          JOIN public.admin_customer_order_keys k ON k.k1 = cp.phone
          JOIN public.orders o ON o.id = k.order_id
    )
    SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM me) THEN NULL ELSE jsonb_build_object(
        'key', (SELECT tk.token FROM public.admin_customer_tokens tk WHERE tk.phone = me.person_key),
        'name', me.name,
        'city', me.city,
        'gov', me.governorate_code,
        'first_at', me.first_order_at,
        'last_at', me.last_order_at,
        'orders', me.orders,
        'delivered', me.delivered,
        'refused', me.refused,
        'open', me.open,
        'spent', me.spent,
        'shops', me.shops,
        'usual_order', (
            SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY mo.price)
              FROM my_orders mo
             WHERE mo.status IN ('delivered', 'completed') AND NOT coalesce(mo.is_return, false)),
        'names', (
            SELECT coalesce(jsonb_agg(x.name ORDER BY x.n DESC), '[]'::jsonb)
              FROM (SELECT nullif(btrim(mo.customer_name), '') AS name, count(*) AS n FROM my_orders mo
                     GROUP BY 1 HAVING nullif(btrim(mo.customer_name), '') IS NOT NULL ORDER BY 2 DESC LIMIT 4) x),
        'phones', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'id', (SELECT tk.token FROM public.admin_customer_tokens tk WHERE tk.phone = ph.phone),
                       'masked', public.admin_mask_phone(ph.phone),
                       'main', ph.phone = me.person_key,
                       -- How this number joined the person: on an order, or by hand.
                       'how', CASE
                           WHEN ph.phone = me.person_key THEN 'main'
                           WHEN EXISTS (SELECT 1 FROM my_orders mo WHERE mo.k2 = ph.phone OR mo.k1 = ph.phone
                                           AND mo.k2 IS NOT NULL) THEN 'order'
                           ELSE 'link' END,
                       'link', (
                           SELECT jsonb_build_object('id', l.id, 'at', l.linked_at,
                                                     'by', coalesce(au.display_name, au.email))
                             FROM public.admin_customer_links l
                             LEFT JOIN public.admin_users au ON au.user_id = l.linked_by
                            WHERE l.undone_at IS NULL AND (l.phone_a = ph.phone OR l.phone_b = ph.phone)
                            ORDER BY l.linked_at DESC LIMIT 1)
                   ) ORDER BY ph.phone = me.person_key DESC, ph.phone), '[]'::jsonb)
              FROM unnest(me.phones) AS ph(phone)),
        'shop_list', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'id', t.id, 'name', t.business_name, 'code', public.merchant_code(t),
                       'logo', t.branding ->> 'logo_url',
                       'orders', s.orders, 'delivered', s.delivered, 'refused', s.refused, 'spent', s.spent,
                       'first_at', s.first_order_at, 'last_at', s.last_order_at
                   ) ORDER BY s.spent DESC, s.orders DESC, t.business_name), '[]'::jsonb)
              FROM public.admin_customer_person_shops s
              JOIN public.tenants t ON t.id = s.tenant_id
             WHERE s.person_key = me.person_key),
        'order_list', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'id', x.id, 'code', x.order_id, 'at', x.created_at, 'status', x.status,
                       'group', public.admin_order_group(x.status),
                       'price', coalesce(x.price, 0), 'is_return', coalesce(x.is_return, false),
                       'city', nullif(btrim(x.city), ''),
                       'items', (
                           SELECT coalesce(jsonb_agg(jsonb_build_object(
                                      'name', i.value ->> 'name',
                                      'qty', coalesce((i.value ->> 'quantity')::numeric, 1),
                                      'image', i.value ->> 'image_url') ORDER BY i.ordinality), '[]'::jsonb)
                             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(x.items) = 'array' THEN x.items ELSE '[]'::jsonb END)
                                  WITH ORDINALITY i
                            WHERE i.ordinality <= 3),
                       'shop', jsonb_build_object('id', t.id, 'name', t.business_name, 'code', public.merchant_code(t),
                                                  'logo', t.branding ->> 'logo_url')
                   ) ORDER BY x.created_at DESC), '[]'::jsonb)
              FROM (SELECT * FROM my_orders ORDER BY created_at DESC LIMIT 300) x
              JOIN public.tenants t ON t.id = x.tenant_id),
        'refreshed_at', me.refreshed_at
    ) END
    FROM me
    RIGHT JOIN (SELECT 1) one ON true
$function$;

-- ---------------------------------------------------------------------------
-- Writes: super admins only, each one in the Activity log
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_is_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.admin_users au
         WHERE au.user_id = _user_id AND au.admin_role = 'super_admin' AND au.is_active
    )
$function$;

-- Show the full numbers of one person (_key) or one order (_order_id).
CREATE OR REPLACE FUNCTION public.admin_customer_reveal(
    _admin_user_id uuid,
    _actor_email text,
    _key uuid DEFAULT NULL,
    _order_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
    _phones text[];
    _tenant uuid;
    _code text;
    _person text;
BEGIN
    IF NOT public.admin_is_super_admin(_admin_user_id) THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;

    IF _order_id IS NOT NULL THEN
        SELECT o.tenant_id, o.order_id,
               array_remove(ARRAY[nullif(btrim(o.phone), ''),
                                  CASE WHEN public.loyalty_phone_key(o.secondary_phone)
                                            IS DISTINCT FROM public.loyalty_phone_key(o.phone)
                                       THEN nullif(btrim(o.secondary_phone), '') END], NULL)
          INTO _tenant, _code, _phones
          FROM public.orders o
         WHERE o.id = _order_id
           AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
           AND public.admin_is_customer_shop(o.tenant_id);
        IF _code IS NULL THEN
            RAISE EXCEPTION 'order not found' USING ERRCODE = 'P0002';
        END IF;
        _person := public.loyalty_phone_key(_phones[1]);
    ELSIF _key IS NOT NULL THEN
        SELECT cp.person_key, p.phones INTO _person, _phones
          FROM public.admin_customer_phones cp
          JOIN public.admin_customer_people p ON p.person_key = cp.person_key
         WHERE cp.phone = public.admin_customer_phone_of(_key);
        IF _person IS NULL THEN
            RAISE EXCEPTION 'customer not found' USING ERRCODE = 'P0002';
        END IF;
    ELSE
        RAISE EXCEPTION 'nothing to show' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_admin_user_id, _actor_email, _tenant, 'reveal_customer_phone',
            jsonb_build_object('customer', public.admin_mask_phone(_person),
                               'order', _code,
                               'numbers', cardinality(_phones)));

    RETURN jsonb_build_object('phones', to_jsonb(_phones));
END;
$function$;

-- "Same person": join the people that hold the numbers _key_a and _key_b.
CREATE OR REPLACE FUNCTION public.admin_customer_same_person(
    _admin_user_id uuid,
    _actor_email text,
    _key_a uuid,
    _key_b uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
    _a text := public.admin_customer_phone_of(_key_a);
    _b text := public.admin_customer_phone_of(_key_b);
    _pa text;
    _pb text;
    _link uuid;
    _now_key text;
BEGIN
    IF NOT public.admin_is_super_admin(_admin_user_id) THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;
    SELECT person_key INTO _pa FROM public.admin_customer_phones WHERE phone = _a;
    SELECT person_key INTO _pb FROM public.admin_customer_phones WHERE phone = _b;
    IF _pa IS NULL OR _pb IS NULL THEN
        RAISE EXCEPTION 'customer not found' USING ERRCODE = 'P0002';
    END IF;
    IF _pa = _pb THEN
        RAISE EXCEPTION 'already the same person' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.admin_customer_links (phone_a, phone_b, linked_by)
    VALUES (least(_pa, _pb), greatest(_pa, _pb), _admin_user_id)
    RETURNING id INTO _link;

    PERFORM public.admin_customers_rebuild(ARRAY[_pa, _pb]);
    SELECT person_key INTO _now_key FROM public.admin_customer_phones WHERE phone = _pa;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_admin_user_id, _actor_email, NULL, 'customer_same_person',
            jsonb_build_object('link', _link, 'customers',
                               jsonb_build_array(public.admin_mask_phone(_pa), public.admin_mask_phone(_pb))));

    RETURN jsonb_build_object('link', _link,
        'key', (SELECT token FROM public.admin_customer_tokens WHERE phone = _now_key));
END;
$function$;

-- Undo one "Same person" join.
CREATE OR REPLACE FUNCTION public.admin_customer_same_person_undo(
    _admin_user_id uuid,
    _actor_email text,
    _link_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
    _a text;
    _b text;
BEGIN
    IF NOT public.admin_is_super_admin(_admin_user_id) THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;
    UPDATE public.admin_customer_links
       SET undone_at = now(), undone_by = _admin_user_id
     WHERE id = _link_id AND undone_at IS NULL
    RETURNING phone_a, phone_b INTO _a, _b;
    IF _a IS NULL THEN
        RAISE EXCEPTION 'join not found' USING ERRCODE = 'P0002';
    END IF;

    PERFORM public.admin_customers_rebuild(ARRAY[_a, _b]);

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_admin_user_id, _actor_email, NULL, 'customer_same_person_undone',
            jsonb_build_object('link', _link_id, 'customers',
                               jsonb_build_array(public.admin_mask_phone(_a), public.admin_mask_phone(_b))));

    RETURN jsonb_build_object(
        'keys', jsonb_build_array(
            (SELECT tk.token FROM public.admin_customer_phones cp
               JOIN public.admin_customer_tokens tk ON tk.phone = cp.person_key WHERE cp.phone = _a),
            (SELECT tk.token FROM public.admin_customer_phones cp
               JOIN public.admin_customer_tokens tk ON tk.phone = cp.person_key WHERE cp.phone = _b)));
END;
$function$;

-- ---------------------------------------------------------------------------
-- Rights: service role only
-- ---------------------------------------------------------------------------

DO $rights$
DECLARE
    _fn text;
BEGIN
    FOREACH _fn IN ARRAY ARRAY[
        'public.admin_order_group(text)',
        'public.admin_mask_phone(text)',
        'public.admin_is_customer_shop(uuid)',
        'public.admin_customers_rebuild(text[])',
        'public.admin_shop_days_rebuild(uuid[], date[])',
        'public.admin_all_stores_refresh(boolean)',
        'public.admin_range_start(text, date)',
        'public.admin_all_orders(uuid, text, text, text, text, timestamptz, uuid, integer, timestamptz)',
        'public.admin_all_orders_strip(uuid, text, text, timestamptz)',
        'public.admin_all_stores_shops()',
        'public.admin_customers_summary()',
        'public.admin_customers_list(text, text, uuid, text, text, boolean, integer, integer)',
        'public.admin_customer_detail(uuid)',
        'public.admin_customer_phone_of(uuid)',
        'public.admin_is_super_admin(uuid)',
        'public.admin_customer_reveal(uuid, text, uuid, uuid)',
        'public.admin_customer_same_person(uuid, text, uuid, uuid)',
        'public.admin_customer_same_person_undo(uuid, text, uuid)'
    ] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', _fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', _fn);
    END LOOP;
END;
$rights$;
