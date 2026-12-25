#!/usr/bin/env bash
# Runs the nightly copy on a made-up shop and stand-in clouds, then opens the
# copy with the private key and brings it back.
#   PGHOST=... PGUSER=postgres PGPASSWORD=... scripts/backup/test.sh
# The server must be a throwaway: this drops and makes the databases copy_*.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
port=${FAKE_PORT:-8099}
node "$here/fake-clouds.mjs" "$port" "$work/store" & fake=$!
trap 'kill $fake; rm -rf "$work"' EXIT
until curl -s -o /dev/null "http://127.0.0.1:$port/copies"; do sleep 0.1; done
fail() { echo "TEST FAILED: $1" >&2; exit 1; }
url() { echo "postgresql://${PGUSER}:${PGPASSWORD:-x}@/$1?host=${PGHOST}&port=${PGPORT:-5432}"; }
fresh() { psql -q -d postgres -c "drop database if exists $1 with (force)" -c "create database $1" 2>/dev/null; }

fresh copy_live
psql -q -d copy_live -v ON_ERROR_STOP=1 <<'SQL'
create schema auth; create schema cron; create schema vault;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
drop role if exists copy_reader; create role copy_reader superuser login password 'p@ss/w:rd#%?';
create table cron.job (jobname text, schedule text, command text, active bool);
insert into cron.job values ('tidy', '0 1 * * *', 'select 1', true);
create table vault.secrets (secret text); insert into vault.secrets values ('must not be copied');
create view vault.decrypted_secrets as select 'signing key' as name, E'it''s\na secret' as decrypted_secret, null::text as description;
create table auth.users (id int primary key, email text); insert into auth.users values (1, 'owner@example.com');
create table public.tenants (id int primary key, name text); insert into public.tenants values (1, 'متجر');
create table public.products (id int primary key, price numeric); insert into public.products values (1, 25000);
create table public.orders (id int primary key, tenant_id int references public.tenants, note text);
insert into public.orders select g, 1, case when g = 7 then E'line one\nline two\\.\tCOPY x FROM stdin;' else 'n' || g end from generate_series(1, 500) g;
create table public."Odd Name" (id int);
alter table public.orders enable row level security;
create policy own on public.orders to authenticated using (true);
SQL

age-keygen -o "$work/key.txt" 2>/dev/null
# The password goes in as Ali would paste it, signs and all.
export SOURCE_DB_URL="postgresql://copy_reader:p@ss/w:rd#%?@/copy_live?host=${PGHOST}&port=${PGPORT:-5432}" CHECK_DB_URL=$(url copy_check)
export SUPABASE_URL="http://127.0.0.1:$port" SUPABASE_BACKUP_KEY=sb_secret_x COPY_ENDPOINT="http://127.0.0.1:$port" COPY_BUCKET=copies
export AWS_ACCESS_KEY_ID=x AWS_SECRET_ACCESS_KEY=x COPY_PUBLIC_KEY=$(age-keygen -y "$work/key.txt")
run() { fresh copy_check; bash "$here/nightly-copy.sh"; }

told() { # what the admin app must have heard last
  local ok message
  ok=$(tail -1 "$work/store-told" | jq -r ._ok) message=$(tail -1 "$work/store-told" | jq -r ._message)
  [ "$ok" = "$1" ] && { [ "$ok" = true ] || [ "$message" = "Failed at: $2" ]; } || fail "the admin app heard: $ok, $message"
}

first=$(run); echo "$first"
told true
grep -q "3 in the app, 3 new" <<<"$first" || fail "first night should copy 3 files"
second=$(run); echo "$second"
grep -q "3 in the app, 0 new" <<<"$second" || fail "second night should copy no file again"
[ "$(ls "$work/store/copies/db/monthly" | wc -l)" = 1 ] || fail "one monthly copy expected"

copy=$(ls "$work"/store/copies/db/daily/* | tail -1)
grep -qa "متجر" "$copy" && fail "the copy is readable without the key"
age -d -i "$work/key.txt" "$copy" | tar -C "$work" -xf -
fresh copy_back
pg_restore -d "$(url copy_back)" --no-owner "$work/db/db.dump"
sum="select md5(string_agg(o::text, '|' order by id)) from public.orders o"
[ "$(psql -At -d copy_live -c "$sum")" = "$(psql -At -d copy_back -c "$sum")" ] || fail "orders differ"
[ "$(psql -At -d copy_back -c "select count(*) from pg_policies")" = 1 ] || fail "access rule missing"
psql -At -d copy_back -c "select to_regclass('vault.secrets') is null" | grep -q t || fail "vault was copied"
grep -q "cron.schedule('tidy'" "$work/db/timed-jobs.sql" || fail "timed jobs missing"
grep -q "create_secret('it''s" "$work/db/vault-secrets.sql" || fail "vault secrets missing"
photo=$(find "$work/store/copies/files" -name 'صورة*')
[ "$(age -d -i "$work/key.txt" "$photo")" = "second photo" ] || fail "photo differs"
find "$work/store/copies/files" | grep -q vault_backups && fail "shop copies should be skipped"

touch "$work/store-damaged"
if third=$(run 2>&1); then fail "a damaged photo must be reported"; fi
echo "$third"
grep -q "5 in the app, 1 new, 1 failed" <<<"$third" || fail "one damaged photo should not hold back the good one"
find "$work/store/copies/files" | grep -q later.webp || fail "the good photo was not sent"
find "$work/store/copies/files" | grep -q private-name && fail "the damaged photo was sent"
grep -q private-name <<<"$third" && fail "the log names a file"
told false "copy new photos and files"
rm "$work/store-damaged"

if wrong=$(SUPABASE_BACKUP_KEY=sb_publishable_x SOURCE_DB_URL= run 2>&1); then fail "wrong keys must stop the copy"; fi
echo "$wrong"
[ "$(grep -c "^Wrong key: BACKUP_\(DATABASE_URL\|SUPABASE_KEY\) " <<<"$wrong")" = 2 ] && [ "$(wc -l <<<"$wrong")" = 2 ] ||
  fail "the log should name the two wrong keys and nothing else"

psql -q -d copy_live -c "truncate public.orders"
if run >/dev/null 2>&1; then fail "an empty orders table must stop the copy"; fi
told false "compare the copy with what came back"
echo "TEST PASSED"
