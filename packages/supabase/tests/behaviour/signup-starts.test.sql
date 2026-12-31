-- Behaviour test for 20261231013000_signup_starts.sql: people who gave their
-- number on Fermi's sign-up page and left (see run.sh).
--
-- Rules under test: a visit is one row, the newest answers win, and a finished
-- one is never written over; the list has one line per number, leaves out who
-- is still typing, who has a shop, who was taken off and who is older than 30
-- days, and shows who came back after a message; a mark covers every visit of
-- the number and is logged without it; only staff who do support mark; only
-- the server reaches the table and the functions.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
-- Visit n, as an id.
CREATE FUNCTION pg_temp.v(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.save(n int, p_phone text, p_name text) RETURNS void LANGUAGE sql AS $$
    SELECT public.signup_start_save(pg_temp.v(n), p_phone, p_name, 'shop', ARRAY['perfume'], NULL)
$$;
CREATE FUNCTION pg_temp.ago(n int, p interval) RETURNS void LANGUAGE sql AS $$
    UPDATE public.signup_starts SET last_seen_at = now() - p WHERE id = pg_temp.v(n)
$$;
-- The list's line for one visit, or null.
CREATE FUNCTION pg_temp.line(n int) RETURNS jsonb LANGUAGE sql AS $$
    SELECT l FROM jsonb_array_elements(public.admin_signup_starts()) l WHERE l->>'id' = pg_temp.v(n)::text
$$;
CREATE FUNCTION pg_temp.refused(p_role text, p_jwt text, p_sql text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('test.role', p_jwt, true);
    EXECUTE format('SET LOCAL ROLE %I', p_role);
    EXECUTE p_sql;
    RESET ROLE;
    PERFORM set_config('test.role', '', true);
    RETURN false;
EXCEPTION WHEN insufficient_privilege THEN
    RETURN true;
END $$;

INSERT INTO public.admin_users VALUES
    ('b0000000-0000-4000-8000-000000000001', 'support_staff', true, 'noor@fermi.test'),
    ('b0000000-0000-4000-8000-000000000002', 'support_staff', false, 'gone@fermi.test');

-- Saving: one row a visit, the newest answers.
SELECT pg_temp.save(1, '07700000001', 'Lay');
SELECT pg_temp.save(1, '07700000001', 'Layali');
SELECT pg_temp.check((SELECT count(*) = 1 AND min(shop_name) = 'Layali' FROM public.signup_starts), 'a second save updates the visit');
SELECT pg_temp.check(pg_temp.line(1) IS NULL, 'someone still typing is not listed');
SELECT pg_temp.ago(1, '11 minutes');
SELECT pg_temp.check(pg_temp.line(1)->>'shop_name' = 'Layali' AND pg_temp.line(1)->'sells' = '["perfume"]' AND NOT (pg_temp.line(1)->>'came_back')::boolean, 'someone who left is listed');

-- One line a number: its newest visit.
SELECT pg_temp.save(2, '07700000001', 'Layali 2');
SELECT pg_temp.ago(1, '3 hours');
SELECT pg_temp.ago(2, '1 hour');
SELECT pg_temp.check(pg_temp.line(1) IS NULL AND pg_temp.line(2) IS NOT NULL, 'one line a number, the newest visit');

-- Taken off, and put back; the mark covers both visits and is logged without the number.
SELECT public.admin_signup_start_mark(pg_temp.v(2), 'dismissed', 'b0000000-0000-4000-8000-000000000001');
SELECT pg_temp.check(public.admin_signup_starts() = '[]'::jsonb, 'someone taken off is gone, the older visit too');
SELECT public.admin_signup_start_mark(pg_temp.v(2), 'restored', 'b0000000-0000-4000-8000-000000000001');
SELECT pg_temp.check(pg_temp.line(2) IS NOT NULL, 'put back');
SELECT public.admin_signup_start_mark(pg_temp.v(1), 'messaged', 'b0000000-0000-4000-8000-000000000001');
SELECT pg_temp.check(pg_temp.line(2)->>'messaged_by_email' = 'noor@fermi.test', 'a message to an older visit shows on the line');
SELECT pg_temp.check((SELECT array_agg(action ORDER BY action) = ARRAY['signup_start_dismissed', 'signup_start_messaged', 'signup_start_restored']
                         AND NOT bool_or(details::text LIKE '%0770%') AND bool_and(actor_email = 'noor@fermi.test')
                        FROM public.admin_activity_logs), 'every mark is logged, never with the number');
SELECT pg_temp.check((public.admin_signup_start_mark(pg_temp.v(99), 'messaged', 'b0000000-0000-4000-8000-000000000001'))->>'error' = 'not_found', 'an unknown visit');

-- They finish after the message: come back. A finished visit is never written over.
INSERT INTO public.tenants (id, created_at) VALUES ('c0000000-0000-4000-8000-000000000001', now() + interval '1 minute');
UPDATE public.signup_starts SET finished_at = now(), tenant_id = 'c0000000-0000-4000-8000-000000000001' WHERE id = pg_temp.v(2);
SELECT pg_temp.check((pg_temp.line(2)->>'came_back')::boolean AND pg_temp.line(2)->>'tenant_id' = 'c0000000-0000-4000-8000-000000000001', 'came back after the message');
SELECT pg_temp.save(2, '07700000009', 'Other');
SELECT pg_temp.check((SELECT phone = '07700000001' AND shop_name = 'Layali 2' FROM public.signup_starts WHERE id = pg_temp.v(2)), 'a finished visit stays as it was');
DELETE FROM public.tenants WHERE id = 'c0000000-0000-4000-8000-000000000001';
SELECT pg_temp.check(pg_temp.line(2) IS NULL, 'a finished visit whose shop was deleted is not someone who left');

-- A number that has a shop is not listed, however it was written; a demo or prospect shop does not count.
SELECT pg_temp.save(3, '07700000003', 'Owner');
SELECT pg_temp.save(4, '07700000004', 'Prospect');
SELECT pg_temp.ago(3, '1 hour');
SELECT pg_temp.ago(4, '1 hour');
INSERT INTO public.tenants (contact_phone, is_prospect) VALUES ('+964 770 000 0003', false), ('07700000004', true);
SELECT pg_temp.check(pg_temp.line(3) IS NULL, 'a number with a shop is not listed');
SELECT pg_temp.check(pg_temp.line(4) IS NOT NULL, 'a prospect store is not their shop');

-- 30 days on the list, 90 in the table.
SELECT pg_temp.ago(4, '31 days');
SELECT pg_temp.check(pg_temp.line(4) IS NULL, 'older than 30 days is not listed');
SELECT pg_temp.ago(4, '91 days');
SELECT pg_temp.save(5, '07700000005', 'New');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.signup_starts WHERE id = pg_temp.v(4)), 'older than 90 days is deleted');

-- Who may mark.
SELECT pg_temp.check(pg_temp.refused('service_role', 'service_role', $$SELECT public.admin_signup_start_mark('a0000000-0000-4000-8000-000000000005', 'messaged', 'b0000000-0000-4000-8000-000000000002')$$), 'a switched-off staff member cannot mark');

-- Only the server.
SELECT pg_temp.check(bool_and(pg_temp.refused(r, r, q)), 'refused for ' || r)
  FROM unnest(ARRAY['anon', 'authenticated']) r,
       unnest(ARRAY['SELECT * FROM public.signup_starts',
                    'SELECT public.admin_signup_starts()',
                    $$SELECT public.signup_start_save('a0000000-0000-4000-8000-000000000006', '07700000006', '', '', '{}', '')$$,
                    $$SELECT public.admin_signup_start_mark('a0000000-0000-4000-8000-000000000005', 'dismissed', 'b0000000-0000-4000-8000-000000000001')$$]) q
 GROUP BY r;
SELECT pg_temp.check(pg_temp.refused('service_role', 'authenticated', 'SELECT public.admin_signup_starts()'), 'refused for another JWT role');
SELECT pg_temp.check((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.signup_starts'::regclass), 'row level security is on');
SELECT pg_temp.check(NOT pg_temp.refused('service_role', 'service_role', 'SELECT public.admin_signup_starts()'), 'the server can');

-- All three as the apps call them, with the service role's own rights.
BEGIN;
SELECT set_config('test.role', 'service_role', true);
SET LOCAL ROLE service_role;
SELECT public.signup_start_save('a0000000-0000-4000-8000-000000000007', '07700000007', 'Seventh', 'seventh', ARRAY['gifts'], NULL);
SELECT public.admin_signup_start_mark('a0000000-0000-4000-8000-000000000007', 'messaged', 'b0000000-0000-4000-8000-000000000001');
SELECT public.admin_signup_starts();
COMMIT;
SELECT pg_temp.check((SELECT messaged_at IS NOT NULL FROM public.signup_starts WHERE id = pg_temp.v(7)), 'saved and marked by the server itself');
