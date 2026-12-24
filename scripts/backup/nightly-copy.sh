#!/usr/bin/env bash
# The nightly copy of Fermi kept outside Supabase: the whole database and every
# uploaded file, encrypted here before they leave. docs/RUNBOOK.md, "Backups",
# says how to bring one back.
#
# This repo and its run logs are public. Print totals only: never a table's row
# count, a file name, or an error that can quote a row.
set -euo pipefail

: "${SOURCE_DB_URL:?}"      # the live database, only read
: "${CHECK_DB_URL:?}"       # an empty throwaway database on this machine
: "${SUPABASE_URL:?}" "${SUPABASE_BACKUP_KEY:?}"
: "${COPY_ENDPOINT:?}" "${COPY_BUCKET:?}" "${AWS_ACCESS_KEY_ID:?}" "${AWS_SECRET_ACCESS_KEY:?}"
: "${COPY_PUBLIC_KEY:?}"    # age public key: it can lock a copy, not open one

export AWS_DEFAULT_REGION=auto
# R2 does not accept the checksums newer AWS clients add by default.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
trap 'echo "Failed at: $step" >&2' ERR
store() { aws --endpoint-url "$COPY_ENDPOINT" "$@"; }

step="copy the database"
mkdir "$work/db"
# The schemas left out are run by Supabase and come with any new project.
# Everything else is copied, so a schema added later is never missed.
pg_dump "$SOURCE_DB_URL" --format=custom --file="$work/db/db.dump" \
  --exclude-schema='(extensions|graphql|graphql_public|net|pgbouncer|realtime|vault|cron)' 2>"$work/dump.log"
pg_dumpall --dbname="$SOURCE_DB_URL" --roles-only --no-role-passwords >"$work/db/roles.sql" 2>>"$work/dump.log"
psql "$SOURCE_DB_URL" -qAt -v ON_ERROR_STOP=1 \
  -c "copy (select jobname, schedule, command, active from cron.job order by jobname) to stdout csv header" >"$work/db/timed-jobs.csv" 2>>"$work/dump.log"
# Our own access rules on Supabase's live-update tables, which are left out above.
psql "$SOURCE_DB_URL" -qAt -v ON_ERROR_STOP=1 \
  -c "copy (select * from pg_policies where schemaname = 'realtime' order by policyname) to stdout csv header" >"$work/db/live-update-rules.csv" 2>>"$work/dump.log"

step="bring the database copy back on this machine"
psql "$CHECK_DB_URL" -q -c 'create schema if not exists extensions' >/dev/null
for name in pgcrypto uuid-ossp pg_trgm btree_gist; do
  psql "$CHECK_DB_URL" -q -c "create extension if not exists \"$name\" schema extensions" >/dev/null
done
# Roles that are already there, or that only Supabase's own superuser may make, fail here. Expected.
psql "$CHECK_DB_URL" -q -f "$work/db/roles.sql" >"$work/check.log" 2>&1 || true
# Supabase's own extensions are not on this machine, so some statements fail.
# The count below is what decides: every row of every table must be back.
pg_restore --dbname="$CHECK_DB_URL" --no-owner --no-privileges --jobs=2 "$work/db/db.dump" >>"$work/check.log" 2>&1 || true

step="compare the copy with what came back"
pg_restore --data-only --file=- "$work/db/db.dump" | awk '
  !table && /^COPY .* FROM stdin;$/ { table = $0; sub(/^COPY /, "", table); sub(/ \(.*$/, "", table); gsub(/"/, "", table); rows[table] = 0; next }
  table && $0 == "\\." { table = ""; next }
  table { rows[table]++ }
  END { for (t in rows) print t "\t" rows[t] }' | LC_ALL=C sort >"$work/db/rows-per-table.tsv"
psql "$CHECK_DB_URL" -qAt -F $'\t' -v ON_ERROR_STOP=1 -c "
  select n.nspname || '.' || c.relname,
         (xpath('/row/n/text()', query_to_xml(format('select count(*) n from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema', 'extensions')" |
  LC_ALL=C sort >"$work/back.tsv"
missing=$(LC_ALL=C comm -23 "$work/db/rows-per-table.tsv" "$work/back.tsv" | cut -f1)
if [ -n "$missing" ]; then
  echo "These tables did not come back complete: ${missing//$'\n'/, }" >&2
  exit 1
fi
tables=$(wc -l <"$work/db/rows-per-table.tsv")
# An empty or half-made copy would also "match" itself.
for table in public.orders public.products public.tenants auth.users; do
  awk -F '\t' -v t="$table" '$1 == t && $2 > 0 { ok = 1 } END { exit !ok }' "$work/db/rows-per-table.tsv" ||
    { echo "$table is missing or empty in the copy" >&2; exit 1; }
done
echo "Database: $tables tables, every row came back."

step="send the database copy"
stamp=$(date -u +%Y-%m-%dT%H%MZ)
tar -C "$work" -cf - db | age -r "$COPY_PUBLIC_KEY" >"$work/db.age"
send() {
  store s3 cp --only-show-errors "$work/db.age" "s3://$COPY_BUCKET/$1"
  store s3 cp --only-show-errors "s3://$COPY_BUCKET/$1" "$work/sent.age"
  cmp "$work/db.age" "$work/sent.age"
}
send "db/daily/$stamp.tar.age"
month=$(date -u +%Y-%m)
if [ "$(store s3api list-objects-v2 --bucket "$COPY_BUCKET" --prefix "db/monthly/$month" --query 'length(Contents || `[]`)' --output text)" = 0 ]; then
  send "db/monthly/$month.tar.age"
fi
echo "Database copy sent and read back: $(du -h "$work/db.age" | cut -f1)."

step="copy new photos and files"
store s3api list-objects-v2 --bucket "$COPY_BUCKET" --prefix files/ --query 'Contents[].Key' --output json >"$work/have.json"
mkdir "$work/files"
node "$here/new-files.mjs" "$work/have.json" "$work/files"
store s3 cp --recursive --only-show-errors "$work/files" "s3://$COPY_BUCKET/files/"
