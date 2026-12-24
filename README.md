# Fermi (scheniders-mono)

Shops in Iraq run their store, orders, delivery, customers, team and money on it.

| App | Folder | Live at | Dev |
|---|---|---|---|
| Merchant app | `apps/platform` | https://app.usefermi.com | `pnpm dev:platform` (:3000) |
| Store (what shoppers see) | `apps/storefront` | `https://<shop>.usefermi.com` | `pnpm dev:storefront` |
| Staff console | `apps/admin` | https://scheniders-mono-admin.vercel.app | `pnpm dev:admin` |
| Android app | `apps/android` | download page in the merchant app | see its README |

Shared code: `packages/ui` (components), `packages/sections` (store sections), `packages/shared` (rules used by more than one app), `packages/supabase` (database types, migrations, email templates, SQL tests). Edge functions are in `supabase/functions`.

## Start

1. Node 24 (`.nvmrc`), then `corepack enable` and `pnpm install`. Never npm or yarn.
2. Copy the example settings: `apps/platform/env.example`, `apps/storefront/.env.example`, `apps/admin/.env.example` to `.env.local` beside each. Use your own Supabase project, never production.
3. `pnpm dev:platform`.

Checks: `pnpm type-check`, `pnpm lint`, `pnpm exec vitest run <path>`.

## Read next

- [CLAUDE.md](CLAUDE.md): the rules of the codebase.
- [CONTRIBUTING.md](CONTRIBUTING.md): how a change reaches production.
- [docs/RUNBOOK.md](docs/RUNBOOK.md): something is broken, how to roll back, backups.
