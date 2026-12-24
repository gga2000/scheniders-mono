-- Behaviour test for the rows pay is counted from (merchant app audit round
-- 2, 24 Dec 2026): only the person who changed an order's status may log that
-- change, at the time it really happened; and nobody takes a teammate's name.
\set ON_ERROR_STOP 1
CREATE TRIGGER trg_log AFTER UPDATE OF status ON public.orders FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.log_order_status_change();
CREATE TRIGGER trg_stamp BEFORE INSERT ON public.activity_logs FOR EACH ROW EXECUTE FUNCTION public.activity_logs_stamp_time();
CREATE TRIGGER trg_name BEFORE UPDATE OF display_name ON public.user_profiles FOR EACH ROW
    WHEN (NEW.display_name IS DISTINCT FROM OLD.display_name) EXECUTE FUNCTION public.user_profiles_name_is_own();

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF; END $$;
CREATE FUNCTION pg_temp.refused(p_sql text, p_reason text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE p_reason THEN RAISE; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL went through: %', p_sql;
END $$;

INSERT INTO public.user_profiles VALUES
  ('a0000000-0000-4000-8000-000000000001', 'Sara'), ('a0000000-0000-4000-8000-000000000002', 'Omar'),
  ('a0000000-0000-4000-8000-000000000003', 'Zaid');
INSERT INTO public.tenant_members (tenant_id, user_id) VALUES
  ('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002'),
  ('20000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003');
INSERT INTO public.orders (id, tenant_id, status) VALUES
  ('0d000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'new'),
  ('0d000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'new');

-- Sara completes order 1; the server completes order 2.
SET test.role = 'authenticated';
SET test.uid = 'a0000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
UPDATE public.orders SET status = 'completed' WHERE id = '0d000000-0000-4000-8000-000000000001';
RESET ROLE;
SET test.role = 'service_role';
SET test.uid = '';
UPDATE public.orders SET status = 'completed' WHERE id = '0d000000-0000-4000-8000-000000000002';
SELECT pg_temp.check((SELECT changed_by_id = 'a0000000-0000-4000-8000-000000000001' AND changed_by = 'Sara'
  FROM public.order_status_history WHERE order_id::text LIKE '%1'), 'the history knows Sara changed order 1');
SELECT pg_temp.check((SELECT changed_by_id IS NULL FROM public.order_status_history WHERE order_id::text LIKE '%2'), 'and nobody signed in changed order 2');
UPDATE public.order_status_history SET changed_at = now() - interval '3 days';

-- Omar claims Sara's order, the server's order, an unknown one and rubbish.
SET test.role = 'authenticated';
SET test.uid = 'a0000000-0000-4000-8000-000000000002';
SET ROLE authenticated;
SELECT pg_temp.refused(format('INSERT INTO public.activity_logs (user_id, action, entity_id, tenant_id) VALUES (auth.uid(), ''order.status_change'', %L, ''10000000-0000-4000-8000-000000000001'')', e), '%did not change%')
  FROM unnest(ARRAY['0d000000-0000-4000-8000-000000000001', '0d000000-0000-4000-8000-000000000002', gen_random_uuid()::text, 'x', NULL]) e;
SELECT pg_temp.refused('INSERT INTO public.order_status_history (order_id, to_status) VALUES (gen_random_uuid(), ''completed'')', 'permission denied%');

-- Sara logs her own change, twice and late: always the time of the change.
SET test.uid = 'a0000000-0000-4000-8000-000000000001';
INSERT INTO public.activity_logs (user_id, action, entity_id, tenant_id, created_at)
  SELECT auth.uid(), 'order.status_change', '0d000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', now() + interval '1 day'
    FROM generate_series(1, 2);
SELECT pg_temp.check((SELECT count(*) = 2 AND max(created_at) < now() - interval '2 days' FROM public.activity_logs), 'logged at the time of the change');
-- Other rows carry the database's own time, as before.
INSERT INTO public.activity_logs (user_id, action, tenant_id, created_at) VALUES (auth.uid(), 'order.edit', '10000000-0000-4000-8000-000000000001', now() - interval '9 days');
SELECT pg_temp.check((SELECT created_at > now() - interval '1 minute' FROM public.activity_logs WHERE action = 'order.edit'), 'other rows keep the database''s time');

-- Names: not a teammate's, not the machine's; a person in another shop does not matter.
SELECT pg_temp.refused($q$UPDATE public.user_profiles SET display_name = ' omar ' WHERE id = auth.uid()$q$, '%already uses%');
SELECT pg_temp.refused($q$UPDATE public.user_profiles SET display_name = 'Automation' WHERE id = auth.uid()$q$, '%already uses%');
UPDATE public.user_profiles SET display_name = 'Zaid' WHERE id = auth.uid();
UPDATE public.user_profiles SET display_name = 'Sara A' WHERE id = auth.uid();
RESET ROLE;

-- The server keeps the time it sends and may log anything.
RESET test.role;
BEGIN;
SET LOCAL ROLE service_role;
INSERT INTO public.activity_logs (action, entity_id, created_at) VALUES ('order.status_change', 'x', '2026-01-01');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM public.activity_logs WHERE created_at = '2026-01-01'), 'the server''s own row');
COMMIT;
