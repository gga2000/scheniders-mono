-- =============================================================================
-- Admin app package 5, All stores: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after 20261216050000_admin_all_stores.sql)
--   Access:
--     * anon and authenticated can run none of the functions and read none
--       of the tables; the service role (the admin app) can do both, and
--       every read below is made as the service role.
--     * the writes (reveal, Same person, undo) refuse a support login: only
--       an active super admin.
--   Which orders count: demo store, lead store, test, practice, stock-take,
--   deleted rows and abandoned carts are in no list and no number.
--   One person:
--     * a second number on an order joins two numbers, across shops and
--       phone formats (+964 770 ..., 0770 ...);
--     * a return is listed but is not a purchase; spent is what the shop's own
--       Customers page says: delivered money, less what was paid back.
--   The refresh is incremental: a new order that carries two known numbers
--   joins their people; taking the second number off splits them again.
--   Same person: joins two people, logs it, and undo splits them again.
--   Phones: no list or detail ever carries a full number; reveal does, and
--   writes who asked to the Activity log.
--
-- Runs in CI through run.sh: admin-all-stores.fixture.sql, then the migration
-- in admin-all-stores.migrations, then the newest helper definitions.
-- RESULT: 'ALL ASSERTIONS PASSED', or an error that lists every failed check.
-- =============================================================================

BEGIN;

SELECT set_config('tt.failures', '', true);

CREATE OR REPLACE FUNCTION pg_temp.check(_name text, _ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF _ok IS NOT TRUE THEN
        PERFORM set_config('tt.failures', current_setting('tt.failures') || _name || '; ', true);
    END IF;
END $$;

-- The id the pages use for a number.
CREATE OR REPLACE FUNCTION pg_temp.tok(_phone text) RETURNS uuid LANGUAGE sql AS $$
    SELECT token FROM public.admin_customer_tokens WHERE phone = _phone
$$;
GRANT EXECUTE ON FUNCTION pg_temp.tok(text) TO PUBLIC;

CREATE OR REPLACE FUNCTION pg_temp.pick(_arr jsonb, _key text, _value text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT e FROM jsonb_array_elements(coalesce(_arr, '[]'::jsonb)) AS e WHERE e->>_key = _value LIMIT 1
$$;

-- Catalog: rights -------------------------------------------------------------
DO $$
DECLARE
    _fn text;
    _t text;
BEGIN
    FOREACH _fn IN ARRAY ARRAY[
        'public.admin_all_stores_refresh(boolean)',
        'public.admin_all_orders(uuid, text, text, text, text, timestamptz, uuid, integer, timestamptz)',
        'public.admin_all_orders_strip(uuid, text, text, timestamptz)',
        'public.admin_all_stores_shops()',
        'public.admin_customers_summary()',
        'public.admin_customers_list(text, text, uuid, text, text, boolean, integer, integer)',
        'public.admin_customer_detail(uuid)',
        'public.admin_customer_reveal(uuid, text, uuid, uuid)',
        'public.admin_customer_same_person(uuid, text, uuid, uuid)',
        'public.admin_customer_same_person_undo(uuid, text, uuid)',
        'public.admin_customers_rebuild(text[])'
    ] LOOP
        PERFORM pg_temp.check('access: anon may run ' || _fn, NOT has_function_privilege('anon', _fn, 'EXECUTE'));
        PERFORM pg_temp.check('access: authenticated may run ' || _fn, NOT has_function_privilege('authenticated', _fn, 'EXECUTE'));
        PERFORM pg_temp.check('access: service role cannot run ' || _fn, has_function_privilege('service_role', _fn, 'EXECUTE'));
    END LOOP;
    FOREACH _t IN ARRAY ARRAY[
        'public.admin_customer_order_keys', 'public.admin_customer_links', 'public.admin_customer_phones',
        'public.admin_customer_people', 'public.admin_customer_person_shops', 'public.admin_shop_day_stats',
        'public.admin_all_stores_state', 'public.admin_customer_tokens'
    ] LOOP
        PERFORM pg_temp.check('access: authenticated may read ' || _t, NOT has_table_privilege('authenticated', _t, 'SELECT'));
        PERFORM pg_temp.check('access: anon may read ' || _t, NOT has_table_privilege('anon', _t, 'SELECT'));
        PERFORM pg_temp.check('access: service role cannot read ' || _t, has_table_privilege('service_role', _t, 'SELECT'));
        PERFORM pg_temp.check('rls off on ' || _t,
            (SELECT relrowsecurity FROM pg_class WHERE oid = _t::regclass));
    END LOOP;
END $$;

-- First fill, as the nightly job does -----------------------------------------
SELECT public.admin_all_stores_refresh(true);

DO $$
DECLARE
    _summary jsonb;
    _list jsonb;
    _ahmed jsonb;
    _detail jsonb;
    _orders jsonb;
    _strip jsonb;
    _n integer;
    _blocked boolean;
    _t_ahmed uuid := pg_temp.tok('07701112222');
    _t_second uuid := pg_temp.tok('07709998888');
BEGIN
    SET LOCAL ROLE service_role;
    _summary := public.admin_customers_summary();
    _list := public.admin_customers_list(NULL, NULL, NULL, NULL, 'spent', true, 40, 0);
    _detail := public.admin_customer_detail(_t_second);
    _orders := public.admin_all_orders(NULL, NULL, NULL, NULL, 'all', NULL, NULL, 40, now());
    _strip := public.admin_all_orders_strip(NULL, NULL, 'all', now());
    RESET ROLE;

    PERFORM pg_temp.check('people: three people', (_summary->>'people')::int = 3);
    PERFORM pg_temp.check('people: list total 3', (_list->>'total')::int = 3);
    _ahmed := _list->'rows'->0;
    PERFORM pg_temp.check('ahmed: top by spend', (_ahmed->>'key')::uuid = _t_ahmed);
    PERFORM pg_temp.check('ahmed: two numbers', (_ahmed->>'phones')::int = 2);
    PERFORM pg_temp.check('ahmed: 3 orders, return not counted', (_ahmed->>'orders')::int = 3);
    PERFORM pg_temp.check('ahmed: 2 delivered', (_ahmed->>'delivered')::int = 2);
    PERFORM pg_temp.check('ahmed: 1 refused', (_ahmed->>'refused')::int = 1);
    -- A1 30,000 kept; B1 20,000 came back whole as B2.
    PERFORM pg_temp.check('ahmed: spent is delivered money less the refund', (_ahmed->>'spent')::bigint = 30000);
    PERFORM pg_temp.check('ahmed: nothing spent at the shop that paid it back',
        pg_temp.pick(_ahmed->'shop_list', 'code', '100095')->>'spent' = '0');
    PERFORM pg_temp.check('spent: the same total as the shops'' own Customers pages',
        (SELECT sum(spent) FROM public.admin_customer_person_shops)
          = (SELECT sum(f.spend_delta) FROM public.customer_order_facts f
               JOIN public.admin_customer_order_keys k ON k.order_id = f.id));
    PERFORM pg_temp.check('ahmed: two shops', (_ahmed->>'shops')::int = 2);
    PERFORM pg_temp.check('ahmed: most used name', _ahmed->>'name' = 'أحمد كاظم');
    PERFORM pg_temp.check('ahmed: shop with most spend first',
        _ahmed->'shop_list'->0->>'code' = '100012' AND (_ahmed->'shop_list'->0->>'spent')::int = 30000);
    PERFORM pg_temp.check('phones: list half hidden', _ahmed->>'phone' = '0770 ••• 2222');
    PERFORM pg_temp.check('phones: no full number in the list', position('07701112222' IN _list::text) = 0
                          AND position('07709998888' IN _list::text) = 0);

    PERFORM pg_temp.check('detail: any of the numbers opens the person', (_detail->>'key')::uuid = _t_ahmed);
    PERFORM pg_temp.check('detail: 4 order lines with the return', jsonb_array_length(_detail->'order_list') = 4);
    PERFORM pg_temp.check('detail: second number joined on an order',
        pg_temp.pick(_detail->'phones', 'masked', '0770 ••• 8888')->>'how' = 'order');
    PERFORM pg_temp.check('detail: no full number', position('07709998888' IN _detail::text) = 0
                          AND position('7709998888' IN _detail::text) = 0);
    PERFORM pg_temp.check('detail: unknown person is null', public.admin_customer_detail(gen_random_uuid()) IS NULL);

    PERFORM pg_temp.check('orders: only real orders of customer shops', jsonb_array_length(_orders->'orders') = 6);
    PERFORM pg_temp.check('orders: newest first', _orders->'orders'->0->>'code' = 'A3');
    PERFORM pg_temp.check('orders: second number flagged',
        (pg_temp.pick(_orders->'orders', 'code', 'A1')->>'second_phone')::boolean);
    PERFORM pg_temp.check('orders: shop on the card', pg_temp.pick(_orders->'orders', 'code', 'B1')->'shop'->>'code' = '100095');
    PERFORM pg_temp.check('orders: person key for the window', (pg_temp.pick(_orders->'orders', 'code', 'B1')->>'person')::uuid = _t_ahmed);
    PERFORM pg_temp.check('orders: no full number', position('7701112222' IN _orders::text) = 0);
    PERFORM pg_temp.check('orders: return order flagged', (pg_temp.pick(_orders->'orders', 'code', 'B2')->>'is_return')::boolean);

    PERFORM pg_temp.check('strip: one order today', (_strip#>>'{today,orders}')::int = 1);
    PERFORM pg_temp.check('strip: today value', (_strip#>>'{today,value}')::int = 45000);
    PERFORM pg_temp.check('strip: all range counts 5 orders + 1 return', (_strip#>>'{range,groups,all}')::int = 6
                          AND (_strip#>>'{range,orders}')::int = 5);
    PERFORM pg_temp.check('strip: delivered share of 30 days', (_strip#>>'{delivered_30d,delivered}')::int = 2
                          AND (_strip#>>'{delivered_30d,ended}')::int = 3);
    PERFORM pg_temp.check('strip: two customer shops', (_strip->>'shops_total')::int = 2);
    PERFORM pg_temp.check('strip: 24 hour bars', jsonb_array_length(_strip#>'{today,hours}') = 24);

    -- Filters
    SET LOCAL ROLE service_role;
    _n := jsonb_array_length(public.admin_all_orders('b0000000-0000-0000-0000-00000000000b', NULL, NULL, NULL, 'all', NULL, NULL, 40, now())->'orders');
    PERFORM pg_temp.check('orders: shop filter', _n = 3);
    _n := jsonb_array_length(public.admin_all_orders(NULL, NULL, 'refused', NULL, 'all', NULL, NULL, 40, now())->'orders');
    PERFORM pg_temp.check('orders: status group filter', _n = 1);
    _n := jsonb_array_length(public.admin_all_orders(NULL, NULL, NULL, '9998888', 'all', NULL, NULL, 40, now())->'orders');
    PERFORM pg_temp.check('orders: search by second number', _n = 3);
    _n := jsonb_array_length(public.admin_all_orders(NULL, NULL, NULL, NULL, 'today', NULL, NULL, 40, now())->'orders');
    PERFORM pg_temp.check('orders: today', _n = 1);
    _orders := public.admin_all_orders(NULL, NULL, NULL, NULL, 'all', NULL, NULL, 2, now());
    PERFORM pg_temp.check('orders: page has more', (_orders->>'has_more')::boolean AND jsonb_array_length(_orders->'orders') = 2);
    _orders := public.admin_all_orders(NULL, NULL, NULL, NULL, 'all',
        (_orders->'orders'->1->>'at')::timestamptz, (_orders->'orders'->1->>'id')::uuid, 40, now());
    PERFORM pg_temp.check('orders: next page', jsonb_array_length(_orders->'orders') = 4);
    _n := (public.admin_customers_list('زينب', NULL, NULL, NULL, 'spent', true, 40, 0)->>'total')::int;
    PERFORM pg_temp.check('customers: search by name', _n = 1);
    _n := (public.admin_customers_list(NULL, NULL, NULL, 'many_shops', 'spent', true, 40, 0)->>'total')::int;
    PERFORM pg_temp.check('customers: many shops', _n = 1);
    _n := (public.admin_customers_list(NULL, 'ERB', NULL, NULL, 'spent', true, 40, 0)->>'total')::int;
    PERFORM pg_temp.check('customers: governorate', _n = 1);
    RESET ROLE;

    -- Access as a shop's login
    SET LOCAL ROLE authenticated;
    BEGIN
        PERFORM public.admin_customers_list(NULL, NULL, NULL, NULL, 'spent', true, 40, 0);
        _blocked := false;
    EXCEPTION WHEN insufficient_privilege THEN
        _blocked := true;
    END;
    RESET ROLE;
    PERFORM pg_temp.check('access: a shop login cannot list customers', _blocked);
END $$;

-- Incremental: a new order carries Zainab's and Hassan's numbers ---------------
INSERT INTO public.orders (tenant_id, order_id, customer_name, phone, secondary_phone, city, governorate_code, price, status)
VALUES ('b0000000-0000-0000-0000-00000000000b', 'B4', 'حسن', '07505556666', '07801234567', 'Erbil', 'ERB', 15000, 'confirmed');
SELECT public.admin_all_stores_refresh(false);

DO $$
DECLARE
    _detail jsonb;
    _t uuid := pg_temp.tok('07801234567');
BEGIN
    SET LOCAL ROLE service_role;
    _detail := public.admin_customer_detail(_t);
    RESET ROLE;
    PERFORM pg_temp.check('incremental: second number joins two people', (_detail->>'key')::uuid = pg_temp.tok('07505556666'));
    PERFORM pg_temp.check('incremental: two people left',
        (SELECT count(*) FROM public.admin_customer_people) = 2);
    PERFORM pg_temp.check('incremental: joined person spans both shops', (_detail->>'shops')::int = 2);
END $$;

UPDATE public.orders SET secondary_phone = NULL WHERE order_id = 'B4';
SELECT public.admin_all_stores_refresh(false);

DO $$
BEGIN
    PERFORM pg_temp.check('incremental: removed second number splits them again',
        (SELECT count(*) FROM public.admin_customer_people) = 3
        AND (SELECT person_key FROM public.admin_customer_phones WHERE phone = '07801234567') = '07801234567');
    PERFORM pg_temp.check('incremental: day row follows a status change',
        (SELECT sum(g_confirmed) FROM public.admin_shop_day_stats) = 1);
END $$;

-- Same person, reveal, undo ------------------------------------------------------
DO $$
DECLARE
    _res jsonb;
    _blocked boolean;
    _link uuid;
    _zainab uuid := pg_temp.tok('07801234567');
    _hassan uuid := pg_temp.tok('07505556666');
    _second uuid := pg_temp.tok('07709998888');
BEGIN
    SET LOCAL ROLE service_role;

    BEGIN
        PERFORM public.admin_customer_same_person('22222222-2222-2222-2222-222222222222', 'noor@example.test', _zainab, _hassan);
        _blocked := false;
    EXCEPTION WHEN insufficient_privilege THEN
        _blocked := true;
    END;
    PERFORM pg_temp.check('same person: a support login is refused', _blocked);

    _res := public.admin_customer_same_person('11111111-1111-1111-1111-111111111111', 'ali@example.test', _zainab, _hassan);
    _link := (_res->>'link')::uuid;
    PERFORM pg_temp.check('same person: one person now', (_res->>'key')::uuid = _hassan
        AND (SELECT count(*) FROM public.admin_customer_people) = 2);
    PERFORM pg_temp.check('same person: detail says joined by hand',
        pg_temp.pick(public.admin_customer_detail(_hassan)->'phones', 'masked', '0780 ••• 4567')->>'how' = 'link');
    PERFORM pg_temp.check('same person: logged',
        EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'customer_same_person'));

    -- A nightly full rebuild keeps the join.
    PERFORM public.admin_all_stores_refresh(true);
    PERFORM pg_temp.check('same person: kept by the nightly rebuild',
        (SELECT count(*) FROM public.admin_customer_people) = 2);

    BEGIN
        PERFORM public.admin_customer_reveal('22222222-2222-2222-2222-222222222222', 'noor@example.test', _second, NULL);
        _blocked := false;
    EXCEPTION WHEN insufficient_privilege THEN
        _blocked := true;
    END;
    PERFORM pg_temp.check('reveal: a support login is refused', _blocked);

    _res := public.admin_customer_reveal('11111111-1111-1111-1111-111111111111', 'ali@example.test', _second, NULL);
    PERFORM pg_temp.check('reveal: both numbers of the person', _res->'phones' = '["07701112222", "07709998888"]'::jsonb);
    _res := public.admin_customer_reveal('11111111-1111-1111-1111-111111111111', 'ali@example.test', NULL,
        (SELECT id FROM public.orders WHERE order_id = 'A1'));
    PERFORM pg_temp.check('reveal: an order shows its own numbers', _res->'phones' = '["07701112222", "07709998888"]'::jsonb);
    PERFORM pg_temp.check('reveal: each one logged with who',
        (SELECT count(*) FROM public.admin_activity_logs
          WHERE action = 'reveal_customer_phone' AND admin_user_id = '11111111-1111-1111-1111-111111111111') = 2);
    PERFORM pg_temp.check('reveal: the log keeps no full number',
        NOT EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE details::text LIKE '%1112222%'));
    BEGIN
        PERFORM public.admin_customer_reveal('11111111-1111-1111-1111-111111111111', 'ali@example.test', NULL,
            (SELECT id FROM public.orders WHERE order_id = 'D1'));
        _blocked := false;
    EXCEPTION WHEN no_data_found THEN
        _blocked := true;
    END;
    PERFORM pg_temp.check('reveal: a demo store order is not found', _blocked);

    _res := public.admin_customer_same_person_undo('11111111-1111-1111-1111-111111111111', 'ali@example.test', _link);
    PERFORM pg_temp.check('undo: two people again', (SELECT count(*) FROM public.admin_customer_people) = 3);
    PERFORM pg_temp.check('undo: logged',
        EXISTS (SELECT 1 FROM public.admin_activity_logs WHERE action = 'customer_same_person_undone'));
    PERFORM pg_temp.check('undo: the join row is kept, marked undone',
        (SELECT undone_by FROM public.admin_customer_links WHERE id = _link) = '11111111-1111-1111-1111-111111111111');
    RESET ROLE;
END $$;

-- Every helper, called as the service role (the admin app's rights) ----------
DO $$
DECLARE
    _tok uuid := pg_temp.tok('07801234567');
BEGIN
    SET LOCAL ROLE service_role;
    PERFORM pg_temp.check('helper: delivered and completed are one group',
        public.admin_order_group('completed') = 'delivered' AND public.admin_order_group('in_transit') = 'courier');
    PERFORM pg_temp.check('helper: a phone is half hidden', public.admin_mask_phone('07701112222') = '0770 ••• 2222');
    PERFORM pg_temp.check('helper: a selling shop counts, the demo store does not',
        public.admin_is_customer_shop('a0000000-0000-0000-0000-00000000000a')
        AND NOT public.admin_is_customer_shop('d0000000-0000-0000-0000-00000000000d'));
    PERFORM pg_temp.check('helper: a number from its id', public.admin_customer_phone_of(_tok) = '07801234567');
    PERFORM pg_temp.check('helper: 7 days starts six days back',
        public.admin_range_start('7d', DATE '2026-12-16') = DATE '2026-12-10' AND public.admin_range_start('all', DATE '2026-12-16') IS NULL);
    PERFORM pg_temp.check('helper: the shops a filter picks leave the demo store out',
        jsonb_array_length(public.admin_all_stores_shops()) = 2);
    PERFORM pg_temp.check('helper: only an active super admin',
        public.admin_is_super_admin('11111111-1111-1111-1111-111111111111')
        AND NOT public.admin_is_super_admin('22222222-2222-2222-2222-222222222222'));
    PERFORM pg_temp.check('helper: rebuilding everyone gives the same three people',
        public.admin_customers_rebuild(NULL) = 3);
    PERFORM public.admin_shop_days_rebuild(ARRAY['a0000000-0000-0000-0000-00000000000a'::uuid],
                                           ARRAY[(now() AT TIME ZONE 'Asia/Baghdad')::date]);
    PERFORM pg_temp.check('helper: a day rebuilt holds the shop''s orders of that day',
        EXISTS (SELECT 1 FROM public.admin_shop_day_stats
                 WHERE tenant_id = 'a0000000-0000-0000-0000-00000000000a'
                   AND day = (now() AT TIME ZONE 'Asia/Baghdad')::date));
    RESET ROLE;
END $$;

-- The day table against a plain count of the same orders (24 Dec 2026): every
-- status, returns, tests, two provinces and the hour the Baghdad day turns.
INSERT INTO public.orders (tenant_id, order_id, customer_name, phone, governorate_code, price, status, is_return, is_test, take_kind, created_at)
SELECT t.id::uuid, 'DAY' || t.n || '-' || g, 'x', '0770' || (1000000 + g), (ARRAY['BGD', 'BAS', NULL])[1 + g % 4 % 3], 1000 * g,
       (ARRAY['new', 'contacted', 'confirmed', 'in_transit', 'return_pending', 'delivered', 'completed', 'rejected',
              'cancelled', 'no_response', 'suspended', 'refund_delivered', 'pending_checkout'])[1 + g % 13],
       CASE g % 7 WHEN 0 THEN true WHEN 1 THEN NULL ELSE false END, g % 11 = 0, NULL,
       timestamptz '2026-11-01 20:58:00+00' + (g % 5) * interval '1 minute' + (g % 3) * interval '1 day'
  FROM (VALUES (1, 'a0000000-0000-0000-0000-00000000000a'), (2, 'd0000000-0000-0000-0000-00000000000d')) t(n, id),
       generate_series(1, 260) g;
DO $$
BEGIN
    SET LOCAL ROLE service_role;
    -- A pair given twice counts once; the demo store's days stay empty.
    PERFORM public.admin_shop_days_rebuild(array_agg(x.t), array_agg(x.d))
       FROM (SELECT t.id AS t, d::date AS d
               FROM (VALUES ('a0000000-0000-0000-0000-00000000000a'::uuid), ('d0000000-0000-0000-0000-00000000000d'::uuid),
                            ('a0000000-0000-0000-0000-00000000000a'::uuid)) t(id),
                    generate_series(timestamp '2026-11-01', timestamp '2026-11-05', interval '1 day') d) x;
    PERFORM pg_temp.check('helper: an order counts, a checkout in progress does not',
        public.admin_order_counts(NULL, 'new', false, false, NULL)
        AND NOT public.admin_order_counts(NULL, 'pending_checkout', false, false, NULL)
        AND NOT public.admin_order_counts(NULL, NULL, NULL, NULL, NULL)
        AND NOT public.admin_order_counts(now(), 'new', false, false, NULL));
    RESET ROLE;
END $$;
CREATE TEMP VIEW plain_days AS
SELECT o.tenant_id, (o.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, coalesce(o.governorate_code, '') AS governorate_code,
       count(*) FILTER (WHERE o.is_return IS NOT TRUE) AS orders,
       coalesce(sum(o.price) FILTER (WHERE o.is_return IS NOT TRUE), 0)::bigint AS value,
       count(*) FILTER (WHERE o.is_return) AS returns,
       count(*) FILTER (WHERE o.status IN ('new', 'contacted')) AS g_new,
       count(*) FILTER (WHERE o.status = 'confirmed') AS g_confirmed,
       count(*) FILTER (WHERE o.status IN ('in_transit', 'return_pending')) AS g_courier,
       count(*) FILTER (WHERE o.status IN ('delivered', 'completed')) AS g_delivered,
       count(*) FILTER (WHERE o.status = 'rejected') AS g_refused,
       count(*) FILTER (WHERE o.status = 'cancelled') AS g_cancelled,
       count(*) FILTER (WHERE o.status = 'no_response') AS g_no_answer,
       count(*) FILTER (WHERE o.status = 'suspended') AS g_on_hold,
       count(*) FILTER (WHERE o.status = 'refund_delivered') AS g_refunded
  FROM public.orders o
 WHERE o.order_id LIKE 'DAY1-%' AND NOT o.is_test AND o.status <> 'pending_checkout'
 GROUP BY 1, 2, 3;
CREATE TEMP VIEW kept_days AS
SELECT s.tenant_id, s.day, s.governorate_code, s.orders::bigint AS orders, s.value::bigint AS value, s.returns::bigint AS returns,
       s.g_new::bigint AS g_new, s.g_confirmed::bigint AS g_confirmed, s.g_courier::bigint AS g_courier,
       s.g_delivered::bigint AS g_delivered, s.g_refused::bigint AS g_refused, s.g_cancelled::bigint AS g_cancelled,
       s.g_no_answer::bigint AS g_no_answer, s.g_on_hold::bigint AS g_on_hold, s.g_refunded::bigint AS g_refunded
  FROM public.admin_shop_day_stats s WHERE s.day BETWEEN '2026-11-01' AND '2026-11-05';
SELECT pg_temp.check('days: the table equals a plain count, day by day',
    (SELECT count(*) FROM kept_days) >= 12
    AND NOT EXISTS (SELECT * FROM plain_days EXCEPT SELECT * FROM kept_days)
    AND NOT EXISTS (SELECT * FROM kept_days EXCEPT SELECT * FROM plain_days));

-- The nightly recount writes only what differs (24 Dec 2026).
CREATE TEMP VIEW all_kept AS
SELECT 'person' AS kind, p.person_key AS k, p.ctid::text AS place, (to_jsonb(p) - 'refreshed_at')::text AS v FROM public.admin_customer_people p
UNION ALL SELECT 'shop', s.person_key || s.tenant_id, s.ctid::text, to_jsonb(s)::text FROM public.admin_customer_person_shops s
UNION ALL SELECT 'phone', n.phone, n.ctid::text, to_jsonb(n)::text FROM public.admin_customer_phones n
UNION ALL SELECT 'order', o.order_id::text, o.ctid::text, to_jsonb(o)::text FROM public.admin_customer_order_keys o
UNION ALL SELECT 'day', d.tenant_id::text || d.day || d.governorate_code, d.ctid::text, to_jsonb(d)::text FROM public.admin_shop_day_stats d;
SELECT public.admin_all_stores_refresh(true);
CREATE TEMP TABLE before_rows AS SELECT * FROM all_kept;
SELECT public.admin_all_stores_refresh(true);
SELECT pg_temp.check('nightly: nothing changed, so no row is written',
    (SELECT count(DISTINCT kind) FROM before_rows) = 5
    AND NOT EXISTS (SELECT * FROM all_kept EXCEPT SELECT * FROM before_rows)
    AND NOT EXISTS (SELECT * FROM before_rows EXCEPT SELECT * FROM all_kept));
-- Break every table three ways: a wrong value, a missing row, a row too many.
UPDATE public.admin_customer_people SET spent = spent + 1, name = NULL WHERE person_key = (SELECT min(person_key) FROM public.admin_customer_people);
DELETE FROM public.admin_customer_people WHERE person_key = (SELECT max(person_key) FROM public.admin_customer_people);
INSERT INTO public.admin_customer_people (person_key, phones, first_order_at, last_order_at, orders, delivered, refused, open, spent, shops, tenant_ids)
VALUES ('07000000000', '{07000000000}', now(), now(), 1, 0, 0, 1, 0, 1, '{}');
UPDATE public.admin_customer_person_shops SET orders = orders + 1 WHERE person_key = (SELECT min(person_key) FROM public.admin_customer_people);
DELETE FROM public.admin_customer_person_shops WHERE person_key = (SELECT max(person_key) FROM public.admin_customer_person_shops);
INSERT INTO public.admin_customer_person_shops (person_key, tenant_id, orders, delivered, refused, spent, first_order_at, last_order_at)
VALUES ('07000000000', 'a0000000-0000-0000-0000-00000000000a', 1, 0, 0, 0, now(), now());
UPDATE public.admin_customer_phones SET person_key = '07000000000' WHERE phone = (SELECT min(phone) FROM public.admin_customer_phones);
DELETE FROM public.admin_customer_phones WHERE phone = (SELECT max(phone) FROM public.admin_customer_phones);
INSERT INTO public.admin_customer_phones (phone, person_key) VALUES ('07000000000', '07000000000');
UPDATE public.admin_customer_order_keys SET k1 = '07000000001' WHERE order_id = (SELECT order_id FROM public.admin_customer_order_keys ORDER BY order_id LIMIT 1);
DELETE FROM public.admin_customer_order_keys WHERE order_id = (SELECT order_id FROM public.admin_customer_order_keys ORDER BY order_id DESC LIMIT 1);
UPDATE public.admin_shop_day_stats SET g_new = g_new + 5 WHERE ctid = (SELECT min(ctid) FROM public.admin_shop_day_stats);
DELETE FROM public.admin_shop_day_stats WHERE ctid = (SELECT max(ctid) FROM public.admin_shop_day_stats);
INSERT INTO public.admin_shop_day_stats
SELECT 'd0000000-0000-0000-0000-00000000000d', DATE '2026-11-02', 'ZZZ', orders, value, returns, g_new, g_confirmed, g_courier,
       g_delivered, g_refused, g_cancelled, g_no_answer, g_on_hold, g_refunded
  FROM public.admin_shop_day_stats LIMIT 1;
SELECT public.admin_all_stores_refresh(true);
SELECT pg_temp.check('nightly: every broken, missing or extra row is put right',
    NOT EXISTS (SELECT kind, k, v FROM all_kept EXCEPT SELECT kind, k, v FROM before_rows)
    AND NOT EXISTS (SELECT kind, k, v FROM before_rows EXCEPT SELECT kind, k, v FROM all_kept));

-- The 10-minute run, after orders move, equals a full recount: numbers that
-- change hands, two people joined by a second number, an order that stops counting.
UPDATE public.orders SET phone = '07701000009', updated_at = now() + interval '1 hour' WHERE order_id = 'DAY1-5';
UPDATE public.orders SET secondary_phone = '07701000012', updated_at = now() + interval '1 hour' WHERE order_id = 'DAY1-16';
UPDATE public.orders SET deleted_at = now(), updated_at = now() + interval '1 hour' WHERE order_id = 'DAY1-18';
UPDATE public.orders SET status = 'delivered', updated_at = now() + interval '1 hour' WHERE order_id = 'DAY1-19';
SELECT public.admin_all_stores_refresh(false);
CREATE TEMP TABLE after_ten AS SELECT * FROM all_kept;
SELECT public.admin_all_stores_refresh(true);
SELECT pg_temp.check('ten minutes: same as a full recount, which then writes nothing',
    EXISTS (SELECT kind, k, v FROM after_ten EXCEPT SELECT kind, k, v FROM before_rows)
    AND NOT EXISTS (SELECT * FROM all_kept EXCEPT SELECT * FROM after_ten)
    AND NOT EXISTS (SELECT * FROM after_ten EXCEPT SELECT * FROM all_kept));

DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS status;

ROLLBACK;
