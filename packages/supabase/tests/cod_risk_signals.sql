-- =============================================================================
-- cod_risk_signals: regression check
-- =============================================================================
--
-- WHAT THIS PROVES (after 20261206222150_cod_risk_ignore_own_checkout.sql)
--   Catalog:
--     * cod_risk_signals is executable by service_role, not by anon or
--       authenticated.
--   Behaviour, on synthetic orders created inside this transaction:
--     1. the customer's own unfinished checkout (pending_checkout, typed
--        `+964…`) does not make the order being placed (`07…`) a duplicate:
--        no 'duplicate_order', open_orders_24h 0, no duplicate_of_order_id;
--     2. a real open order from the same phone still does, and
--        duplicate_of_order_id names that order;
--     3. two unfinished checkouts in the last hour are not 'order_velocity';
--     4. two real orders in the last hour still are;
--     5. the same phone in another tenant never counts.
--
-- SAFE TO RUN AGAINST PRODUCTION
--   Everything runs inside BEGIN ... ROLLBACK; nothing persists. The demo
--   store (tenants.is_demo) is borrowed, else the oldest tenant; a second
--   tenant for the isolation check. Phones are random 0799… numbers.
--
-- HOW TO RUN
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/supabase/tests/cod_risk_signals.sql
--   or paste into the Supabase MCP execute_sql tool, as postgres.
--
-- RESULT
--   One row: status 'ALL ASSERTIONS PASSED', or 'FAILED' plus the failing
--   checks. Every check runs even when an earlier one fails.
-- =============================================================================

BEGIN;

SELECT set_config('tt.tenant', coalesce(
    (SELECT id::text FROM public.tenants WHERE is_demo ORDER BY created_at, id LIMIT 1),
    (SELECT id::text FROM public.tenants ORDER BY created_at, id LIMIT 1)), true);
SELECT set_config('tt.other', coalesce(
    (SELECT id::text FROM public.tenants WHERE id::text <> current_setting('tt.tenant')
     ORDER BY created_at, id LIMIT 1), ''), true);

-- Random 0799 numbers, one per scenario.
SELECT set_config('tt.p' || g, '799' || lpad((floor(random() * 10000000))::int::text, 7, '0'), true)
FROM generate_series(1, 4) g;

CREATE TEMP TABLE tt_check (name text, ok boolean) ON COMMIT DROP;

CREATE FUNCTION pg_temp.ins(_tag text, _status text, _phone text, _tenant text DEFAULT NULL)
RETURNS uuid LANGUAGE sql AS $$
    INSERT INTO public.orders (order_id, customer_name, phone, price, status, tenant_id,
                               governorate_code, city, address_details)
    VALUES ('tt-risk-' || _tag || '-' || substr(md5(random()::text), 1, 8), 'tt', _phone, 1000, _status,
            coalesce(_tenant, current_setting('tt.tenant'))::uuid, 'BGD', 'x', 'tt street, near tt')
    RETURNING id;
$$;

CREATE FUNCTION pg_temp.risk(_phone text, _tenant text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.cod_risk_signals(coalesce(_tenant, current_setting('tt.tenant'))::uuid,
                                   _phone, 'tt street, near tt');
$$;

-- Catalog
INSERT INTO tt_check VALUES
 ('catalog: service_role may execute', has_function_privilege('service_role', 'public.cod_risk_signals(uuid,text,text)', 'EXECUTE')),
 ('catalog: authenticated may not', NOT has_function_privilege('authenticated', 'public.cod_risk_signals(uuid,text,text)', 'EXECUTE')),
 ('catalog: anon may not', NOT has_function_privilege('anon', 'public.cod_risk_signals(uuid,text,text)', 'EXECUTE'));

-- 1. own unfinished checkout
SELECT pg_temp.ins('1c', 'pending_checkout', '+964' || current_setting('tt.p1'));
INSERT INTO tt_check SELECT '1 own checkout is not a duplicate',
    NOT (r -> 'reasons') ? 'duplicate_order'
    AND (r ->> 'open_orders_24h')::int = 0
    AND (r ->> 'duplicate_of_order_id') IS NULL
FROM pg_temp.risk('0' || current_setting('tt.p1')) r;

-- 2. a real open order from the same phone
SELECT set_config('tt.real2', pg_temp.ins('2r', 'new', '0' || current_setting('tt.p1'))::text, true);
INSERT INTO tt_check SELECT '2 real open order is a duplicate and is named',
    (r -> 'reasons') ? 'duplicate_order'
    AND (r ->> 'open_orders_24h')::int = 1
    AND r ->> 'duplicate_of_order_id' = current_setting('tt.real2')
FROM pg_temp.risk('+964' || current_setting('tt.p1')) r;

-- 3. two unfinished checkouts in the hour
SELECT pg_temp.ins('3a', 'pending_checkout', '0' || current_setting('tt.p2'));
SELECT pg_temp.ins('3b', 'pending_checkout', '+964' || current_setting('tt.p2'));
INSERT INTO tt_check SELECT '3 checkouts are not order velocity',
    NOT (r -> 'reasons') ? 'order_velocity'
    AND (r ->> 'orders_last_hour')::int = 0
FROM pg_temp.risk('0' || current_setting('tt.p2')) r;

-- 4. two real orders in the hour
SELECT pg_temp.ins('4a', 'new', '0' || current_setting('tt.p3'));
SELECT pg_temp.ins('4b', 'confirmed', '0' || current_setting('tt.p3'));
INSERT INTO tt_check SELECT '4 two real orders are order velocity',
    (r -> 'reasons') ? 'order_velocity'
    AND (r ->> 'orders_last_hour')::int = 2
FROM pg_temp.risk('0' || current_setting('tt.p3')) r;

-- 5. tenant isolation
SELECT pg_temp.ins('5b', 'new', '0' || current_setting('tt.p4'), current_setting('tt.other'));
INSERT INTO tt_check SELECT '5 other tenant order never counts',
    NOT (r -> 'reasons') ? 'duplicate_order'
    AND (r ->> 'open_orders_24h')::int = 0
FROM pg_temp.risk('0' || current_setting('tt.p4')) r;

SELECT CASE WHEN bool_and(ok) AND count(*) = 8 THEN 'ALL ASSERTIONS PASSED'
            ELSE 'FAILED: ' || coalesce(string_agg(name, '; ') FILTER (WHERE NOT ok OR ok IS NULL), '')
                 || ' (checks run: ' || count(*) || ')' END AS status
FROM tt_check;

ROLLBACK;
