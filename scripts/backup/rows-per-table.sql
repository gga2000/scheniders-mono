-- Every table with its number of rows, except those run by Postgres or Supabase.
select n.nspname || '.' || c.relname,
       (xpath('/row/n/text()', query_to_xml(format('select count(*) n from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r'
  and n.nspname not in ('pg_catalog', 'information_schema', 'extensions', 'graphql', 'graphql_public', 'net', 'pgbouncer', 'realtime', 'vault', 'cron')
