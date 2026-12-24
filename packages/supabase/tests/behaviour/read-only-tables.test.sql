-- Behaviour test for the tables browsers may only read, the open-merge index
-- and the repo's merge_orders_atomic, security week (29 Nov), run against the
-- newest definitions in packages/supabase/migrations (see run.sh). Every
-- check raises on a wrong result, so psql -v ON_ERROR_STOP=1 fails.
--
-- Rules under test:
--   20261129215109: anon and authenticated keep SELECT on the 19 tables and
--   lose INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER;
--   service_role keeps everything. The change refuses to run when a table
--   has gained a write policy or lost row level security, and then changes
--   nothing;
--   20261129215126: order_merge_log has the open-merge index by archived
--   order;
--   20261129215159: the newest merge_orders_atomic is the live body with
--   B-03's caller check, granted as live.

\set ON_ERROR_STOP 1

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;
CREATE FUNCTION pg_temp.raises(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END $$;

CREATE TEMP TABLE read_only (name text PRIMARY KEY);
INSERT INTO read_only VALUES
  ('abandoned_carts'), ('access_requests'), ('chat_message_edits'), ('customer_points'),
  ('customer_points_ledger'), ('customer_trust_audit_log'), ('inventory_ledger'),
  ('order_deletion_log'), ('order_merge_log'), ('order_split_log'), ('referral_codes'),
  ('referrals'), ('shipping_export_log'), ('store_config_experiment_events'),
  ('store_performance_audits'), ('store_visual_baselines'), ('storefront_events'),
  ('team_invites'), ('telegram_pending_orders');

-- 20261129215109 -------------------------------------------------------------
SELECT pg_temp.check(
  (SELECT count(*) FROM read_only r CROSS JOIN (VALUES ('anon'), ('authenticated')) AS w(role)
    WHERE has_table_privilege(w.role, format('public.%I', r.name), 'SELECT')) = 38,
  'a browser role lost its read grant');
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM read_only r
                CROSS JOIN (VALUES ('anon'), ('authenticated')) AS w(role)
                CROSS JOIN (VALUES ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) AS p(priv)
               WHERE has_table_privilege(w.role, format('public.%I', r.name), p.priv)),
  'a browser role still holds a write grant on a read-only table');
SELECT pg_temp.check(
  (SELECT count(*) FROM read_only r
     CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) AS p(priv)
    WHERE has_table_privilege('service_role', format('public.%I', r.name), p.priv)) = 95,
  'service_role lost a grant');

-- A table that has gained a write policy since: the change refuses, names
-- it, and takes nothing back from any table.
GRANT INSERT ON public.order_merge_log, public.team_invites TO authenticated;
CREATE POLICY team_invites_insert ON public.team_invites FOR INSERT WITH CHECK (true);
\set grants_migration `cat ../../migrations/20261129215109_read_only_tables_drop_write_grants.sql`
SELECT pg_temp.check(
  pg_temp.raises(:'grants_migration') = 'P0001 public.team_invites now has write policies (team_invites_insert (INSERT)): decide its grants on their own',
  'the change ran over a table that gained a write policy');
SELECT pg_temp.check(has_table_privilege('authenticated', 'public.order_merge_log', 'INSERT'),
  'a refused change still took a grant back');
DROP POLICY team_invites_insert ON public.team_invites;

-- Row level security turned off: refused too.
ALTER TABLE public.referrals DISABLE ROW LEVEL SECURITY;
SELECT pg_temp.check(
  pg_temp.raises(:'grants_migration') = 'P0001 public.referrals has row level security off: decide its grants on their own',
  'the change ran over a table with row level security off');
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;

-- As live leaves them, it runs again and takes the grants back.
SELECT pg_temp.check(pg_temp.raises(:'grants_migration') IS NULL, 'the change did not run again');
SELECT pg_temp.check(NOT has_table_privilege('authenticated', 'public.order_merge_log', 'INSERT')
                     AND NOT has_table_privilege('authenticated', 'public.team_invites', 'INSERT'),
  'running it again left a write grant');

-- 20261129215126 -------------------------------------------------------------
SELECT pg_temp.check(
  (SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'order_merge_log_archive_open_idx')
    = 'CREATE INDEX order_merge_log_archive_open_idx ON public.order_merge_log USING btree (tenant_id, archive_order_id) WHERE (undone_at IS NULL)',
  'the open-merge index is missing or different');

-- 20261129215159 -------------------------------------------------------------
-- The live body (md5 1dd94533163eaff5d205b22db7ae8772 on 29 Nov) with only
-- the B-03 condition changed was 8c1e8eccc0a569a6f248d39b7f99683a; 20261224151100
-- (lines join on their full identity, paid with paid) made it this one.
SELECT pg_temp.check(
  (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.merge_orders_atomic(uuid,uuid,uuid,text)'::regprocedure)
    = '2864d785f1c425a03a5c66e5295d6f2f',
  'merge_orders_atomic is not the body of 20261224151100');
SELECT pg_temp.check(
  (SELECT prosrc FROM pg_proc WHERE oid = 'public.merge_orders_atomic(uuid,uuid,uuid,text)'::regprocedure)
    LIKE '%INSERT INTO public.order_merge_log%'
  AND (SELECT prosrc FROM pg_proc WHERE oid = 'public.merge_orders_atomic(uuid,uuid,uuid,text)'::regprocedure)
    NOT LIKE '%coalesce(auth.role(), ''service_role'')%',
  'merge_orders_atomic writes no undo record, or is on the old caller check');
SELECT pg_temp.check(
  has_function_privilege('authenticated', 'public.merge_orders_atomic(uuid,uuid,uuid,text)', 'EXECUTE')
  AND has_function_privilege('service_role', 'public.merge_orders_atomic(uuid,uuid,uuid,text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.merge_orders_atomic(uuid,uuid,uuid,text)', 'EXECUTE'),
  'merge_orders_atomic is not granted as live');
