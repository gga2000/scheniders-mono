-- =============================================================================
-- api-table-rights: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after 20261130100430_api_roles_no_table_ddl_rights, R3-DB-03)
--   On every public table, view and materialized view:
--     * anon and authenticated hold no REFERENCES, TRIGGER or TRUNCATE (and
--       no MAINTAIN, on a server that has it);
--     * they keep exactly the SELECT, INSERT, UPDATE and DELETE they had,
--       table by table, and every column right (none added, none taken);
--     * the service role keeps every right it had;
--   Tables, views and materialized views postgres makes later:
--     * anon and authenticated get SELECT, INSERT, UPDATE and DELETE only;
--     * the service role still gets every right;
--   Outside public nothing changes, and the migration run twice is the same.
--   Behaviour: a signed-in caller can no longer empty a table with TRUNCATE,
--   and still reads it.
--
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or an error that lists every
-- failed check.
-- =============================================================================

BEGIN;

SELECT set_config('tt.failures', '', true);

CREATE OR REPLACE FUNCTION pg_temp.check(_name text, _ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF _ok IS NOT TRUE THEN
        PERFORM set_config('tt.failures', current_setting('tt.failures') || _name || '; ', true);
    END IF;
END $$;

-- The rights now, in the shape of tt.rights_before.
CREATE OR REPLACE FUNCTION pg_temp.rights_now() RETURNS TABLE (rel text, grantee text, privilege_type text, is_grantable boolean)
LANGUAGE sql AS $$
    SELECT c.relname::text, g.rolname::text, x.privilege_type, x.is_grantable
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      CROSS JOIN LATERAL aclexplode(c.relacl) x
      JOIN pg_roles g ON g.oid = x.grantee
     WHERE n.nspname IN ('public', 'other') AND c.relkind IN ('r', 'v', 'm')
       AND c.relname IN (SELECT b.rel FROM tt.rights_before b);
$$;

-- Applied a second time: a re-run changes nothing.
\ir ../../migrations/20261130100430_api_roles_no_table_ddl_rights.sql

DO $t$
DECLARE
    _gone text[] := ARRAY['REFERENCES', 'TRIGGER', 'TRUNCATE'];
    _rows text[] := ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE'];
    _rel text;
    _role text;
    _right text;
    _n integer;
BEGIN
    IF current_setting('server_version_num')::int >= 170000 THEN
        _gone := _gone || 'MAINTAIN';
    END IF;

    -- No right that is not reading or writing rows, on any public relation.
    FOR _rel IN SELECT DISTINCT b.rel FROM tt.rights_before b WHERE b.rel <> 'thing' LOOP
        FOREACH _role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            FOREACH _right IN ARRAY _gone LOOP
                PERFORM pg_temp.check(format('gone: %s still has %s on %s', _role, _right, _rel),
                    NOT has_table_privilege(_role, 'public.' || quote_ident(_rel), _right));
            END LOOP;
        END LOOP;
    END LOOP;
    PERFORM pg_temp.check('gone: no API role right of those kinds is left anywhere in public',
        NOT EXISTS (SELECT 1 FROM pg_temp.rights_now() r
                     WHERE r.rel <> 'thing' AND r.grantee IN ('anon', 'authenticated') AND r.privilege_type = ANY (_gone)));

    -- Row rights exactly as before, relation by relation.
    SELECT count(*) INTO _n FROM (
        (SELECT b.rel, b.grantee, b.privilege_type, b.is_grantable FROM tt.rights_before b
          WHERE b.rel <> 'thing' AND b.grantee IN ('anon', 'authenticated') AND b.privilege_type = ANY (_rows)
         EXCEPT
         SELECT * FROM pg_temp.rights_now() r WHERE r.rel <> 'thing' AND r.grantee IN ('anon', 'authenticated'))
        UNION ALL
        (SELECT * FROM pg_temp.rights_now() r WHERE r.rel <> 'thing' AND r.grantee IN ('anon', 'authenticated')
         EXCEPT
         SELECT b.rel, b.grantee, b.privilege_type, b.is_grantable FROM tt.rights_before b
          WHERE b.rel <> 'thing' AND b.grantee IN ('anon', 'authenticated') AND b.privilege_type = ANY (_rows))
    ) d;
    PERFORM pg_temp.check('rows: the API roles'' SELECT, INSERT, UPDATE and DELETE changed (' || _n || ' differences)', _n = 0);
    PERFORM pg_temp.check('rows: the read-only table stays read-only',
        has_table_privilege('anon', 'public.industries', 'SELECT') AND NOT has_table_privilege('anon', 'public.industries', 'INSERT'));
    PERFORM pg_temp.check('rows: the staff table stays closed',
        NOT has_table_privilege('authenticated', 'public.admin_notes', 'SELECT'));
    PERFORM pg_temp.check('rows: the shop still writes its orders',
        has_table_privilege('authenticated', 'public.orders', 'SELECT, INSERT, UPDATE, DELETE'));

    -- Column rights untouched.
    SELECT count(*) INTO _n FROM (
        (SELECT * FROM tt.column_rights_before
         EXCEPT
         SELECT c.relname::text, a.attname::text, g.rolname::text, x.privilege_type
           FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
           CROSS JOIN LATERAL aclexplode(a.attacl) x JOIN pg_roles g ON g.oid = x.grantee
          WHERE n.nspname = 'public' AND a.attacl IS NOT NULL)
        UNION ALL
        (SELECT c.relname::text, a.attname::text, g.rolname::text, x.privilege_type
           FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
           CROSS JOIN LATERAL aclexplode(a.attacl) x JOIN pg_roles g ON g.oid = x.grantee
          WHERE n.nspname = 'public' AND a.attacl IS NOT NULL
         EXCEPT
         SELECT * FROM tt.column_rights_before)
    ) d;
    PERFORM pg_temp.check('columns: a column right changed (' || _n || ' differences)', _n = 0);
    PERFORM pg_temp.check('columns: the shop still writes only its two columns',
        has_column_privilege('authenticated', 'public.wallet_topup_requests', 'amount_iqd', 'INSERT')
        AND NOT has_column_privilege('authenticated', 'public.wallet_topup_requests', 'credited_iqd', 'INSERT'));

    -- The service role and the other schema are as they were.
    SELECT count(*) INTO _n FROM (
        (SELECT * FROM tt.rights_before b WHERE b.grantee NOT IN ('anon', 'authenticated') OR b.rel = 'thing'
         EXCEPT
         SELECT * FROM pg_temp.rights_now() r WHERE r.grantee NOT IN ('anon', 'authenticated') OR r.rel = 'thing')
        UNION ALL
        (SELECT * FROM pg_temp.rights_now() r WHERE r.grantee NOT IN ('anon', 'authenticated') OR r.rel = 'thing'
         EXCEPT
         SELECT * FROM tt.rights_before b WHERE b.grantee NOT IN ('anon', 'authenticated') OR b.rel = 'thing')
    ) d;
    PERFORM pg_temp.check('others: the service role''s, the owner''s or another schema''s rights changed (' || _n || ' differences)', _n = 0);
    PERFORM pg_temp.check('others: the service role still truncates and references',
        has_table_privilege('service_role', 'public.orders', 'TRUNCATE, REFERENCES, TRIGGER'));
    PERFORM pg_temp.check('others: another schema keeps its rights',
        has_table_privilege('authenticated', 'other.thing', 'TRUNCATE, REFERENCES, TRIGGER'));
END
$t$;

-- Made later, by postgres: the defaults hand out row rights only.
CREATE TABLE public.made_later (id integer PRIMARY KEY);
CREATE VIEW public.made_later_view AS SELECT id FROM public.made_later;
CREATE MATERIALIZED VIEW public.made_later_totals AS SELECT count(*) AS n FROM public.made_later;
DO $t$
DECLARE
    _rel text;
    _role text;
    _right text;
    _gone text[] := ARRAY['REFERENCES', 'TRIGGER', 'TRUNCATE'];
BEGIN
    IF current_setting('server_version_num')::int >= 170000 THEN
        _gone := _gone || 'MAINTAIN';
    END IF;
    FOREACH _rel IN ARRAY ARRAY['made_later', 'made_later_view', 'made_later_totals'] LOOP
        FOREACH _role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            PERFORM pg_temp.check(format('later: %s cannot read and write %s', _role, _rel),
                has_table_privilege(_role, 'public.' || _rel, 'SELECT, INSERT, UPDATE, DELETE'));
            FOREACH _right IN ARRAY _gone LOOP
                PERFORM pg_temp.check(format('later: %s got %s on %s', _role, _right, _rel),
                    NOT has_table_privilege(_role, 'public.' || _rel, _right));
            END LOOP;
        END LOOP;
        PERFORM pg_temp.check(format('later: the service role lost a right on %s', _rel),
            (SELECT array_agg(x.privilege_type ORDER BY x.privilege_type)
               FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) x
              WHERE c.oid = ('public.' || _rel)::regclass AND x.grantee = 'service_role'::regrole)
            = (SELECT array_agg(b.privilege_type ORDER BY b.privilege_type)
                 FROM tt.rights_before b WHERE b.rel = 'orders' AND b.grantee = 'service_role'));
    END LOOP;
END
$t$;

-- A signed-in caller can no longer empty a table, and still reads it.
INSERT INTO public.orders (tenant_id) VALUES ('10000000-0000-4000-8000-000000000001');
DO $t$
DECLARE
    _refused boolean;
    _seen integer;
BEGIN
    SET LOCAL ROLE authenticated;
    BEGIN
        TRUNCATE public.orders;
        _refused := false;
    EXCEPTION WHEN insufficient_privilege THEN
        _refused := true;
    END;
    SELECT count(*) INTO _seen FROM public.orders;
    RESET ROLE;
    PERFORM pg_temp.check('behaviour: a signed-in caller truncated orders', _refused);
    PERFORM pg_temp.check('behaviour: a signed-in caller lost its read', _seen = 1);
END
$t$;

DO $$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END $$;

SELECT 'ALL ASSERTIONS PASSED' AS result;

ROLLBACK;
