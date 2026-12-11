---
id: 1
type: story
title: "Admin sees usage by person"
parent: epic-admin-across-church
covers: [AC-1, AC-4]
invariants: [INV-1, INV-2, INV-3, INV-4]
context: [AGENTS.md, src/db/schema.ts, src/lib/api.ts, src/lib/org.ts, src/lib/expense-query.ts, src/lib/filters.ts, src/lib/totals.ts, src/lib/mileage.ts, src/lib/settings-hub.ts, src/lib/date-presets.ts, src/lib/money.ts, "src/app/(app)/settings/page.tsx", "src/app/(app)/settings/organization/page.tsx", src/middleware.ts]
after: []
refined: false
hitl: false
risk: medium
---

# Admin sees usage by person

## Description

An admin opens Settings → Church admin → Usage and sees one row per person in the organization: how many receipts they saved in the period and for how much, what is still waiting to be handed in, when they last handed in, their mileage, and when they were last active. It is read-only. This story also records in `AGENTS.md` that admins may read their organization's totals.

## Requirements

Page and access:

- **AC-1 — Settings row:** WHILE the person is an admin, the Settings hub shall show a "Usage" row in Church admin, after "People & invites", linking to `/settings/usage`.
- **AC-1 — Admin only:** IF a non-admin opens `/settings/usage`, THEN the app shall redirect to `/settings`; the usage API shall answer 403.
- **AC-1 — Organization scope:** The page shall list only people whose `orgId` equals the admin's `currentUser().orgId` (INV-1).
- **AC-1 — Period:** The page shall offer This month, Last month, This year and Last year in one dropdown, defaulting to This month, using `datePreset`.

Each person's row:

- **AC-1 — Who:** The row shall show the display name (else name, else email) and "Admin" for admins; a disabled person shall show "Disabled" and stay listed only if they have activity in the period.
- **AC-1 — Receipts:** The row shall show the count and dollar total of saved (non-draft) receipts dated in the period.
- **AC-1 — Waiting:** The row shall show the count and dollar total of receipts with status unsubmitted, whatever their date, and how many of those have no account.
- **AC-1 — Last hand-in:** The row shall show the most recent `submittedAt` date, or "Never".
- **AC-1 — Mileage:** The row shall show trips, miles and mileage dollars in the period, figured with the same rate rules as the Mileage tab.
- **AC-1 — Last active:** The row shall show the latest `createdAt` across that person's receipts (drafts included) and trips, or "No activity" (INV-3, no login tracking).
- **AC-1 — Money:** Every amount shall be integer cents formatted with `src/lib/money.ts`.

Order and states:

- **AC-1 — Order:** Rows shall sort by waiting dollars, highest first, then by name.
- **AC-1 — Totals:** Above the list, a summary card shall show the organization's receipts total, waiting total and mileage total for the period.
- **AC-1 — Read-only:** Rows shall not link to another person's receipts or trips.
- **AC-1 — Empty:** IF nobody has activity in the period, THEN the page shall still list everyone with zeros and show "No receipts or trips in this period."

Rule:

- **AC-4 — AGENTS.md:** The conventions section of `AGENTS.md` shall add: admins may read their own organization's totals and lists (Usage page, Spending Everyone) read-only, scoped by `currentUser().orgId`; editing stays owner-only.

## Notes

- Put the queries in a new `src/lib/usage.ts` (business logic stays out of routes), one grouped query per measure rather than one query per person.
- No migration (INV-3).

## Verify

As an admin at 390px, open Settings → Usage, switch to Last month, and check one person's row against their own Expenses and Mileage tabs. As staff, confirm there is no Usage row and `/settings/usage` redirects. With a second organization seeded, confirm its people never appear.
