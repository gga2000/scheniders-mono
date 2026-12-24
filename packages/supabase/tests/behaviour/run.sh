#!/usr/bin/env bash
# Runs the database behaviour tests against the newest function definitions in
# packages/supabase/migrations, each suite in a fresh throwaway database.
#
#   PGHOST=... PGPORT=... PGUSER=postgres packages/supabase/tests/behaviour/run.sh
#
# A suite is <name>.fixture.sql (tables and stubs shaped like live), the
# functions listed in <name>.functions, then <name>.test.sql.
# A suite whose rules live in views, indexes or grants also has
# <name>.migrations: whole migration files, one per line, applied after the
# fixture. The newest function definitions still go on top of them.
# Never point this at Supabase: fixtures create roles and an auth schema.
set -euo pipefail
cd "$(dirname "$0")"

apply_migrations() { # suite, database
    [ -f "$1.migrations" ] || return 0
    local file
    while read -r file; do
        [ -n "$file" ] || continue
        psql -q -X -v ON_ERROR_STOP=1 -d "$2" -f "../../migrations/$file" >/dev/null || return 1
    done < "$1.migrations"
}

# Roles belong to the whole server, not to one database, so the first fixture
# to create one would decide it for every suite after it. Make them as live
# before any suite runs: there service_role bypasses row level security.
psql -q -X -v ON_ERROR_STOP=1 -d postgres >/dev/null <<'SQL'
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN CREATE ROLE supabase_auth_admin NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role NOLOGIN BYPASSRLS;
    ELSE
        ALTER ROLE service_role BYPASSRLS;
    END IF;
END $$;
SQL

# Each suite has a database of its own, so they run side by side.
run_suite() {
    local suite="${1%.test.sql}" log
    local db="behaviour_${suite//-/_}"
    if log=$( {
        dropdb --if-exists "$db" >/dev/null \
            && createdb "$db" \
            && psql -q -X -v ON_ERROR_STOP=1 -d "$db" -f "$suite.fixture.sql" \
            && apply_migrations "$suite" "$db" \
            && node latest-functions.mjs $(cat "$suite.functions") | psql -q -X -v ON_ERROR_STOP=1 -d "$db" \
            && psql -q -X -v ON_ERROR_STOP=1 -d "$db" -f "$1" >/dev/null
    } 2>&1 ); then
        echo "PASS $suite"
    else
        printf 'FAIL %s\n%s\n' "$suite" "$log"
        dropdb --if-exists "$db" >/dev/null
        return 1
    fi
    dropdb --if-exists "$db" >/dev/null
}
export -f run_suite apply_migrations
export SHELLOPTS

printf '%s\0' *.test.sql | xargs -0 -P "${JOBS:-$(nproc)}" -I{} bash -c 'run_suite "$1"' _ {}
