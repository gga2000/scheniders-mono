#!/usr/bin/env bash
# Builds and starts the three apps against the throwaway backend (up.sh).
#
#   packages/e2e/stack/apps.sh build [platform|storefront|admin ...]
#   packages/e2e/stack/apps.sh start
#   packages/e2e/stack/apps.sh stop
#   packages/e2e/stack/apps.sh key platform     one value for everything its build is made of
#
# The apps start with an empty environment plus the values below, so a machine
# that holds live keys can never hand them to a test run. No courier, WhatsApp,
# payment, ads or push key is set: those parts of the apps stay switched off.
# Product photos are on for every shop, drawn by the gateway (Caddyfile, /ai).
set -euo pipefail
cd "$(dirname "$0")"
source ./services.env
ROOT=$(cd ../../.. && pwd)
LOGS="$ROOT/packages/e2e/.logs"
mkdir -p "$LOGS"

clean() { # app, command...
    local app=$1; shift
    (cd "$ROOT/apps/$app" && exec env -i PATH="$PATH" HOME="$HOME" CI="${CI:-}" LANG=C.UTF-8 TZ=UTC \
        NODE_OPTIONS="--max-old-space-size=6144 ${PRELOAD:-}" NEXT_TELEMETRY_DISABLED=1 \
        NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 \
        NEXT_PUBLIC_SUPABASE_ANON_KEY="$ANON_KEY" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
        NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN=localhost:3001 NEXT_PUBLIC_ROOT_DOMAIN=localhost:3001 \
        NEXT_PUBLIC_DEV_ROOT_DOMAIN=localhost:3001 NEXT_PUBLIC_STOREFRONT_ORIGIN=http://localhost:3001 \
        NEXT_PUBLIC_SITE_URL=http://localhost:3000 NEXT_PUBLIC_PLATFORM_ORIGIN=http://localhost:3000 \
        AI_PHOTO_TENANT_IDS='*' AI_PHOTO_PROVIDER=muse AI_GATEWAY_BASE_URL=http://localhost:54321/ai VERCEL_OIDC_TOKEN=e2e \
        OVERRIDE_BOTID_SERVER_URL=http://localhost:54321/bot-protection CRON_SECRET=e2e-cron-secret "$@")
}
port() { case $1 in platform) echo 3000;; storefront) echo 3001;; admin) echo 3002;; esac; }
ALL=(platform storefront admin)

case "${1:?build, start, stop or key}" in
key)
    # Two commits with the same value build the same app, so CI reuses the build.
    (cd "$ROOT" && git ls-files -s "apps/${2:?app}" packages package.json pnpm-lock.yaml pnpm-workspace.yaml |
        grep -vE $'\t(packages/e2e/(specs|pictures|src)|packages/supabase/(migrations|tests))/' | sha256sum | cut -c1-32)
    ;;
build)
    shift
    pids=()
    for app in "${@:-${ALL[@]}}"; do
        clean "$app" pnpm exec next build >"$LOGS/build-$app.log" 2>&1 &
        pids+=("$app:$!")
    done
    status=0
    for entry in "${pids[@]}"; do
        if wait "${entry#*:}"; then echo "built ${entry%:*}"; else echo "FAILED ${entry%:*}"; tail -50 "$LOGS/build-${entry%:*}.log"; status=1; fi
    done
    exit $status
    ;;
start)
    ./apps.sh stop
    PRELOAD="--require $PWD/outside-world.cjs"
    # Each app gets a process group of its own, so that stop ends all of it:
    # pnpm does not hand the signal on to the server it started.
    set -m
    for app in "${ALL[@]}"; do
        if curl -s -o /dev/null "http://localhost:$(port "$app")/favicon.ico"; then
            echo "something else already answers on port $(port "$app")"; ./apps.sh stop; exit 1
        fi
        clean "$app" pnpm exec next start --port "$(port "$app")" >"$LOGS/$app.log" 2>&1 &
        echo $! >"$LOGS/$app.pid"
    done
    for app in "${ALL[@]}"; do
        for _ in $(seq 100); do
            curl -s -o /dev/null "http://localhost:$(port "$app")/favicon.ico" && continue 2
            sleep 0.3
        done
        echo "$app did not start:"; tail -40 "$LOGS/$app.log"; exit 1
    done
    echo "platform :3000, storefront :3001, admin :3002"
    ;;
stop)
    for app in "${ALL[@]}"; do
        [ -f "$LOGS/$app.pid" ] || continue
        group=$(cat "$LOGS/$app.pid")
        kill -- "-$group" 2>/dev/null || true
        for _ in $(seq 50); do
            kill -0 -- "-$group" 2>/dev/null || break
            sleep 0.1
        done
        kill -9 -- "-$group" 2>/dev/null || true
        rm -f "$LOGS/$app.pid"
    done
    ;;
esac
