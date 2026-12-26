#!/usr/bin/env bash
# The whole way round on Supabase's own servers, in Docker on this machine: a
# shop with an owner, an order and photos is copied out by nightly-copy.sh and
# brought back by bring-back.sh into an empty project, where the owner signs in.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
stack="$here/../../packages/e2e/stack"
source "$stack/services.env"
work=$(mktemp -d)
port=${FAKE_PORT:-8098}
api=http://localhost:54321
db=postgresql://postgres:postgres@localhost:54322/postgres
admin=${db/postgres:postgres/supabase_admin:postgres}
node "$here/fake-clouds.mjs" "$port" "$work/store" "$api" "$SERVICE_ROLE_KEY" >"$work/fake.log" 2>&1 & fake=$!
trap 'kill $fake; rm -rf "$work"; "$stack/up.sh" down' EXIT
until curl -s -o /dev/null "http://127.0.0.1:$port/copies"; do sleep 0.1; done
fail() { echo "TEST FAILED: $1" >&2; exit 1; }
sql() { psql "$db" -X -qAt -v ON_ERROR_STOP=1 "$@"; }
as_staff() { curl -fsS -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" "$@"; }
sign_in() { curl -fsS "$api/auth/v1/token?grant_type=password" -H "apikey: $ANON_KEY" -H "Content-Type: application/json" -d '{"email":"owner@fermi.test","password":"Fermi-e2e-2026!"}' | grep -q access_token; }

"$stack/up.sh" >"$work/up.log" 2>&1 || { tail -20 "$work/up.log"; exit 1; }
sign_in || fail "the owner should be able to sign in before the copy"
psql "$admin" -qc "drop function public.e2e_refresh_customers(), public.e2e_google_code(uuid, text)" # the stack's own helpers, only a superuser can make them
sql >/dev/null <<'SQL'
insert into tenants (id, business_name, slug) values ('00000000-0000-4000-8000-000000000001', 'متجر', 'copy-test');
insert into products (tenant_id, name, price) values ('00000000-0000-4000-8000-000000000001', 'عطر', 25000);
insert into orders (tenant_id, order_id, customer_name, phone, price)
select '00000000-0000-4000-8000-000000000001', 'T' || g, E'line one\nline two\\.', '0770000' || g, 25000 from generate_series(1001, 1300) g;
-- Live has a few orders like this: the cart they came from is gone.
set session_replication_role = replica;
update orders set abandoned_cart_order_id = gen_random_uuid() where order_id = 'T1001';
reset session_replication_role;
select cron.schedule('copy-test', '0 1 * * *', 'select 1');
create policy copy_test on realtime.messages for select to authenticated using (topic = 'it''s');
SQL
photo=product-images/00000000-0000-4000-8000-000000000001/a.png
printf 'the photo' >"$work/photo.png"
as_staff -o /dev/null -H "Content-Type: image/png" --data-binary @"$work/photo.png" "$api/storage/v1/object/$photo"

age-keygen -o "$work/key.txt" 2>/dev/null
psql "$admin" -qc "create database copy_check"
SOURCE_DB_URL=$db CHECK_DB_URL=postgresql://supabase_admin:postgres@localhost:54322/copy_check \
  SUPABASE_URL=http://127.0.0.1:$port SUPABASE_BACKUP_KEY=sb_secret_x COPY_ENDPOINT=http://127.0.0.1:$port COPY_BUCKET=copies \
  AWS_ACCESS_KEY_ID=x AWS_SECRET_ACCESS_KEY=x COPY_PUBLIC_KEY=$(age-keygen -y "$work/key.txt") bash "$here/nightly-copy.sh"
age -d -i "$work/key.txt" "$work"/store/copies/db/daily/* | tar -C "$work" -xf -

bring_back() { TARGET_DB_URL=${1:-$db} TARGET_SUPABASE_URL=$api TARGET_KEY=$SERVICE_ROLE_KEY bash "$here/bring-back.sh" "$work/db" "$work/store/copies/files" "$work/key.txt"; }
if bring_back 2>/dev/null; then fail "a project with data in it must be refused"; fi
if bring_back postgresql://postgres.sduvpgqwhxragxtxztur:x@localhost:1/postgres 2>"$work/refused"; then fail "the live project must be refused"; fi
grep -q "real project of ours" "$work/refused" || fail "the live project must be refused by name"
facts="select md5(string_agg(o::text, '|' order by id)) from orders o"
rules="select md5(string_agg(p::text, '|' order by schemaname, tablename, policyname)) from pg_policies p"
secrets="select md5(string_agg(name || decrypted_secret, '|' order by name)) from vault.decrypted_secrets"
rights="
  select concat_ws(' ', r, p.oid::regprocedure, has_function_privilege(r, p.oid, 'execute')) as may
  from pg_proc p join pg_namespace n on n.oid = pronamespace, unnest(array['anon', 'authenticated', 'service_role']) r where n.nspname in ('public', 'shield')
  union all
  select concat_ws(' ', r, c.oid::regclass, what, has_table_privilege(r, c.oid, what))
  from pg_class c, unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['select', 'insert', 'update', 'delete']) what
  where relnamespace in ('public'::regnamespace, 'shield'::regnamespace) and relkind in ('r', 'v', 'm')
  order by may"
guard="select setconfig::text like '%mcp_request_guard%' from pg_db_role_setting where setrole = 'authenticator'::regrole"
before=$(sql -c "$facts" -c "$rights" -c "$rules" -c "$secrets" -c "$guard")

"$stack/up.sh" empty >"$work/up.log" 2>&1 || { tail -20 "$work/up.log"; exit 1; }
# The stack sets the guard on every start; a new project does not have it.
psql "$admin" -qc "alter role authenticator reset pgrst.db_pre_request"
bring_back
after=$(sql -c "$facts" -c "$rights" -c "$rules" -c "$secrets" -c "$guard")
[ "$after" = "$before" ] || fail "orders, rights (functions, tables), rules, secrets or the request guard differ:
$(diff <(echo "$before") <(echo "$after") | head -20)"
[ "$(sql -c "select convalidated from pg_constraint where conname = 'orders_abandoned_cart_order_id_fkey'")" = f ] || fail "a link that one old row breaks must still hold for new rows"
sign_in || fail "the owner cannot sign in with the old password"
as_staff "$api/storage/v1/object/authenticated/$photo" | cmp - "$work/photo.png" || fail "the photo differs"
[ "$(sql -c "select count(*) from cron.job")" = 0 ] || fail "timed jobs must wait for a person"
sql -f "$work/db/timed-jobs.sql" >/dev/null
[ "$(sql -c "select count(*) from cron.job where jobname = 'copy-test'")" = 1 ] || fail "timed jobs did not come back"
for _ in $(seq 30); do
  orders=$(as_staff "$api/rest/v1/orders?select=id&limit=1" 2>/dev/null) && break
  sleep 1
done
grep -q '"id"' <<<"${orders:-}" || fail "the app cannot read orders"
curl -sS "$api/rest/v1/orders?select=id&limit=1" -H "apikey: $ANON_KEY" | grep -q '"id"' && fail "a stranger can read orders"
echo "TEST PASSED"
