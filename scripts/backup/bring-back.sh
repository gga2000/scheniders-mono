#!/usr/bin/env bash
# Brings the outside copy back into a NEW, EMPTY Supabase project, then checks
# that everything in the copy is there. docs/RUNBOOK.md, "Bring back the outside
# copy", has the steps before and after.
#
#   scripts/backup/bring-back.sh <folder with db.dump> <folder with the locked files> <opening key file>
#
# It names tables, files and errors on screen: run it on your own machine, never in a public log.
set -Eeuo pipefail

copy=$1 files=$2 opening_key=$3
: "${TARGET_DB_URL:?the Session pooler address of the new project, with its password}"
: "${TARGET_SUPABASE_URL:?https://<new project>.supabase.co}" "${TARGET_KEY:?a secret key of the new project}"

here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
trap 'echo "Stopped at: $step" >&2' ERR
target() { psql "$TARGET_DB_URL" -X -qAt -v ON_ERROR_STOP=1 "$@"; }

step="check that this is a new project"
# The live project and the one before it.
if [[ "$TARGET_DB_URL $TARGET_SUPABASE_URL" =~ sduvpgqwhxragxtxztur|ibfdugifekivquwprqjc ]]; then
  echo "This is a real project of ours. Bring a copy back into a new one only." >&2
  exit 1
fi
if [ "$(target -c "select (select count(*) from pg_tables where schemaname = 'public') + (select count(*) from auth.users) + (select count(*) from storage.objects)")" != 0 ]; then
  echo "This project is not empty. Nothing was changed." >&2
  exit 1
fi

step="turn on the extensions"
# A line of the list reads: id; oid oid TYPE schema name owner.
pg_restore -l "$copy/db.dump" | grep -v '^;' >"$work/all.list"
grep -E '^[0-9]+; [0-9]+ [0-9]+ EXTENSION ' "$work/all.list" >"$work/extensions.list" || true
pg_restore -L "$work/extensions.list" -f "$work/extensions.sql" "$copy/db.dump"
target -f "$work/extensions.sql" >/dev/null 2>"$work/extensions.log" || { cat "$work/extensions.log" >&2; exit 1; }

step="put the database back"
# A new project already has Supabase's sign-in and storage tables. For those
# only the rows, and our own rules and triggers on them, are taken.
awk '
  { type = $4 " " $5 }
  type ~ /^(EXTENSION|PUBLICATION) -/ || / COMMENT - EXTENSION / || / PUBLICATION - / { next }
  type == "EVENT TRIGGER" && $NF != "postgres" { next }
  type == "DEFAULT ACL" && $NF != "postgres" { next }
  / (SCHEMA|ACL|COMMENT) - (SCHEMA )?(auth|storage|cron|net|vault|realtime|extensions|graphql|graphql_public|pgbouncer) / { next }
  $4 == "ACL" && $5 ~ /^(pg_catalog|cron|net|vault|realtime|extensions|graphql|graphql_public|pgbouncer)$/ { next }
  / TABLE DATA (auth schema_migrations|storage migrations) / { next }
  # Who is signed in right now. The new project has its own signing key, so everyone signs in again.
  / TABLE DATA auth (sessions|refresh_tokens|mfa_amr_claims) / || / SEQUENCE SET auth / { next }
  / (TABLE DATA|SEQUENCE SET|POLICY|TRIGGER) (auth|storage) / { print; next }
  / (auth|storage) / && ($4 == "ACL" || $4 == "COMMENT" || $5 ~ /^(auth|storage)$/ || $6 ~ /^(auth|storage)$/ || $7 ~ /^(auth|storage)$/) { next }
  { print }' "$work/all.list" >"$work/ours.list"
pg_restore --no-owner -L "$work/ours.list" -f "$work/ours.sql" "$copy/db.dump"
# A new project lets everyone, strangers included, use each new table and function
# unless told otherwise, and the copy only says who may. Our own defaults come back with the copy.
for what in tables functions sequences; do
  target -c "alter default privileges in schema public revoke all on $what from anon, authenticated, service_role"
done
# Replica: the rows go in as they are, without our triggers acting on each one.
{ echo "set session_replication_role = replica;"; cat "$work/ours.sql"; } |
  psql "$TARGET_DB_URL" -X -q >/dev/null 2>"$work/errors.log" || true

step="put back the links between tables"
# Live can hold a few rows that point at a row deleted long ago, and then the
# database refuses the whole link. It goes back for every new row, and says so.
target -c "select conrelid::regclass || ' ' || conname from pg_constraint where contype = 'f'" | sed 's/^public\.//' | LC_ALL=C sort >"$work/links"
awk '/ FK CONSTRAINT public / { print $7 " " $8 "\t" $0 }' "$work/ours.list" | LC_ALL=C sort |
  awk -F '\t' 'NR == FNR { have[$1]; next } !($1 in have) { print $2 }' "$work/links" - >"$work/refused.list"
if [ -s "$work/refused.list" ]; then
  pg_restore -L "$work/refused.list" -f - "$copy/db.dump" | sed -E '/ FOREIGN KEY /{/ NOT VALID;$/!s/;$/ NOT VALID;/}' | target >/dev/null
  echo "These links hold for new rows only, some old rows in the copy point at nothing:"
  awk '{ print "  " $7 " " $8 }' "$work/refused.list"
fi

step="put back what lives in Supabase's own schemas"
target -1 -f "$copy/live-update-rules.sql" >/dev/null
target -1 -f "$copy/vault-secrets.sql" >/dev/null
# Settings of the logins the apps use. One of them is a guard that runs before
# every request. The libraries setting is Supabase's own and may not be set.
grep -E '^ALTER ROLE "?(anon|authenticated|authenticator|postgres|service_role)"? SET ' "$copy/roles.sql" |
  grep -v ' SET session_preload_libraries ' >"$work/settings.sql"
target -f "$work/settings.sql" >/dev/null
target -c "notify pgrst, 'reload config'" -c "notify pgrst, 'reload schema'"

step="check that everything is there"
# The rows of every table, then every table, function, rule, trigger and right by name.
target -F $'\t' -f "$here/rows-per-table.sql" | LC_ALL=C sort >"$work/rows.tsv"
grep -vE $'^(auth\\.(schema_migrations|sessions|refresh_tokens|mfa_amr_claims)|storage\\.migrations)\t' "$copy/rows-per-table.tsv" | LC_ALL=C sort |
  LC_ALL=C comm -23 - "$work/rows.tsv" | sed 's/\t.*//; s/^/rows of /' >"$work/missing"
pg_dump "$TARGET_DB_URL" --schema-only --format=custom --file="$work/back.dump" \
  --exclude-schema='(extensions|graphql|graphql_public|net|pgbouncer|realtime|vault|cron)'
names() { grep -vE '^;| (TABLE DATA|SEQUENCE SET|MATERIALIZED VIEW DATA) ' | sed -E 's/^[0-9]+; [0-9]+ [0-9]+ //; s/ [^ ]*$//' | LC_ALL=C sort -u; }
LC_ALL=C comm -23 <(names <"$work/ours.list") <(pg_restore -l "$work/back.dump" | names) >>"$work/missing"
rights() { grep -E '^(GRANT|REVOKE|ALTER DEFAULT PRIVILEGES) ' | LC_ALL=C sort -u; }
LC_ALL=C comm -23 <(rights <"$work/ours.sql") <(pg_restore -f - "$work/back.dump" | rights) >>"$work/missing"
if [ -s "$work/missing" ]; then
  echo "Not everything came back. Missing:" >&2
  head -50 "$work/missing" >&2
  echo "What the database said:" >&2
  grep -E 'ERROR|FATAL' "$work/errors.log" | head -20 >&2
  exit 1
fi
echo "Database: $(wc -l <"$copy/rows-per-table.tsv") tables, every row, rule and function is back."

step="put the photos and files back"
target -c "
  select coalesce(json_agg(json_build_object('bucket', bucket_id, 'name', name, 'etag', trim(both '\"' from metadata->>'eTag'),
         'type', metadata->>'mimetype', 'cache', metadata->>'cacheControl')), '[]')
  from storage.objects where bucket_id <> 'vault_backups'" >"$work/files.json"
node "$here/bring-back-files.mjs" "$work/files.json" "$files" "$opening_key"
echo "The timed jobs are not running yet: they message customers. Start them last, with timed-jobs.sql."
