#!/usr/bin/env bash
# Takes the pictures of a CI run in which a page looked different as the new
# ones to compare with. Look at them, then commit.
#
#   packages/e2e/accept-pictures.sh <run id>     the number after /actions/runs/
set -euo pipefail
run=${1:?run id}
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here" && git remote get-url origin | sed -E 's#(\.git)?/?$##' | grep -oE '[^/:]+/[^/]+$')
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
id=$(gh api "repos/$repo/actions/runs/$run/artifacts?name=browser-tests" --jq '.artifacts[0].id // empty')
[ -n "$id" ] || { echo "Run $run kept no pictures: no picture differed, or it is older than 5 days."; exit 1; }
gh api "repos/$repo/actions/artifacts/$id/zip" >"$work/pictures.zip"
python3 -I -m zipfile -e "$work/pictures.zip" "$work/out"
find "$work/out" -name '*-actual.png' | while read -r picture; do
    name=$(basename "$picture" -actual.png)
    cp "$picture" "$here/pictures/$name.png"
    echo "pictures/$name.png"
done
