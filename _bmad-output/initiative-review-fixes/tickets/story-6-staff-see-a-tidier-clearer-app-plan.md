---
title: 'Staff see a tidier, clearer app (remaining parts of story 6)'
type: feature
ticket: '6'
created: '2026-12-10'
status: built
baseline_revision: 'f008e8a1d4521927b811b853c36c3a1e1f4a5960'
route: full
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/ux-audit-receipt-tracker/ux-audit-receipt-tracker.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** CAP-5, INV-2, INV-4

**Problem:** Story 6 bundles UX slices S2 to S7. Only S4 (waiting receipts on Expenses) is built, in `plan-receipts-waiting-for-review-show-everywhere`. The rest is open: admins get no setup guidance, Home leads with "Awaiting reimbursement", rows show ISO dates and a name that repeats the total, the trip sheet's location-off box pushes From/To down, and the polish findings (VC-3, VC-4, AX-1, UX-5, UX-6, UX-7, RC-1, RC-2) remain.

**Approach:** Build in this order: S3 setup checklist, S2 Home tiles, S5 dates and names, S7 trip sheet, S6 polish. Three of them edit Home, so do them in sequence. Keep each change small and reuse existing components and classes.

**Always:** INV-2 (scope by `userId`; accounts and rates through `orgIdOf`), INV-4 (money is integer cents via `src/lib/money.ts`). Schema stays untouched (INV-1).

**Never:** Change the reimbursable default. Change the draft list or its 30-day window. Add a skip link (AX-2 is not in scope). Rewrite stored expense names.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| CAP-5 | Fresh install, admin on Home | No accounts, no rate, no other member or invite, never backed up | "Finish setting up" card lists 4 items, none ticked | No error expected |
| CAP-5 | Items completed | Chart imported, rate saved, invite or second member exists, backup recorded | Each ticks from real data; at 4 of 4 the card is gone | No error expected |
| CAP-5 | Non-admin on Home | Role `user` | No checklist | No error expected |
| INV-4 | Card-only user | Expenses all `reimbursable: false` | Home shows one tile, "Not yet submitted", with count and total in cents | No error expected |
| INV-4 | Reimbursable present | At least one reimbursable expense | Second tile "Awaiting reimbursement" appears | No error expected |
| CAP-5 | Old row name | Stored name `Starbucks, $14.27`, total $14.27 | Row title shows `Starbucks`; date reads `Dec 10` | Name without a matching total suffix is shown unchanged |
| CAP-5 | Location denied | Trip sheet, location off | From/To are the first fields; one line "Location off — how to turn it on" sits below them | No error expected |
| CAP-5 | Sole admin | One active admin | No "Make user" button on that admin | Server refusal stays as a backstop |

</frozen-after-approval>

## Code Map

- `src/app/(app)/page.tsx` -- Home; add checklist (admin only) above the tiles; reorder tiles; show the second tile only when reimbursable rows exist. Home already calls `currentUserId()`; use `currentUser()` for the role.
- `src/lib/setup-checklist.ts` (new) -- `setupChecklist(userId)` returns four `{key, label, href, done}` items. Chart: `listAccounts(userId).length > 0`. Rate: `listRates(userId).length > 0`. People: `listMembers(orgId)` has more than one member or any invite. Backup: `getLastBackup(userId) !== null`. Admin-only check is the caller's job.
- `src/components/SetupChecklist.tsx` (new) -- server component, `card` with a `<ul>`, a tick mark or empty circle per item, each linking to `/settings/accounts`, `/settings/mileage`, `/settings/organization`, `/settings`. Renders nothing when all four are done.
- `src/components/DraftList.tsx` -- reference for card style (do not change).
- `src/lib/dates.ts` (new) -- `shortDate("2026-12-10")` gives `Dec 10`, adds `’25` when not the current year, same noon-UTC parsing as `MileageManager.dateParts`. `stripTotalSuffix(name, totalCents)` removes a trailing `, $14.27` that equals the row's total.
- `src/components/ExpenseRow.tsx`, `src/app/(app)/expenses/page.tsx:65` -- title through `stripTotalSuffix`, date through `shortDate`; `src/app/(app)/page.tsx` Recent list gets the same.
- `src/lib/extract.ts:64,137`, `src/lib/expenses.ts:86` -- suggested name becomes vendor only (prompt text, mock value, fallback).
- `src/components/TripSheet.tsx`, `src/components/PlaceField.tsx` -- the "Location is turned off" note comes from `PlaceField`'s `note`; with no geolocation grant it renders above the fields. Find where it is rendered and move one short line below the From/To fields.
- `src/components/AccountsManager.tsx:137` -- native file input; replace with a `btn btn-secondary btn-sm` label wrapping a `sr-only` input, showing the chosen file name.
- `src/components/OrgManager.tsx` -- `<select id="inv-role">` options too long (VC-4); shorten labels ("Use the app", "Also manage accounts, rates and people") and add `text-ellipsis`-free wrapping or `h-auto`. Hide "Make user" when the member is the only active admin (count in client from `members`). Remove the Organization name card (RC-2) and its `rename`, `name`, `setName` state; the Settings subtitle in `src/app/(app)/settings/page.tsx` keeps calling `getOrgName`. Leave `PUT /api/org` as is.
- `src/components/BottomNav.tsx:26` plus `src/app/(app)/page.tsx` tile labels, `.pill` in `src/app/globals.css:61` -- 10px becomes 12px (`text-xs`).
- `src/components/MileageManager.tsx:88,100,104` -- rate notice becomes `<Link href="/settings/mileage">` for admins, "Ask your admin to set it." for others; period chips use `flex-wrap` instead of `overflow-x-auto`.
- `src/components/QuickCapture.tsx` -- "Choose a file or from your library" opens the file picker directly (a second hidden input without `capture`, same `upload`) instead of linking to `/add`.
- `tests/phase6.test.ts` -- existing home for tests on `listDrafts`; add the new unit tests beside it or in a new file.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/setup-checklist.ts`, `src/components/SetupChecklist.tsx`, `src/app/(app)/page.tsx` -- S3 checklist for admins, hidden at 4 of 4 -- guides first-run setup from real data
- [x] `src/app/(app)/page.tsx` -- S2 lead with "Not yet submitted" (count and total cents); show "Awaiting reimbursement" only when reimbursable rows exist -- card users see one tile
- [x] `src/lib/dates.ts`, `ExpenseRow.tsx`, expenses page, Home Recent, `extract.ts`, `expenses.ts` -- S5 short dates, vendor-only names, old names cleaned for display
- [x] `TripSheet.tsx`, `PlaceField.tsx` -- S7 location note moves below From/To as one line
- [x] `AccountsManager.tsx`, `OrgManager.tsx`, `BottomNav.tsx`, `globals.css`, `MileageManager.tsx`, `QuickCapture.tsx`, Settings page -- S6 polish bundle
- [x] Tests -- `setupChecklist` for the four items and the admin-only case; `shortDate` and `stripTotalSuffix`; Home tiles rule (pure helper); vendor-only fallback name

**Acceptance Criteria:**
- CAP-5: WHEN an admin opens Home on a fresh install, the system shall show a 4-item "Finish setting up" card, and WHEN all four are done the card shall not render.
- CAP-5: WHEN a non-admin opens Home, the system shall not show the card.
- INV-4: WHEN every expense is not reimbursable, Home shall show one summary tile with the not-yet-submitted count and total in cents.
- CAP-5: WHEN a row has a date and total, the system shall show it as `Starbucks`, `Dec 10` and `$14.27` with no repeated total in the name.
- CAP-5: WHILE location is denied, the trip sheet shall show From and To first, with the location note as one line below them.
- CAP-5: The bottom nav and tile labels shall use at least 12px text; the invite role select, rate notice and period chips shall show no clipped text at 390px; the sole admin shall not be offered "Make user".

## Implementation Notes

## Plan Change Log

## Review Triage Log

- medium, patched: chart import kept a stale file name after import; now reset.
- medium, patched: location help collapsed for every cause, hiding Try again; collapsed only for denied.
- medium, patched: admin role option could clip at 390px; label shortened.
- low, patched: Spending rows still showed ISO dates and old names; now use the shared helpers.
- low, patched: checklist items tested only together; added per-item test.
- low, deferred: admin-only gate for the checklist is inline in Home and untested (no component test harness).
- low, rejected: note briefly renders inline before the slot mounts; `homeTiles` lives in `dates.ts`; Not yet submitted tile shows $0.00 when all submitted (pre-existing behaviour).

## Design Notes

- Org name (RC-2): the audit allows "default it or remove the field". Removing the card is smaller and needs no migration, so existing "My organization" rows are not edited; the app is single-church, so the field has no use.
- Old names: display-only cleanup, so no data migration and nothing to roll back.
- Tiles helper: keep the "which tiles show" rule as a small pure function so it can be unit-tested without rendering.

## Verification

**Commands:**
- `npm test && npm run typecheck && npm run lint` -- expected: all pass

**Manual checks:**
- At 390px with `EXTRACT_MOCK=1`: fresh install shows the 4-item card; card-only Home shows one tile; a row reads Starbucks · Dec 10 · $14.27; trip sheet with location denied shows From/To first; no clipped text on Settings › People & invites, Mileage, and the bottom nav.
