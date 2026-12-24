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
| Each shop's orders, customers, products, categories, expenses | `vault_backups` storage bucket, nightly at 00:00 UTC | newest 14 per shop | The merchant app, Data Vault page |
| Uploaded photos and files | not backed up | - | - |

Both backups are inside the same Supabase project. There is no copy anywhere else.

## Edge functions

`supabase/functions` holds the phone and computer alerts (`send-order-push`, `send-app-alert`, `send-staff-push`). They do not deploy with a merge: deploy each one to Supabase after merging, with JWT checking off (they check their own secret).

## WhatsApp messages stop

1. Staff console, WhatsApp: are sends failing, and with which answer?
2. Interakt answers "wallet" or 403: the account, not our code.
3. Off switch: Vercel setting `INTERAKT_SENDER_TENANT_IDS` lists the shops allowed to send on the shared number.
4. Interakt must call `https://app.usefermi.com/api/webhooks/interakt`.
