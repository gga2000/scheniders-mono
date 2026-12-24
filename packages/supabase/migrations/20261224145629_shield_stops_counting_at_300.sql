-- Shield reads less for the same answers (500-shop copy: a page of customers
-- 86 -> 25 ms).
--   * a store's weight is full at 300 deliveries, so counting stops there
--     instead of reading every delivery of every other store;
--   * the 500-new-numbers-an-hour guard only reads the store's whole order book
--     in an hour that had 500+ orders;
--   * MATERIALIZED: the guard is one answer, and the planner could work it out
--     again for every phone (1.1 s seen on the copy).

CREATE INDEX IF NOT EXISTS shield_events_delivered_idx ON shield.events (tenant_id) WHERE outcome = 'delivered';

CREATE OR REPLACE FUNCTION shield.trust(p_tenant_id uuid, p_norms text[])
 RETURNS TABLE(phone text, trust integer, trust_new boolean, trust_steps jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    r record;
    v_norm text;
    v_pts integer;
    v_d integer;
    v_cap integer;
    v_w numeric;
    v_used jsonb;
    v_bad_tenants uuid[];
    v_pattern boolean;
    v_steps jsonb;
    -- The demo store reads only its own records (B13).
    v_demo boolean := public.tenant_is_demo(p_tenant_id);
BEGIN
    FOR r IN
        WITH k AS (
            SELECT pk.norm, pk.key
              FROM shield.phone_keys(ARRAY(SELECT DISTINCT n FROM unnest(p_norms) n
                                            WHERE length(n) = 10)) pk
        ), other_store AS (
            -- The other stores holding each phone. The demo store is never
            -- one of them, and the demo store asking sees none.
            SELECT DISTINCT k.key, e.tenant_id
              FROM k
              JOIN shield.events e ON e.phone_key = k.key
             WHERE e.tenant_id <> p_tenant_id
               AND NOT v_demo
               AND NOT EXISTS (SELECT 1 FROM public.tenants dt
                                WHERE dt.id = e.tenant_id AND dt.is_demo)
        ), volume AS (
            -- Each of those stores' own delivered volume, counted once, up to
            -- 300: the weight below is full from there (0.25 + 300/400 = 1).
            SELECT s.tenant_id,
                   (SELECT count(*) FROM (SELECT 1 FROM shield.events d
                                           WHERE d.tenant_id = s.tenant_id AND d.outcome = 'delivered'
                                           LIMIT 300) c) AS delivered
              FROM (SELECT DISTINCT o.tenant_id FROM other_store o) s
        ), gate AS (
            -- Only stores with a real delivery record (40+) corroborate a phone.
            SELECT o.key, count(*) FILTER (WHERE v.delivered >= 40) AS others
              FROM other_store o
              JOIN volume v ON v.tenant_id = o.tenant_id
             GROUP BY o.key
        )
        SELECT k.norm, ev.tenant_id, ev.outcome, ev.category, ev.own,
               COALESCE(v.delivered, 0) AS delivered
          FROM k
          LEFT JOIN gate g ON g.key = k.key
          LEFT JOIN LATERAL (
              SELECT e.tenant_id, e.outcome, e.category, e.tenant_id = p_tenant_id AS own,
                     e.occurred_at, e.base_id
                FROM shield.events e
               WHERE e.phone_key = k.key
                 AND (e.tenant_id = p_tenant_id
                      OR (COALESCE(g.others, 0) >= 2
                          AND NOT EXISTS (SELECT 1 FROM shield.holds h
                                           WHERE h.tenant_id = e.tenant_id
                                             AND h.day = (e.updated_at AT TIME ZONE 'Asia/Baghdad')::date
                                             AND h.status <> 'released')
                          AND NOT EXISTS (SELECT 1 FROM public.tenants dt
                                           WHERE dt.id = e.tenant_id AND dt.is_demo)))
          ) ev ON true
          LEFT JOIN volume v ON v.tenant_id = ev.tenant_id
         ORDER BY k.norm, ev.occurred_at, ev.base_id, ev.tenant_id
    LOOP
        IF v_norm IS DISTINCT FROM r.norm THEN
            IF v_norm IS NOT NULL THEN
                phone := v_norm;
                trust := v_pts;
                trust_new := jsonb_array_length(v_steps) = 0;
                trust_steps := v_steps;
                RETURN NEXT;
            END IF;
            v_norm := r.norm;
            v_pts := 100;
            v_used := '{}'::jsonb;
            v_bad_tenants := '{}'::uuid[];
            v_pattern := false;
            v_steps := '[]'::jsonb;
        END IF;
        -- A phone with no counted event: a new customer at 100.
        CONTINUE WHEN r.tenant_id IS NULL;

        v_w := CASE WHEN r.own THEN 1.0 ELSE LEAST(1.0, 0.25 + r.delivered / 400.0) END;
        IF r.outcome = 'delivered' THEN
            v_d := LEAST(round(15 * v_w)::int, 100 - v_pts);
        ELSE
            v_d := -round(shield.trust_penalty(r.category) * v_w)::int;
            IF NOT r.own THEN
                v_cap := round(50 * v_w)::int;
                v_d := GREATEST(v_d, -(v_cap - COALESCE((v_used ->> r.tenant_id::text)::int, 0)));
            END IF;
            v_d := GREATEST(v_d, -v_pts);
            IF NOT r.own THEN
                v_used := v_used || jsonb_build_object(r.tenant_id::text,
                          COALESCE((v_used ->> r.tenant_id::text)::int, 0) - v_d);
            END IF;
            IF (r.own OR r.delivered >= 40) AND NOT (r.tenant_id = ANY (v_bad_tenants)) THEN
                v_bad_tenants := v_bad_tenants || r.tenant_id;
            END IF;
        END IF;
        v_pts := v_pts + v_d;
        v_steps := v_steps || jsonb_build_array(jsonb_build_object(
            'src', CASE WHEN r.own THEN 'own' ELSE 'net' END,
            'kind', COALESCE(r.category, 'delivered'),
            'pts', v_d));

        IF NOT v_pattern AND cardinality(v_bad_tenants) >= 2 THEN
            v_pattern := true;
            v_d := -LEAST(10, v_pts);
            v_pts := v_pts + v_d;
            v_steps := v_steps || jsonb_build_array(jsonb_build_object('src', 'net', 'kind', 'pattern', 'pts', v_d));
        END IF;
    END LOOP;

    IF v_norm IS NOT NULL THEN
        phone := v_norm;
        trust := v_pts;
        trust_new := jsonb_array_length(v_steps) = 0;
        trust_steps := v_steps;
        RETURN NEXT;
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION shield.compute(p_tenant_id uuid, p_norms text[])
 RETURNS TABLE(phone text, band text, score integer, confidence text, stores integer, outcomes integer, delivered integer, delivered_stores integer, bad jsonb, sequence text[], last_bad_orders_ago integer, trend text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    WITH ph AS (
        SELECT n AS phone, shield.phone_key(n) AS k
          FROM (SELECT DISTINCT unnest(p_norms) AS n) x
         WHERE length(n) = 10
    ), ev AS (
        SELECT ph.phone, e.tenant_id, e.outcome, e.category, e.occurred_at,
               row_number() OVER (PARTITION BY ph.phone ORDER BY e.occurred_at DESC, e.base_id) - 1 AS newer
          FROM ph
          JOIN shield.events e ON e.phone_key = ph.k AND e.tenant_id <> p_tenant_id
         WHERE NOT EXISTS (SELECT 1 FROM shield.holds h
                            WHERE h.tenant_id = e.tenant_id
                              AND h.day = (e.updated_at AT TIME ZONE 'Asia/Baghdad')::date
                              AND h.status <> 'released')
           AND NOT EXISTS (SELECT 1 FROM public.tenants dt WHERE dt.id = e.tenant_id AND dt.is_demo)
           AND NOT public.tenant_is_demo(p_tenant_id)
    ), tw AS (
        -- Store weight: grows with the store's own delivered volume (0.25 → 1),
        -- full at 300, so counting stops there.
        SELECT t.tenant_id,
               0.25 + (SELECT count(*) FROM (SELECT 1 FROM shield.events d
                                                 WHERE d.tenant_id = t.tenant_id AND d.outcome = 'delivered'
                                                 LIMIT 300) c) / 400.0 AS w
          FROM (SELECT DISTINCT tenant_id FROM ev) t
    ), wev AS (
        SELECT ev.*, power(0.75, ev.newer) * tw.w *
               CASE ev.category
                   WHEN 'refused' THEN 1.0 WHEN 'no_answer' THEN 0.8 WHEN 'phone_off' THEN 0.8
                   WHEN 'wrong_info' THEN 0.7 WHEN 'refused_unspecified' THEN 0.6
                   WHEN 'changed_mind' THEN 0.5 WHEN 'not_available' THEN 0.4
                   ELSE 1.0 END AS wt
          FROM ev JOIN tw USING (tenant_id)
    ), per_store AS (
        -- One store's bad weight on one phone is capped.
        SELECT phone, tenant_id,
               LEAST(1.5, COALESCE(sum(wt) FILTER (WHERE outcome = 'bad'), 0)) AS bad_w,
               COALESCE(sum(wt) FILTER (WHERE outcome = 'delivered'), 0) AS good_w
          FROM wev GROUP BY phone, tenant_id
    ), agg AS (
        SELECT phone,
               count(*)::int AS stores,
               COALESCE(sum(bad_w), 0) AS bad_w,
               sum(good_w) AS good_w
          FROM per_store GROUP BY phone
    ), cats AS (
        SELECT phone, jsonb_object_agg(category, jsonb_build_object('count', n, 'stores', s)) AS bad
          FROM (SELECT phone, category, count(*)::int AS n, count(DISTINCT tenant_id)::int AS s
                  FROM ev WHERE outcome = 'bad' GROUP BY phone, category) c
         GROUP BY phone
    ), seq AS (
        SELECT phone,
               array_agg(CASE WHEN outcome = 'delivered' THEN 'D'
                              WHEN category IN ('refused', 'refused_unspecified') THEN 'R'
                              WHEN category IN ('no_answer', 'phone_off') THEN 'N'
                              WHEN category = 'changed_mind' THEN 'C'
                              ELSE 'O' END ORDER BY newer DESC) FILTER (WHERE newer < 10) AS sequence,
               min(newer) FILTER (WHERE outcome = 'bad')::int AS last_bad,
               count(*)::int AS outcomes,
               count(*) FILTER (WHERE outcome = 'delivered')::int AS delivered,
               count(DISTINCT tenant_id) FILTER (WHERE outcome = 'delivered')::int AS delivered_stores,
               bool_or(outcome = 'bad') AS any_bad,
               bool_and(outcome = 'delivered') FILTER (WHERE newer < 2) AS last_two_good,
               bool_or(outcome = 'bad') FILTER (WHERE newer = 0) AS newest_bad,
               count(*) FILTER (WHERE outcome = 'bad' AND newer < 3) AS recent_bad
          FROM ev GROUP BY phone
    )
    SELECT ph.phone,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN 'none'
                WHEN r.risk >= 60 THEN 'red'
                WHEN r.risk >= 30 THEN 'yellow'
                ELSE 'green' END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL ELSE r.risk END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL
                WHEN s.outcomes >= 6 AND a.stores >= 3 THEN 'high'
                WHEN s.outcomes >= 3 THEN 'medium' ELSE 'low' END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL ELSE a.stores END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL ELSE s.outcomes END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL ELSE s.delivered END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL ELSE s.delivered_stores END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL ELSE COALESCE(c.bad, '{}'::jsonb) END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL ELSE s.sequence END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL ELSE s.last_bad END,
           CASE WHEN COALESCE(a.stores, 0) < 2 THEN NULL
                WHEN NOT s.any_bad THEN 'steady'
                WHEN s.last_two_good THEN 'improving'
                WHEN s.newest_bad AND s.recent_bad >= 2 THEN 'worsening'
                ELSE 'steady' END
      FROM ph
      LEFT JOIN agg a ON a.phone = ph.phone
      LEFT JOIN cats c ON c.phone = ph.phone
      LEFT JOIN seq s ON s.phone = ph.phone
      LEFT JOIN LATERAL (
          SELECT round(100 * a.bad_w / NULLIF(a.bad_w + a.good_w + 1.5, 0))::int AS risk
      ) r ON true;
$function$;

CREATE OR REPLACE FUNCTION public.shield_lookup(p_phones text[])
 RETURNS TABLE(phone text, band text, score integer, confidence text, stores integer, outcomes integer, delivered integer, delivered_stores integer, bad jsonb, sequence text[], last_bad_orders_ago integer, trend text, trust integer, trust_new boolean, trust_steps jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_report boolean := public.tenant_has_feature(v_tenant, 'shield.report');
    v_norms text[];
    v_recent bigint;
BEGIN
    IF COALESCE(cardinality(p_phones), 0) = 0 THEN RETURN; END IF;
    IF cardinality(p_phones) > 200 THEN
        RAISE EXCEPTION 'shield_lookup: at most 200 phones per call' USING ERRCODE = '22023';
    END IF;

    -- Only numbers that already ordered from this store: nobody can map the
    -- network by pasting phone lists.
    SELECT array_agg(DISTINCT n) INTO v_norms
      FROM (SELECT public.normalize_phone_for_search(p) AS n FROM unnest(p_phones) p) x
     WHERE length(n) = 10
       AND EXISTS (SELECT 1 FROM public.customer_trust ct WHERE ct.tenant_id = v_tenant AND ct.phone = x.n);
    IF v_norms IS NULL THEN RETURN; END IF;

    -- Same new-number burst guard as shield_customer_trust: when a store adds
    -- 500+ new numbers in an hour (bulk fake orders), those numbers wait an
    -- hour before they show network data.
    -- 500+ new numbers need 500+ orders in that hour, so on a normal hour the
    -- store's whole order book is not read.
    IF (SELECT count(*) FROM (SELECT 1 FROM public.orders o
                               WHERE o.tenant_id = v_tenant AND o.created_at > now() - interval '1 hour'
                               LIMIT 501) x) > 500 THEN
        WITH ph AS (
            SELECT public.normalize_phone_for_search(o.phone) AS n, min(o.created_at) AS first_at
              FROM public.orders o
             WHERE o.tenant_id = v_tenant AND o.deleted_at IS NULL AND NOT COALESCE(o.is_test, false)
             GROUP BY 1
        ), burst AS MATERIALIZED (
            SELECT count(*) > 500 AS on FROM ph WHERE ph.first_at > now() - interval '1 hour'
        )
        SELECT array_agg(x.n) INTO v_norms
          FROM unnest(v_norms) AS x(n), burst
         WHERE NOT (burst.on AND EXISTS (SELECT 1 FROM ph WHERE ph.n = x.n AND ph.first_at > now() - interval '1 hour'));
    END IF;
    IF v_norms IS NULL THEN RETURN; END IF;

    SELECT COALESCE(sum(l.phones), 0) INTO v_recent
      FROM shield.lookup_log l
     WHERE l.tenant_id = v_tenant AND l.at > now() - interval '1 hour';
    IF v_recent + cardinality(v_norms) > 6000 THEN
        RAISE EXCEPTION 'shield_lookup: hourly lookup limit reached' USING ERRCODE = '54000';
    END IF;
    INSERT INTO shield.lookup_log (tenant_id, phones) VALUES (v_tenant, cardinality(v_norms));

    -- Without the report (Start), only the colour and the score leave.
    RETURN QUERY
    SELECT c.phone, c.band, c.score, c.confidence,
           CASE WHEN v_report THEN c.stores END,
           CASE WHEN v_report THEN c.outcomes END,
           CASE WHEN v_report THEN c.delivered END,
           CASE WHEN v_report THEN c.delivered_stores END,
           CASE WHEN v_report THEN c.bad END,
           CASE WHEN v_report THEN c.sequence END,
           CASE WHEN v_report THEN c.last_bad_orders_ago END,
           CASE WHEN v_report THEN c.trend END,
           t.trust, t.trust_new,
           CASE WHEN v_report THEN t.trust_steps ELSE '[]'::jsonb END
      FROM shield.compute(v_tenant, v_norms) c
      JOIN shield.trust(v_tenant, v_norms) t ON t.phone = c.phone;
END;
$function$;

CREATE OR REPLACE FUNCTION public.shield_customer_trust()
 RETURNS TABLE(phone text, trust integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
BEGIN
    RETURN QUERY
    WITH ph AS (
        -- Each written form of a phone is folded once, not once per order.
        SELECT public.normalize_phone_for_search(r.phone) AS n, min(r.first_at) AS first_at
          FROM (SELECT o.phone, min(o.created_at) AS first_at
                  FROM public.orders o
                 WHERE o.tenant_id = v_tenant AND o.deleted_at IS NULL AND NOT COALESCE(o.is_test, false)
                 GROUP BY o.phone) r
         GROUP BY 1
    ), burst AS MATERIALIZED (
        SELECT count(*) > 500 AS on FROM ph WHERE ph.first_at > now() - interval '1 hour'
    ), cand AS (
        SELECT ph.n
          FROM ph, burst
         WHERE length(ph.n) = 10
           AND NOT (burst.on AND ph.first_at > now() - interval '1 hour')
    ), risky AS (
        SELECT array_agg(k.norm) AS a
          FROM shield.phone_keys(ARRAY(SELECT cand.n FROM cand)) k
         WHERE EXISTS (SELECT 1 FROM shield.events e
                        WHERE e.phone_key = k.key
                          AND e.outcome <> 'delivered')
    )
    SELECT t.phone, t.trust
      FROM shield.trust(v_tenant, (SELECT risky.a FROM risky)) t
     WHERE NOT t.trust_new AND t.trust < 80;
END;
$function$;
