# Docs: what is current

Most of this folder is history. A file that opens with "kept for history" says what was true, or planned, on its date. Do not act on its verdicts, scores or steps.

## Current

| File | Read it when |
|---|---|
| [RUNBOOK.md](RUNBOOK.md) | something is broken, a deploy must be undone, or a backup is needed |
| [../CLAUDE.md](../CLAUDE.md) | before writing code here |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | how a change reaches production |
| [../packages/e2e/README.md](../packages/e2e/README.md) | a browser test or page picture fails |
| [../apps/android/README.md](../apps/android/README.md) | building the Android app |
| [../packages/supabase/live-history/README.md](../packages/supabase/live-history/README.md) | a migration is live but not in `migrations/` |

## Handoffs, kept as written

- [IRAQ_LOCATIONS_HANDOFF.md](IRAQ_LOCATIONS_HANDOFF.md): the Iraq places database. Its facts about the data are useful; its status is from 10 October 2026.
- [audits/WEB_HANDOFF.md](audits/WEB_HANDOFF.md): the state of the audit work on 19 October 2026. That work has been on `main` since.

## Open question

- [audits/ORDER_DATE_SHIFT_HISTORICAL_ROWS.md](audits/ORDER_DATE_SHIFT_HISTORICAL_ROWS.md): old orders whose date was moved. Recorded in September 2026 as a decision to make, and not checked again since.

## History

- `audits/`: audits from April to October 2026, with their prompts and ledgers. This includes the "NO-GO" of May 2026, which was about the app before launch work began.
- `superpowers/specs/`: designs. Comments in code and migrations point here for the reason something was built the way it was, so the files stay where they are.
- `superpowers/plans/`, `plans/`: step-by-step build plans.
- `superpowers/mockups/`, `archive/store-mockups-stitch/`: old drawings of screens. No app uses them.
- [WHATSAPP_CUTOVER_RUNBOOK.md](WHATSAPP_CUTOVER_RUNBOOK.md) and the rest of `archive/`: moves that are finished.

## Adding a doc

Add it to the table above only if it must stay true, and update it with the code. When a doc stops being true, put the "kept for history" line on top, as the other files here have.
