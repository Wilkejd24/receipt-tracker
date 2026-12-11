---
id: 3
type: story
title: "Staff see a calmer Mileage tab with visible trip actions"
parent: epic-settings-mileage
covers: [SM-5, SM-6]
invariants: [INV-4]
context: [src/app/(app)/mileage/page.tsx, src/components/SwipeRow.tsx, src/lib/money.ts, _bmad-output/ux-settings-mileage/EXPERIENCE.md, src/components/MileageManager.tsx, src/components/TripSheet.tsx, src/app/api/settings/route.ts]
after: [1]
refined: false
hitl: false
risk: low
---

# Staff see a calmer Mileage tab with visible trip actions

## Description

The Mileage tab drops its duplicate button, puts the period in one dropdown with the report beside the total, and shows each trip's route and dollars. Tapping a trip opens story 1's trip sheet with Repeat today and Delete, and admins see a one-line rate check that opens story 2's Mileage rate page.

## Requirements

Tab layout (mockup 04, [Component Patterns](../../ux-settings-mileage/EXPERIENCE.md#component-patterns)):

- **SM-5 — No duplicate button:** The Mileage tab shall show no Log a trip button while trips exist.
- **SM-5 — Period dropdown:** The summary card shall offer This month, Last month, This year, Last year, All and Custom dates in one dropdown.
- **SM-5 — Total line:** The summary card shall show the period's dollars, miles, trip count and date range.
- **SM-5 — Report sheet:** WHEN a person taps Make report, the app shall open a sheet with PDF, Excel, CSV and Email for the period.
- **SM-5 — Email unavailable:** IF no report email is set, THEN the report sheet shall link to Send reports to in Settings.
- **SM-5 — Trip row:** Each trip row shall show the date box, the route or else the purpose, the purpose and round trip, miles, and dollars.
- **SM-5 — Unrated row:** IF no rate covers a trip's date, THEN its row shall show "No rate" in place of dollars.

Rate lines ([State Patterns](../../ux-settings-mileage/EXPERIENCE.md#state-patterns), Flow 4 in [Key Flows](../../ux-settings-mileage/EXPERIENCE.md#key-flows)):

- **SM-5 — Rate check for admins:** WHILE an admin's rate check is due, the tab shall show one amber line "Is $X still the IRS rate? Check".
- **SM-5 — Rate check link:** WHEN an admin taps Check, the app shall open the Mileage rate page.
- **SM-5 — No rate check for staff:** WHILE the person is not an admin, the tab shall not show the rate check line.
- **SM-5 — No rate set:** IF no rate exists, THEN the tab shall show one line with "Set rate" for admins and "Ask your admin" for staff.

States:

- **SM-5 — Cold load:** WHILE the first response is pending, the tab shall show the summary card and 4 skeleton rows.
- **SM-5 — Empty period:** IF the period has no trips, THEN the tab shall show "No trips in this period." with a Log a trip button.
- **SM-5 — No trips ever:** IF the person has no trips, THEN the tab shall show the first-trip message and a Log a trip button.
- **SM-5 — First-trip message:** The first-trip message shall read "Log your first trip. Your usual routes will show up here."

Trip actions (mockup 09, [Interaction Primitives](../../ux-settings-mileage/EXPERIENCE.md#interaction-primitives)):

- **SM-6 — Tap opens sheet:** WHEN a person taps a trip row, the app shall open the trip sheet in edit mode with that trip's values.
- **SM-6 — Repeat today:** WHEN a person taps Repeat today, the app shall save a copy of the trip dated today.
- **SM-6 — Delete:** WHEN a person taps Delete trip and confirms, the app shall delete the trip.
- **SM-6 — No floating link:** The app shall not show the floating "Remove this trip" link.
- **SM-6 — Swipe kept:** The trip row shall keep its swipe actions as shortcuts.
- **SM-6 — Action error:** IF Repeat today or Delete fails, THEN the sheet shall show the error and keep the trip unchanged.

## Invariants & Boundaries

- Binding invariants: `INV-4` (readable and tappable)
- Must not change: the mileage report contents and export formats; the `GET /api/settings` contract (story 2 owns it); how dollars are figured (integer cents through `src/lib/money.ts`).
- Out: place search and new-trip defaults (story 1); the Mileage rate page (story 2).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| SM-5 layout | Staff with 4 trips this month | No Log a trip button; dropdown "This month"; rows show route and dollars | Playwright at 390px |
| SM-5 period | Choose Last month | Total, count and rows change to last month | Playwright |
| SM-5 report | Tap Make report, then PDF | PDF opens for the chosen period | Playwright |
| SM-5 rate check | Rate check due; admin, then staff | Admin sees one amber line; staff sees none | Playwright, two sessions |
| SM-5 empty | New user, no trips | First-trip message and a Log a trip button | Playwright |
| SM-6 repeat | Tap a trip, then Repeat today | A new trip dated today with the same route and miles | Playwright |
| SM-6 delete | Tap a trip, Delete trip, confirm | The trip is gone from the list | Playwright |
| SM-6 error | Delete returns 500 | Error in the sheet; the trip still listed | Playwright with route stub |
| INV-4 | Tab and sheet at 390px | No text under 12px; controls at least 44px | Playwright measurement |

Verify: On the Mileage tab, switch to Last month, make a PDF report, tap a trip and repeat it today, then delete it, without swiping.

## References

- parent — _bmad-output/epic-settings-mileage/epic-settings-mileage.md, section Requirements
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#component-patterns
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#interaction-primitives
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#state-patterns
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#key-flows (Flow 4)
- design — _bmad-output/ux-settings-mileage/mockups/04.png, 09.png
