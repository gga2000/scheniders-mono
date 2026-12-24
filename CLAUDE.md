# Project: scheniders-mono

Multi-tenant e-commerce SaaS for the **Iraq** market. Turborepo monorepo, pnpm workspaces.

## ⚠️ First, always: check your skills

**Many skills are installed.** At the start of **every** new task or feature — and **every time you pivot** from one task/feature to another, whether in a fresh chat or the same one — STOP and scan the full available-skills list (in the system context) before doing anything else.

- Read the skill names/descriptions thoughtfully and ask: "does one of these fit what I'm about to do?"
- If a skill plausibly applies, use it (invoke via the Skill tool / `/name`) instead of working ad-hoc — skills encode best practices.
- When several could apply, pick the most specific. When unsure, mention the candidate skill to the user.
- This is a hard habit, not a suggestion: treat "did I check skills?" as the first step of any task.

See also [Use these skills](#use-these-skills-dont-reinvent) for the coding/DB/UI skills that map to common work here.

## Stack & architecture

- **Apps** (`apps/*`):
  - `@scheniders/platform` — primary merchant/admin SaaS app (Next.js 16 App Router, port 3000). Most work happens here.
  - `@scheniders/storefront` — customer-facing store.
  - `@scheniders/admin` — internal admin app.
- **Packages** (`packages/*`):
  - `ui` — shared React components (Radix + shadcn-style). Check here before building UI.
  - `sections` — store-builder sections.
  - `shared` — cross-app utilities (governorates, health rules, merchant codes, preview tokens…).
  - `supabase` — DB types, migrations, RLS/RBAC policies.
- **Core stack:** Next.js 16 + React 19, Supabase (SSR + RLS), TanStack Query, Zustand, Tailwind v4, Zod v4, Sentry, Upstash QStash, Storybook, Playwright + Vitest.
- **Ignore at app roots:** loose scratch files (`check-*.mjs`, `*.py`, `*.txt`, `tmp/`, `output/`, `*_plan.md`, ad-hoc `*.md` notes) are local scratch, **not source of truth**. Don't anchor on them.

## Commands (run from repo root)

- `pnpm dev:platform` — main app on :3000 (also `dev:storefront`, `dev:admin`).
- `pnpm lint` / `pnpm type-check` — turbo across the workspace.
- `pnpm test:e2e` — Playwright (platform).
- `pnpm exec vitest run <path>` — unit tests (covers `packages/shared`, storefront, platform).
- `pnpm generate-types` — regenerate Supabase TS types.
- Package manager is **pnpm** (pinned via the `packageManager` field, Corepack-managed). Never npm/yarn — only `pnpm-lock.yaml` is committed. Run `corepack enable` once so the pinned pnpm is used.

## Engineering principles

- **Fix the root cause. Never ship a workaround.** No swallowed `try/catch`, hardcoded values, sleep/retry hacks, or "temporary" patches.
- Banned unless explicitly justified in a comment: `any`, `@ts-ignore`, `eslint-disable`, non-null `!` used to silence the compiler, `// TODO fix later`.
- If a correct fix needs a larger change, say so and propose it — don't hide the problem behind a hack.
- Type external boundaries (API input, webhooks, env) with Zod and infer the types. `strict` is on for a reason.

## Done means verified

- `pnpm type-check` and `pnpm lint` pass — both are the CI gate.
- Run the relevant tests (`npx vitest run <path>` / Playwright). CI runs `test` only for affected packages (`turbo ... --affected`), so run the relevant ones locally before pushing.
- DB changes: confirm RLS + tenant scoping before declaring done.
- No "should work." Verify the actual behavior.

## File hygiene

- New code goes in the correct app/package — never in an app root.
- No one-off scratch in committed dirs (`check-*.mjs`, `*.py`, loose `*_plan.md`). Use a gitignored `tmp/` and delete when done.
- Prefer editing an existing file over creating a new one. One component per file; colocate.
- Delete dead code — don't comment it out.
- Reuse `packages/ui` and `packages/shared` before adding a dependency or writing a util.

## Security defaults (multi-tenant)

- Every query is tenant-scoped. Never trust a client-supplied tenant id.
- The service-role key is server-only. `NEXT_PUBLIC_*` ships to the browser — never put secrets there.
- All new tables ship with RLS enabled from day one.

## Conventions

- **LTR only.** Set `<html lang>`, never `<html dir>` — the app stays LTR in every locale, including Arabic.
  - Exception: printed documents (shipping labels, invoices and other print-only HTML that is never part of the app UI) may set `dir="rtl"` for Arabic print layout; the never-`<html dir>` rule applies to app pages.
- **Iraq market:** currency is **IQD**; there is **no tax/VAT** — skip all tax logic.
- Don't propose or build keyboard shortcuts or keyboard-a11y sweeps unless explicitly asked.

## Use these skills (don't reinvent)

- React/Next.js work → `next-best-practices`, `vercel-react-best-practices`, `vercel-composition-patterns`.
- DB / SQL / migrations → `supabase-postgres-best-practices`.
- UI / new screens → `frontend-design` (or `impeccable`), `web-design-guidelines`.
- Debugging a failure → `systematic-debugging` before proposing a fix.
- Before declaring done → `verification-before-completion`.

## Supabase & migrations

- **Two projects exist — do not confuse them.** This repo targets **NEW** `sduvpgqwhxragxtxztur` (wired in `.mcp.json`). The **OLD** project `ibfdugifekivquwprqjc` lives in a separate codebase and is being migrated away from.
- Migrations live in `packages/supabase/migrations/`, named `YYYYMMDDHHMMSS_description.sql`. Match that timestamp-prefix convention.
- Everything must be **RLS + tenant-scoped** from creation.
- Drafted migrations are applied without asking for confirmation (only stop for self-documented prerequisites or truly destructive ops).

## Knowledge Graph RAG (graphify-out)

A code map of this repo (graphify, code only, no AI) lives in `graphify-out/`. Use it for discovery before broad Glob/Grep sweeps.

**Where it comes from:** `graphify-out/` is gitignored. In Claude Code cloud sessions the SessionStart hook ([.claude/hooks/session-start.sh](.claude/hooks/session-start.sh)) builds it in the background in about 80 s, and skips the build when the map already matches HEAD. The map is ready when `graphify-out/.built-head` exists (it holds the commit it was built from); until then, or if `graphify-out/build.log` shows an error, use plain search. Locally, build it with `pip install "graphifyy[sql]==0.9.123" && python3 .claude/hooks/build-code-map.py`.

**What it covers:** every tracked code file (`.ts`, `.tsx`, `.sql`, configs): about 33k nodes and 100k edges in about 1,000 groups. Nodes are files and symbols; edges are imports, calls and references. On top of graphify, the build script adds database links: one node per table (`table: orders`) and per database function (`db function: create_order_atomic()`), linked to the code that calls `.from('…')` / `.rpc('…')` and to every SQL file that defines or changes it. Not covered: docs, images, test bodies (tests show up only as files), and tables reached by a name built at runtime.

**When to use it:**
- Where a concept lives ("where is lead conversion handled?")
- Which code touches a table or database function (tenant isolation and data checks)
- What a change can break (callers of a function, importers of a file)
- All files in one area before editing it

**How to query it (prefer the CLI to reading graph.json, which is about 45 MB):**
- `graphify query "abandoned cart recovery"`: the nodes around a topic.
- `graphify affected "table: customer_metadata"`: code that uses a table, and what calls that code.
- `graphify explain "apps/platform/lib/order-service.ts::createOrderForTenant()"`: one node and its links, with file:line (use `path::symbol` when a name exists in several files).
- `graphify path "A" "B"`: shortest path between two nodes.
- `graphify-out/GRAPH_REPORT.md`: built-at header, group list, hubs and import cycles. Read only the section you need (`grep -n '^## '`).

**Freshness:** a cloud map matches the commit in `.built-head`; work done since then is not in it. Always trust live code over the map, and open the file before acting on a result.

## Docs & CI

- [docs/README.md](docs/README.md) says which docs are current. Everything in `docs/audits/`, `docs/plans/` and `docs/superpowers/` is history: do not act on its verdicts, scores or steps.
- CI (`.github/workflows/ci.yml`) on a PR: type-check, lint and tests of what changed, every guard test, the staff console suite and the database tests. After the merge, on `main`: the full suite, the three builds and the bundle budget. A PR does not build, so run `next build` locally after changing imports between server and browser code.
- Rollback, backups and what to do when something breaks: [docs/RUNBOOK.md](docs/RUNBOOK.md).
