# Merchant app

What a shop owner and the team use every day. Next.js App Router, Supabase, TanStack Query.

- Start: `pnpm dev:platform` from the repo root, with `env.example` copied to `.env.local`.
- Pages are in `app/`, the shared parts of a page in `components/<area>/`, data hooks in `hooks/`, rules in `lib/`.
- Words: `lib/i18n-ar.ts` and `lib/i18n-en.ts`, always both. A test compares them.
- Scheduled jobs: `vercel.json` lists them, `app/api/cron/` holds them, `lib/job-monitor.ts` reports them.
- `public/sw.js` is written by hand and carries the order alerts. Do not generate it.

Rules: [CLAUDE.md](../../CLAUDE.md). Problems in production: [docs/RUNBOOK.md](../../docs/RUNBOOK.md).
