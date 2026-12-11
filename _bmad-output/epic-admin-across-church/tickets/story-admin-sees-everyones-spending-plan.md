---
title: "Admin sees everyone's spending"
type: feature
ticket: 2
created: '2026-12-11'
status: built
baseline_revision: 'b25078e258801fcfff36e139dd4d93d1fdfb7500'
route: oneshot
route_source: auto
risk: medium
review: none
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
followup_review_recommended: false
context: [AGENTS.md, "src/app/(app)/spending/page.tsx", src/components/SpendingView.tsx, src/lib/spending.ts, src/lib/spending-core.ts, src/lib/expense-query.ts, src/lib/filters.ts, src/lib/api.ts, src/db/schema.ts, tests]
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Traces:** AC-2, AC-3, INV-1, INV-2, INV-3, INV-4

**Problem:** Spending is per-person only; admins cannot see church-wide totals, and the query has no scope for a later Manager role.

**Approach:** `getSpending` takes a scope (user / org / org+accountNumbers); an org-scoped query joins `users` on `orgId`; the page shows a Mine/Everyone switch to admins, and Everyone rows show names and link only to the admin's own receipts. See the story file for the full requirements.

</intent-contract>

## Implementation Notes

Oneshot: the change is one cohesive slice (query, page, view, tests) on a single story and the host exposes no subagent tool, so it is built directly. Name shown is `users.name`, falling back to email.

## Plan Change Log

## Review Triage Log

### 2026-12-11 - Review pass
- verdicts: 0 findings. No review subagent was available in this host, so the diff was self-reviewed against AC-2, AC-3 and INV-1..4 only.

## Verification

**Commands:**
- `npm test && npm run typecheck && npm run lint` -- expected: all pass
- `npm run db:generate` -- expected: nothing generated (INV-3)

## Auto Run Result

Status: built

- Summary: `getSpending` takes a scope (user, org, org plus account numbers). New `queryOrgExpenses` joins `users` on `orgId`; `buildWhere` and `queryExpenses` behave as before. Spending page shows a Mine / Everyone switch to admins (`?who=everyone`), staff requests fall back to Mine, Everyone shows "Everyone at {org}", owner names on rows, and no link on other people's receipts.
- Files: `src/lib/spending.ts`, `src/lib/expense-query.ts`, `src/lib/spending-core.ts`, `src/app/(app)/spending/page.tsx`, `src/components/SpendingView.tsx`, `tests/spending.test.ts`, `tests/spending-scope.test.ts` (new).
- Review: no independent review ran (no subagent tool); 0 patches, 0 deferred. Follow-up review recommended: false.
- Verification: `npm test` 291 passed; `npm run typecheck` clean; lint clean via eslint with the repo config (`next lint` itself cannot load the config from this nested worktree); `npm run db:generate` produced no change.
- Residual risks: the Mine / Everyone UI was not exercised in a browser.
