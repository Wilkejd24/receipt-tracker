---
type: epic
title: "Admins see usage and spending across the church"
okrs: []
invariants: [INV-1, INV-2, INV-3, INV-4]
sources:
  - "Party mode session with Justin, 2026-12-11 (_bmad-output/party-mode/memories/installed/memory.md)"
companions: []
after: []
refined: false
risk: medium
---

# Admins see usage and spending across the church

## Description

Today every query is scoped to the person who owns the data, so an admin cannot see how anyone else is using the app or what the church is spending as a whole. This epic gives admins two read-only views across their organization: a usage page with one row per person, and an Everyone view on the Spending tab. It also builds the spending scope so a later Manager role can see only its own department's accounts without reworking the Spending page.

## Outcome

An admin opens one page and knows who is behind on handing in, and opens Spending to see what the whole church has spent by account line, without asking anyone.

## OKRs

None set. The `Done when` checks stand in for a measure.

## Decisions (owner, 2026-12-11)

- **D1 — Dollars are visible to admins.** Admins see each person's dollar totals, not only counts. The team is small and the person who reviews receipts already sees every dollar, so no notice to staff is added.
- **D2 — Read-only, organization-wide.** Admins read totals and lists for their own organization. They never edit another person's receipts or trips from these views.
- **D3 — Departments are hand-picked.** Departments do not map cleanly onto the chart of accounts (some do, such as Youth, Kids and Adult Discipleship; many do not). A future manager's department is a list an admin assigns, not something derived from the chart. Out of scope here; see Later.

## Invariants

- **INV-1 — Organization scope:** Every cross-person query shall filter by the admin's `orgId` from `currentUser()`, never by `orgIdOf()` fallback, so two organizations on one server never see each other.
- **INV-2 — Admin only:** Every cross-person route and page shall call `denyUnlessAdmin()` (routes) or redirect non-admins (pages); staff never see a switch, row or link that leads to another person's data.
- **INV-3 — No schema change:** This epic shall add no migration. "Last active" is derived from existing rows.
- **INV-4 — Readable and tappable:** Every new or changed control shall keep text at 12px or larger and touch targets at 44px or larger.

## Requirements

- **AC-1 — Usage by person:** The app shall give admins a Usage page listing every person in the organization with their receipts, money waiting to hand in, last hand-in, mileage and last activity for a chosen period.
- **AC-2 — Spending for everyone:** WHILE the person is an admin, the Spending tab shall offer Mine and Everyone; Everyone shall total every person's saved receipts in the organization by account line.
- **AC-3 — Scope ready for managers:** The spending query shall take a scope (one person, the organization, or the organization limited to a list of accounts) so a later Manager role adds only a role check and an account list.
- **AC-4 — Rule recorded:** `AGENTS.md` shall state the exception to owner scoping: admins may read their organization's totals and lists, read-only.

## Story Coverage Matrix

| Story | Slice | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** | Admin Usage page, Settings row, `AGENTS.md` rule | AC-1, AC-4 | INV-1, INV-2, INV-3, INV-4 |
| **2** | Spending Mine / Everyone, scoped `getSpending` | AC-2, AC-3 | INV-1, INV-2, INV-3, INV-4 |

The stories touch different files and can be built in parallel. Merge story 1 first: it carries the `AGENTS.md` rule that story 2 relies on.

## Done when

- As an admin on a 390px phone, open Settings → Usage, switch to Last month, and see a row for every person with receipts, dollars, waiting, last hand-in, mileage and last active.
- As an admin, switch Spending to Everyone and see the church's total and account lines; the per-receipt rows show who it belongs to and do not link to a page the admin can't open.
- As staff, see no Usage row in Settings, no Mine / Everyone switch on Spending, and get 403 from the usage and spending APIs with an org-wide scope.
- With two organizations seeded, neither admin sees the other's people or dollars.
- `npm test && npm run typecheck && npm run lint` pass, and `npm run db:generate` produces nothing new.

## Boundaries

- Non-goal: editing, handing in or deleting another person's receipts or trips.
- Non-goal: a notice to staff that admins can see their totals (D1).
- Non-goal: login tracking or a `lastSeenAt` column (INV-3).
- Non-goal: the Manager role (Later).
- Touch point: `buildWhere` / `queryExpenses` in `src/lib/filters.ts` and `src/lib/expense-query.ts` keep their per-user behaviour for every existing caller.

## Later: Managers see their department (separate epic, not planned)

- A third role, `manager`, next to `user` and `admin`.
- An admin assigns each manager a department: a hand-picked list of account numbers (D3). Possibly a list of people as well; undecided whether a department is accounts, people or both.
- The manager sees Spending scoped to `{ org, accounts }` (AC-3), totals and receipt lines for those accounts only, read-only.
- Needs: role check in every route that today calls `denyUnlessAdmin()`, an assignment screen under Settings → Church admin, and an architecture review before any code.
