#!/usr/bin/env bash
# The nightly copy of Fermi kept outside Supabase: the whole database and every
# uploaded file, encrypted here before they leave. docs/RUNBOOK.md, "Backups",
# says how to bring one back.
#
# This repo and its run logs are public. Print totals only: never a table's row
# count, a file name, or an error that can quote a row.
set -Eeuo pipefail

# The four keys may arrive empty: "check the keys" below then names the one that is missing.
: "${SOURCE_DB_URL?}"       # the live database, only read
: "${CHECK_DB_URL:?}"       # an empty throwaway database on this machine
: "${SUPABASE_URL:?}" "${SUPABASE_BACKUP_KEY?}"
: "${COPY_ENDPOINT:?}" "${COPY_BUCKET:?}" "${AWS_ACCESS_KEY_ID?}" "${AWS_SECRET_ACCESS_KEY?}"
: "${COPY_PUBLIC_KEY:?}"    # age public key: it can lock a copy, not open one

export AWS_DEFAULT_REGION=auto
# R2 does not accept the checksums newer AWS clients add by default.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
# The admin app's System status page reads this, and also warns when no night has
# reported for 30 hours (apps/admin/lib/hourly-jobs.ts). `step` is one of the
# fixed texts below, so nothing private goes with it.
report() { # the script's exit code
  local ok=true
  [ "$1" = 0 ] || ok=false
  jq -n --argjson ok $ok --arg step "$step" '{_job: "outside-copy", _ok: $ok, _message: "Failed at: \($step)", _every_seconds: 86400}' |
    curl -fsS --retry 3 --max-time 30 -o /dev/null -H "apikey: $SUPABASE_BACKUP_KEY" -H "Content-Type: application/json" \
      -d @- "$SUPABASE_URL/rest/v1/rpc/record_cron_run" || echo "The admin app could not be told how this night went." >&2
}
step="start"
trap 'code=$?; trap - ERR; report "$code"; rm -rf "$work"; exit "$code"' EXIT
# dump.log holds only what the copying tools say. check.log can quote rows, so it is never shown.
trap 'echo "Failed at: $step" >&2; grep -shE "(error|ERROR|FATAL):" "$work/dump.log" | head -5 >&2 || true' ERR
store() { aws --endpoint-url "$COPY_ENDPOINT" "$@"; }

step="check the keys"
# Supabase shows the address with a gap for the password. Signs such as @ or # in
# a password must be written as codes there, so that is done here. Port 6543 is
# the same pooler in a mode pg_dump cannot use.
SOURCE_DB_URL=$(node -p '
  const parts = process.env.SOURCE_DB_URL.trim().match(/^(postgres(?:ql)?:\/\/[^:@\/]+:)(.+)(@[^@]+)$/);
  const inCodes = (text) => text.replace(/%(?![0-9a-f]{2})|[^\w.~%-]/giu, encodeURIComponent);
  parts ? parts[1] + inCodes(parts[2]) + parts[3].replace(":6543/", ":5432/") : ""')
wrong=()
[ -n "$SOURCE_DB_URL" ] && psql "$SOURCE_DB_URL" -qAtc "select 1" >/dev/null 2>&1 ||
  wrong+=("BACKUP_DATABASE_URL must be the Session pooler address with the real database password in it")
# A public key also gets an answer, but sees only some of the files.
[[ $SUPABASE_BACKUP_KEY == sb_secret_* ]] &&
  curl -fs --retry 3 -o /dev/null -H "apikey: $SUPABASE_BACKUP_KEY" "$SUPABASE_URL/storage/v1/bucket" ||
  wrong+=("BACKUP_SUPABASE_KEY must be a secret key of this project, starting with sb_secret_")
store s3api list-objects-v2 --bucket "$COPY_BUCKET" --max-items 1 >/dev/null 2>&1 ||
  wrong+=("BACKUP_R2_ACCESS_KEY_ID and BACKUP_R2_SECRET_ACCESS_KEY must be one key that can read and write the bucket")
if [ ${#wrong[@]} -gt 0 ]; then
  printf 'Wrong key: %s.\n' "${wrong[@]}" >&2
  exit 1
fi

step="copy the database"
mkdir "$work/db"
# The schemas left out are run by Supabase and come with any new project.
# Everything else is copied, so a schema added later is never missed.
pg_dump "$SOURCE_DB_URL" --format=custom --file="$work/db/db.dump" \
  --exclude-schema='(extensions|graphql|graphql_public|net|pgbouncer|realtime|vault|cron)' 2>"$work/dump.log"
pg_dumpall --dbname="$SOURCE_DB_URL" --roles-only --no-role-passwords >"$work/db/roles.sql" 2>>"$work/dump.log"
# What lives in the schemas left out but is ours: the timed jobs, the access
# rules on Supabase's live-update tables, and the vault's secrets. Written as
# statements that put them back.
write() { psql "$SOURCE_DB_URL" -qAt -v ON_ERROR_STOP=1 -c "$2" >"$work/db/$1" 2>>"$work/dump.log"; }
write timed-jobs.sql "
  select format('select cron.alter_job(cron.schedule(%L, %L, %L), active := %L);', jobname, schedule, command, active)
  from cron.job order by jobname"
write live-update-rules.sql "
  select format('create policy %I on %I.%I as %s for %s to %s', policyname, schemaname, tablename, permissive, cmd,
                (select string_agg(quote_ident(r), ', ') from unnest(roles) r))
         || coalesce(' using (' || qual || ')', '') || coalesce(' with check (' || with_check || ')', '') || ';'
  from pg_policies where schemaname = 'realtime' order by policyname"
write vault-secrets.sql "
  select format('select vault.create_secret(%L, %L, %L);', decrypted_secret, name, description)
  from vault.decrypted_secrets order by name"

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
psql "$CHECK_DB_URL" -qAt -F $'\t' -v ON_ERROR_STOP=1 -f "$here/rows-per-table.sql" | LC_ALL=C sort >"$work/back.tsv"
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
# One bad file must not hold back the others, so what did arrive is sent first.
node "$here/new-files.mjs" "$work/have.json" "$work/files" || incomplete=1
# Its messages name files, so they stay out of this public log.
store s3 cp --recursive --only-show-errors "$work/files" "s3://$COPY_BUCKET/files/" >"$work/send.log" 2>&1 || incomplete=1
if [ -n "${incomplete:-}" ]; then
  echo "The database copy is safe, but some files were not copied. The next night tries them again." >&2
  exit 1
fi
