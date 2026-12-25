# Browser tests

A real browser walks the paths that must never break, across the merchant app, the shopper store and the staff console: signup and trial, an order typed by hand, a store order, confirm, print, dispatch, delivered, return, refund, wallet fee, plan lock, staff rights, admin top-up, a lost password, an invited employee, products and sizes, order search, the money page. `specs/pictures.spec.ts` compares a picture of each main page with the one in `pictures/`.

CI runs all of it on every pull request and on main (`browser tests + page pictures` in `ci.yml`).

## The live database is never touched

`stack/up.sh` starts a throwaway copy of the backend in Docker (Postgres, sign-in, storage, API). `src/backend.ts` knows only that address and never reads keys from the environment, `stack/apps.sh` starts the apps with an empty environment, and neither the apps nor the browser can reach another machine. No courier, WhatsApp or payment service is ever called. That holds for a page you open yourself as well: the servers send every page with a rule that keeps it on this machine, so a shop copied from live cannot count test visits and orders in its real ad account.

## Run it

```sh
packages/e2e/stack/up.sh          # fresh backend, about 15 s (first time downloads the images)
packages/e2e/stack/apps.sh build  # about 2 min; name an app to build only that one
packages/e2e/stack/apps.sh start
pnpm --filter @scheniders/e2e e2e
pnpm --filter @scheniders/e2e e2e returns        # one file
pnpm --filter @scheniders/e2e e2e -g "refunded"  # one test
```

If the machine has its own Chromium, set `PLAYWRIGHT_CHROMIUM_PATH`.

## A page picture fails

The run's `browser-tests` download shows the old picture, the new one and the difference. If you did not mean to change the page, that is the bug. If you did:

```sh
packages/e2e/accept-pictures.sh <run id>   # copies the new pictures from that CI run
```

Look at them, then commit them with your change. Take them from CI rather than from your own machine, so everyone compares with the same browser.

## Write a test

- Every test makes its own shop (`openShop`, `openPaidShop`), so tests run side by side and in any order.
- Set the scene through `src/`, do the step under test in the browser, and check the row it leaves in the database.
- There are no retries. A test that fails now and then is a bug, in the test or in the app. `diary.txt`, beside the failed test's picture in the run's `browser-tests` download, lists what its pages asked the server and when.
- `src/steady.ts` writes over times, dates and order numbers before a picture. Something else that changes by itself goes there or in the `mask` list.

## The backend copy

`stack/baseline.sql.gz` holds the database's structure on 2026-12-24, made by replaying the repo's migrations and checking the result against live, plus the fixed rows the migrations add. It holds no shop, person or order. `up.sh` then runs every migration the repo gained since (those not in `baseline-versions.txt`), so a migration that cannot run on the live structure fails here first. `not-replayed.txt` is for a version that can only run on live, with the reason in the pull request that lists it.
