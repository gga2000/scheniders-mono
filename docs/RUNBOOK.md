# When something is broken

## Where to look first

1. Is it up? Sentry (org `schneiders`, project `scheniders`) checks the merchant app login and a live store every minute, and watches every scheduled job on Vercel.
2. New errors: Sentry issues. Then Vercel, the app's project, Logs.
3. Staff console, System status: database jobs, WhatsApp, Prime, orders.
4. Database slow: Supabase, Reports. The API ends any statement after 8 seconds, and our servers give up after 10.

## Undo a bad deploy

Every merge to `main` goes live by itself. A failed build changes nothing: the last good version keeps running.

1. Vercel, the app's project, **Instant Rollback**, pick the last good deployment. About a minute. It does not touch the database.
2. Open a pull request that reverts the bad commit and merge it.
3. Press **Undo Rollback**. Until then new merges do not go live.

Never press Redeploy on an old deployment.

## Undo a database change

Migrations only go forward. Write a new migration that puts the old function, policy or column back; the previous version is in `packages/supabase/migrations`.

Never run `supabase db push`: about 280 files here were applied live under another version number, so it would run them again.

## Backups

| What | Where | Kept | How to use |
|---|---|---|---|
| Whole database | Supabase, Database, Backups | daily, 7 days | Restore puts the whole database back and takes the app down while it runs. Every order since the backup is lost, so it is the last resort |
| Each shop's orders, customers, products, categories, expenses | `vault_backups` storage bucket, nightly at 00:00 UTC | newest 14 per shop | Download the files from the bucket. The Data Vault page lists only the copies a merchant makes by hand, and cannot load these |
| Everything: whole database, logins, uploaded photos and files | Cloudflare R2, outside Supabase, nightly at 00:37 UTC, encrypted | 30 nights, one a month for a year; photos stay | "Bring back the outside copy" below |

The first two are inside the Supabase project: deleting the project deletes them too.

The outside copy is `.github/workflows/nightly-copy.yml`. Each night it brings the database copy back on a throwaway machine and compares every table before sending it. GitHub emails when a night fails. The admin app's System status page turns red under "Hourly jobs" when a night fails or no night has reported for 30 hours, since GitHub can skip a night. The run's log says what stopped it, by name when a key is wrong. It needs a `backup` environment in the GitHub repo settings, limited to `main`, with four secrets: `BACKUP_DATABASE_URL` (Supabase, Connect, Session pooler), `BACKUP_SUPABASE_KEY` (its own secret key), `BACKUP_R2_ACCESS_KEY_ID` and `BACKUP_R2_SECRET_ACCESS_KEY` (Cloudflare, read and write on the `fermi-backup` bucket only).

The bucket blocks deleting or replacing any copy for 30 days, removes nightly copies after 31 days and monthly ones after a year.

The key that opens the copies is not in GitHub or Cloudflare. Ali holds it. Without it no copy can be opened.

### Bring back the outside copy

Always into a new, empty Supabase project, never over the live one: the script refuses the live project and any project that holds data. `scripts/backup/test-bring-back.sh` does the whole round on Supabase's own servers in Docker, also on every PR that touches it.

1. Download `db/daily/<night>.tar.age` and the whole `files/` folder from R2, on a private computer. Open the first: `age -d -i key.txt <night>.tar.age | tar -xf -`. That gives a `db` folder.
2. Set `TARGET_DB_URL` (new project, Connect, Session pooler, signs in the password written as codes), `TARGET_SUPABASE_URL` and `TARGET_KEY` (a secret key of the new project). Then, with the Postgres 17 tools:

   ```
   scripts/backup/bring-back.sh db files key.txt
   ```

   It puts back the database, logins, access rights, Vault secrets, live-update rules, photos and files, and checks each against the copy. It ends with an error and a list if anything is missing.

   To practise on your own machine instead: `GOTRUE_VERSION=<newest> STORAGE_VERSION=<newest> packages/e2e/stack/up.sh empty` gives an empty Supabase in Docker. The versions the tests use are older than live and miss some of its tables. Last done with a real copy on 25 December 2026: all 388 tables came back.
3. By hand: sign-in settings, edge functions with their secrets, and the new project's address and keys in Vercel. Everyone signs in again with their old password. Shop copies in `vault_backups` are not in the outside copy.
4. Check the addresses the database itself calls (`chat_push_config`): they still point at the old project.
5. Last, start the timed jobs: `psql "$TARGET_DB_URL" -f db/timed-jobs.sql`. They message customers, so never on a practice project.

## Edge functions

`supabase/functions` holds the phone and computer alerts (`send-order-push`, `send-app-alert`, `send-staff-push`). They do not deploy with a merge: deploy each one to Supabase after merging, with JWT checking off (they check their own secret).

## WhatsApp messages stop

1. Staff console, WhatsApp: are sends failing, and with which answer?
2. Interakt answers "wallet" or 403: the account, not our code.
3. Off switch: Vercel setting `INTERAKT_SENDER_TENANT_IDS` lists the shops allowed to send on the shared number.
4. Interakt must call `https://app.usefermi.com/api/webhooks/interakt/<the shop's tenant id>`. The address without the id refuses Interakt's signature (401).
