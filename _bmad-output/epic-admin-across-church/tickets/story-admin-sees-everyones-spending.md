---
id: 2
type: story
title: "Admin sees everyone's spending"
parent: epic-admin-across-church
covers: [AC-2, AC-3]
invariants: [INV-1, INV-2, INV-3, INV-4]
context: [AGENTS.md, "src/app/(app)/spending/page.tsx", src/components/SpendingView.tsx, src/lib/spending.ts, src/lib/spending-core.ts, src/lib/expense-query.ts, src/lib/filters.ts, src/lib/api.ts, src/db/schema.ts, tests]
after: []
refined: false
hitl: false
risk: medium
---

# Admin sees everyone's spending

## Description

Admins get a Mine / Everyone switch on the Spending tab. Mine is today's page, unchanged. Everyone totals every saved receipt in the organization by account line, with the same pie, period choices and line breakdown. The spending query takes a scope so a later Manager role can be limited to a list of accounts without reworking this page.

## Requirements

Scope (AC-3):

- **AC-3 — Scope type:** `getSpending` shall take a scope: `{ kind: "user", userId }`, `{ kind: "org", orgId }` or `{ kind: "org", orgId, accountNumbers: string[] }`.
- **AC-3 — Account filter:** WHEN the scope has `accountNumbers`, the result shall include only allocations to those account numbers, totalled per line as today. Only the user and org kinds are reachable from the UI in this story; the account-list kind has unit tests.
- **AC-3 — Existing callers:** Every existing caller of `queryExpenses` and `buildWhere` shall keep its per-user behaviour unchanged.
- **AC-3 — Drafts:** Every scope shall leave out drafts, as today.

Switch and page (AC-2):

- **AC-2 — Switch:** WHILE the person is an admin, the Spending page shall show a two-option switch, Mine and Everyone, above the period choices; staff shall see no switch.
- **AC-2 — URL:** The choice shall be kept in the URL (`?who=everyone`) alongside the period, so it survives reload and back.
- **AC-2 — Default:** The page shall open on Mine.
- **AC-2 — Staff guard:** IF a non-admin requests `who=everyone`, THEN the page shall show Mine.
- **AC-2 — Organization scope:** Everyone shall total only expenses whose owner's `orgId` equals the admin's `currentUser().orgId` (INV-1).
- **AC-2 — Same view:** Everyone shall show the total, receipt count, pie and account lines exactly as Mine does.

Receipt rows in Everyone:

- **AC-2 — Who:** In Everyone, each receipt row under an account line shall show the person's display name beside the vendor and date.
- **AC-2 — No dead links:** In Everyone, a receipt row that belongs to someone else shall not link to `/expenses/[id]` (that page is owner-only); the admin's own receipts may keep their link.
- **AC-2 — Heading:** In Everyone, the page shall read "Everyone at {organization name}" under the title.

## Notes

- Add an org-scoped variant beside `queryExpenses` rather than changing `buildWhere`'s first argument; join `users` on `expenses.userId` and filter `users.orgId`.
- Put the person's display name on `SpendItem` as an optional field; `aggregateSpending` stays pure.
- Merge after story 1 so the `AGENTS.md` rule is already on main.

## Verify

As an admin at 390px, switch Spending to Everyone for This year: the total equals the sum of each person's Mine total, rows show names, and tapping another person's receipt does nothing. As staff, `?who=everyone` shows Mine. Unit-test the account-list scope with a split receipt across an included and an excluded account.
