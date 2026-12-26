#!/usr/bin/env bash
# A complete throwaway copy of the backend on this machine: Postgres with the
# live schema, plus Supabase's own API, sign-in and storage servers behind one
# address, http://localhost:54321. It never talks to the live project.
#
#   packages/e2e/stack/up.sh          start fresh (removes the previous copy)
#   packages/e2e/stack/up.sh empty    the same servers without our schema, like a new Supabase project
#   packages/e2e/stack/up.sh down     stop and remove it
set -euo pipefail
cd "$(dirname "$0")"
source ./services.env
DB="host=localhost port=54322 dbname=postgres"
export PGPASSWORD=postgres
sql() { psql -X -q -v ON_ERROR_STOP=1 "$DB user=$1" "${@:2}"; }

for name in db auth storage rest gateway; do docker rm -fv "fermi-e2e-$name" >/dev/null 2>&1 || true; done
[ "${1:-}" = down ] && exit 0

# Each image is kept by several registries. The first one that answers is used:
# with many CI runs at once a single registry starts refusing downloads.
fetch() { # image:tag, registries...
    local image=$1 registry
    docker image inspect "fermi-e2e/$image" >/dev/null 2>&1 && return 0
    for registry in "${@:2}"; do
        if docker pull -q "$registry/$image" >/dev/null; then
            docker tag "$registry/$image" "fermi-e2e/$image"
            return 0
        fi
    done
    echo "no registry gave $image" >&2
    return 1
}
SUPABASE=(ghcr.io/supabase mirror.gcr.io/supabase public.ecr.aws/supabase)
fetching=()
# postgrest is live's own version (PostgrestVersion in packages/supabase/src/database.types.ts):
# 12.2 to 14.1 answer an update filtered on a column it changes with an empty list.
# gotrue too (25 Dec 2026): v2.186.0 keeps the password of an account whose e-mail is not
# confirmed when a mailed link opens it, live's v2.200.0 erases it.
# A copy of live to bring back may need newer sign-in and storage servers than the tests: name them in the environment.
gotrue=gotrue:${GOTRUE_VERSION:-v2.200.0} storage=storage-api:${STORAGE_VERSION:-v1.25.7}
for image in postgres:17.4.1.054 "$gotrue" "$storage" postgrest:v14.5; do fetch "$image" "${SUPABASE[@]}" & fetching+=($!); done
fetch caddy:2 mirror.gcr.io/library public.ecr.aws/docker/library docker.io/library & fetching+=($!)
for one in "${fetching[@]}"; do wait "$one"; done

run() { docker run -d --name "fermi-e2e-$1" "${@:2}" >/dev/null; }

# No DNS: a trigger that posts to an outside address finds nobody.
run db --dns 127.0.0.1 -p 127.0.0.1:54322:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_HOST=/var/run/postgresql \
    "fermi-e2e/postgres:17.4.1.054" postgres -c config_file=/etc/postgresql/postgresql.conf \
    -c fsync=off -c full_page_writes=off -c synchronous_commit=off
until docker logs fermi-e2e-db 2>&1 | grep -q "init process complete" && sql postgres -c "select 1" >/dev/null 2>&1; do sleep 0.3; done

sql supabase_admin <<'SQL'
alter role supabase_auth_admin password 'postgres';
alter role supabase_storage_admin password 'postgres';
alter role authenticator password 'postgres';
alter role authenticator set pgrst.db_pre_request = 'public.mcp_request_guard';
create extension if not exists pg_cron;
grant usage on schema cron to postgres with grant option;
grant all on all tables in schema cron to postgres;
create extension if not exists pg_net;
create extension if not exists pg_trgm schema extensions;
create extension if not exists btree_gist schema extensions;
-- The image gives every new table and function to anon and authenticated. Live
-- does not, and the baseline's grants say only what live adds: left on, this
-- copy would allow what live refuses.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
SQL
sql supabase_admin -f realtime-stub.sql

# A sign-in lasts a day, not live's hour: a test that sets the page's clock hours
# ahead would otherwise hold an expired one, renew it without end and be locked out.
run auth --network host -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=54324 \
    -e API_EXTERNAL_URL=http://localhost:54321/auth/v1 -e GOTRUE_SITE_URL=http://localhost:3000 \
    -e GOTRUE_URI_ALLOW_LIST="http://localhost:3000/**,http://localhost:3002/**" \
    -e GOTRUE_DB_DRIVER=postgres -e DATABASE_URL=postgres://supabase_auth_admin:postgres@localhost:54322/postgres \
    -e GOTRUE_JWT_SECRET="$JWT_SECRET" -e GOTRUE_JWT_EXP=86400 -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role \
    -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true \
    -e GOTRUE_RATE_LIMIT_VERIFY=100000 -e GOTRUE_RATE_LIMIT_TOKEN_REFRESH=100000 -e GOTRUE_RATE_LIMIT_OTP=100000 \
    "fermi-e2e/$gotrue"
run storage --network host -e SERVER_HOST=127.0.0.1 -e SERVER_PORT=54325 -e SERVER_ADMIN_PORT=54326 \
    -e ANON_KEY="$ANON_KEY" -e SERVICE_KEY="$SERVICE_ROLE_KEY" -e AUTH_JWT_SECRET="$JWT_SECRET" -e PGRST_JWT_SECRET="$JWT_SECRET" \
    -e POSTGREST_URL=http://localhost:54323 -e DATABASE_URL=postgres://supabase_storage_admin:postgres@localhost:54322/postgres \
    -e FILE_SIZE_LIMIT=52428800 -e STORAGE_BACKEND=file -e FILE_STORAGE_BACKEND_PATH=/var/lib/storage \
    -e TENANT_ID=stub -e REGION=stub -e GLOBAL_S3_BUCKET=stub "fermi-e2e/$storage"

answers() { # name, address: both servers create their own tables before they answer
    for _ in $(seq 200); do curl -sf -o /dev/null "$2" && return 0; sleep 0.3; done
    echo "$1 did not start:"; docker logs --tail 40 "fermi-e2e-$1"; exit 1
}
answers auth http://localhost:54324/health
answers storage http://localhost:54325/status

if [ "${1:-}" != empty ]; then
# The live schema at the day of the baseline, then every migration the repo has
# gained since: a migration that cannot run on live's schema fails right here.
gunzip -c baseline.sql.gz | sql postgres -1 >/dev/null
added=$(comm -13 <(sort baseline-versions.txt) <(ls ../../supabase/migrations | grep -oE '^[0-9]{14}' | sort -u))
for version in $added; do
    grep -q "^$version" not-replayed.txt && continue
    for file in ../../supabase/migrations/"$version"_*.sql; do
        echo "migration $(basename "$file")"
        sql postgres -1 -f "$file" >/dev/null
    done
done
sql postgres -f seed.sql >/dev/null
sql supabase_admin <<'SQL'
-- Live refreshes the customers page's numbers from a schedule. Here a test asks
-- for it, through the API, which refuses a delete without a filter by default.
-- A refresh that finds another one running leaves its customers to the next: two
-- tests may ask at once and there is no next here, so this one waits its turn.
create function public.e2e_refresh_customers() returns void
    language sql security definer set search_path = public set "safeupdate.enabled" = off
    as $$
        select pg_advisory_xact_lock(hashtext('refresh_customer_aggregates'));
        select public.refresh_customer_aggregates();
    $$;
revoke execute on function public.e2e_refresh_customers() from public, anon, authenticated;
grant execute on function public.e2e_refresh_customers() to service_role;
-- There is no Google here: src/google.ts answers for it. This leaves what the
-- sign-in server leaves once Google has said who somebody is: their identity is
-- Google's, and a code waits for the app to trade it for a session.
create function public.e2e_google_code(p_user_id uuid, p_challenge text) returns text
    language sql security definer set search_path = ''
    as $$
        update auth.identities
           set provider = 'google', identity_data = identity_data || '{"email_verified": true}'
         where user_id = p_user_id and provider = 'email';
        insert into auth.flow_state
            (id, user_id, auth_code, code_challenge_method, code_challenge, provider_type, provider_access_token, provider_refresh_token,
             authentication_method, created_at, updated_at, auth_code_issued_at)
        values (gen_random_uuid(), p_user_id, gen_random_uuid()::text, 's256', p_challenge, 'google', '', '', 'oauth', now(), now(), now())
        returning auth_code;
    $$;
revoke execute on function public.e2e_google_code(uuid, text) from public, anon, authenticated;
grant execute on function public.e2e_google_code(uuid, text) to service_role;
SQL
fi

run rest --network host -e PGRST_DB_URI=postgres://authenticator:postgres@localhost:54322/postgres \
    -e PGRST_DB_SCHEMAS=public,graphql_public -e PGRST_DB_EXTRA_SEARCH_PATH=public,extensions -e PGRST_DB_ANON_ROLE=anon \
    -e PGRST_JWT_SECRET="$JWT_SECRET" -e PGRST_DB_MAX_ROWS=1000 -e PGRST_SERVER_HOST=127.0.0.1 -e PGRST_SERVER_PORT=54323 \
    "fermi-e2e/postgrest:v14.5"
run gateway --network host -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" fermi-e2e/caddy:2
ready=ready
[ "${1:-}" = empty ] && ready=auth/v1/health
answers gateway "http://localhost:54321/$ready"
echo "backend ready on http://localhost:54321"
