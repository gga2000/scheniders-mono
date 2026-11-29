#!/bin/bash
# Cloud sessions only: build the graphify code map into graphify-out/ in the background.
# Takes about 75 s and no AI tokens. Skips when the map already matches HEAD.
# Progress and errors: graphify-out/build.log. Done when graphify-out/.built-head exists.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

echo '{"async": true, "asyncTimeout": 600000}'

cd "${CLAUDE_PROJECT_DIR:-.}"
mkdir -p graphify-out
exec >>graphify-out/build.log 2>&1
echo "--- $(date -u +%FT%TZ) session start"

# One build at a time (start, resume and compact can overlap).
exec 9>graphify-out/.lock
flock -n 9 || { echo "another build is running"; exit 0; }

# graphify into the system Python, reinstalled only when the pinned version changes.
pin='graphifyy[sql]==0.9.123'
pyhashes="$(python3 -I -c 'import sysconfig; print(sysconfig.get_path("purelib"))')/.session-start-graphify.sha256"
if ! [ "$(cat "$pyhashes" 2>/dev/null)" = "$pin" ]; then
  rm -f "$pyhashes"
  python3 -m pip install -q "$pin" 2>/dev/null || python3 -m pip install -q --break-system-packages "$pin"
  echo "$pin" > "$pyhashes"
fi

if [ -f graphify-out/graph.json ] && [ "$(cat graphify-out/.built-head 2>/dev/null)" = "$(git rev-parse HEAD)" ]; then
  echo "map already matches HEAD"
  exit 0
fi

rm -f graphify-out/.built-head
python3 .claude/hooks/build-code-map.py 2>&1 | grep -v 'AST extraction: [0-9]*/'
