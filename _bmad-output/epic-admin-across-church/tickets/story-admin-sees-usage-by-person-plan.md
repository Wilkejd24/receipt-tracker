---
title: 'Admin sees usage by person'
type: feature
ticket: '1'
created: '2026-12-11'
status: done
baseline_revision: 'b25078e258801fcfff36e139dd4d93d1fdfb7500'
route: oneshot
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
followup_review_recommended: false
context: [AGENTS.md, src/db/schema.ts, src/lib/api.ts, src/lib/org.ts, src/lib/mileage.ts, src/lib/settings-hub.ts, src/lib/date-presets.ts, src/lib/money.ts]
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Traces:** AC-1, AC-4, INV-1, INV-2, INV-3, INV-4

**Problem:** Admins cannot see how anyone else uses the app; every query is scoped to its owner.

**Approach:** A read-only Usage page and API for admins, backed by grouped queries in `src/lib/usage.ts`, a Settings row, and the AGENTS.md exception. No migration.

</intent-contract>

## Implementation Notes

Oneshot: about 250 lines across a new lib, route, page, client select and test, with no design ambiguity. Implemented in the main session.

- `src/lib/usage.ts`: org-scoped (joins `users`, filters on the admin's `orgId`) grouped queries for receipts, waiting, hand-in, last created; trips in period summed with `summarizeTrips` and the org's rates by date.
- `src/lib/usage-periods.ts`: client-safe period list so the client select does not import the DB.
- `src/app/api/usage/route.ts` (`denyUnlessAdmin`), `src/app/(app)/settings/usage/page.tsx` (redirects non-admins), `src/components/UsagePeriod.tsx`.
- Settings hub: "Usage" row after People & invites; icon in `SettingsRow.tsx`. AGENTS.md exception added.
- `next lint` fails inside this nested worktree because the parent checkout's `.eslintrc.json` cascades; lint run as `eslint --no-eslintrc -c .eslintrc.json src tests` passes.

## Review Triage Log

### 2026-12-11 — Review pass
- verdicts: 0 findings — no subagent tool was available, so the quick lens was done as a self-review of the diff against the ACs.
- findings: none

## Verification

**Commands:**
- `npm test && npm run typecheck && npm run lint` -- expected: pass
- `npm run db:generate` -- expected: no schema changes

## Auto Run Result

Status: done
- Summary: Admin Usage page and API, Settings row, AGENTS.md rule.
- Verification: 293 tests, typecheck, lint (via worktree-only config) and db:generate (nothing to migrate) all pass.
- Follow-up review recommendation: false
