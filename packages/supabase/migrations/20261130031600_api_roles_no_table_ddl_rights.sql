-- Security round 4 (30 Nov), R3-DB-03: the API roles lose the table rights
-- that are not reading or writing rows.
--
-- anon and authenticated held MAINTAIN (VACUUM, ANALYZE, REINDEX, CLUSTER,
-- REFRESH MATERIALIZED VIEW, LOCK TABLE in any mode) on 125 public relations,
-- orders and the wallet among them, and REFERENCES and TRIGGER on about 100
-- (live, 30 Nov). The default privileges postgres hands every new public
-- table gave them arwdxtm. PostgREST cannot use any of these, and row level
-- security does not cover them: a LOCK or a VACUUM is not a row. #1737 took
-- them from 19 tables only.
--
-- Now anon and authenticated keep exactly their SELECT, INSERT, UPDATE and
-- DELETE (unchanged here: which tables the browser may read or write is
-- decided elsewhere), and lose REFERENCES, TRIGGER, TRUNCATE and MAINTAIN on
-- every public table, view and materialized view, today and for tables
-- postgres makes later. TRUNCATE is held by neither today (live: 0); it is in
-- the list so the defaults cannot hand it out.
-- Checked live (30 Nov): no function an API role runs as itself (SECURITY
-- INVOKER) locks, truncates, refreshes or vacuums a public table; the
-- invoker functions that LOCK TABLE (admin_add_industry, admin_edit_industry,
-- admin_move_industry, admin_remove_industry) run as the service role, which
-- keeps every right. Triggers fire and foreign keys check as the table's
-- owner, so neither needs TRIGGER or REFERENCES from the caller.
-- Every public table, view and materialized view is owned by postgres
-- (live: 238 tables, 13 views, 1 materialized view), so postgres revokes
-- them all. The default privileges of supabase_admin in public (it owns no
-- public table) are Supabase's, and postgres may not change them.
--
-- MAINTAIN exists from Postgres 17 (live is 17.6); the local behaviour tests
-- run on 16, so it is named only where the server knows it.

DO $grants$
DECLARE
    _rights constant text := CASE WHEN current_setting('server_version_num')::int >= 170000
                                  THEN 'REFERENCES, TRIGGER, TRUNCATE, MAINTAIN'
                                  ELSE 'REFERENCES, TRIGGER, TRUNCATE' END;
BEGIN
    EXECUTE format('REVOKE %s ON ALL TABLES IN SCHEMA public FROM anon, authenticated', _rights);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE %s ON TABLES FROM anon, authenticated', _rights);
END;
$grants$;
