---
id: 2
type: story
title: "Staff see and change settings in one grouped list"
parent: epic-settings-mileage
covers: [SM-1, SM-2, SM-3, SM-4]
invariants: [INV-2, INV-4]
context: [src/components/PasswordCard.tsx, src/components/ShareKeyCard.tsx, src/components/BackupCard.tsx, src/components/StatusCard.tsx, src/lib/status.ts, src/lib/org.ts, _bmad-output/ux-settings-mileage/EXPERIENCE.md, src/app/(app)/settings/page.tsx, src/components/ProfileForm.tsx, src/components/MileageRates.tsx, src/app/api/settings/route.ts, src/lib/settings.ts]
after: [1]
refined: false
hitl: false
risk: medium
---

# Staff see and change settings in one grouped list

## Description

Settings becomes one grouped list that shows each value, with one job per sub-page and amber dots where action is needed. Admins set the church address and each person sets a private home address with story 1's place search, so both become one-tap places on the trip sheet.

## Requirements

Hub ([Information Architecture](../../ux-settings-mileage/EXPERIENCE.md#information-architecture), mockups 01–02):

- **SM-1 — Groups for admins:** WHILE the person is an admin, the hub shall show the identity card, then Church admin, Mileage and reports, This phone, and Your login.
- **SM-1 — Groups for staff:** WHILE the person is not an admin, the hub shall show the same groups without Church admin.
- **SM-1 — Values on rows:** The hub shall show each row's current value, for example "$0.70 a mile" or "Set · private".
- **SM-1 — Staff rate line:** WHILE the person is not an admin, the hub shall show Mileage rate as a read-only row with no chevron.
- **SM-1 — Old routes kept:** The app shall keep `/settings/mileage`, `/settings/accounts` and `/settings/organization` at their current paths.

Sub-pages ([Component Patterns](../../ux-settings-mileage/EXPERIENCE.md#component-patterns)):

- **SM-2 — One form per page:** The app shall put Profile, Change password, Send reports to, and Send from the Share menu each on its own sub-page.
- **SM-2 — Admin pages:** The app shall put Backup and App status each on its own admin-only sub-page.
- **SM-2 — Save returns:** WHEN a sub-page saves, the app shall return to the hub.
- **SM-2 — New value shown:** WHEN the hub opens after a save, the hub row shall show the new value.
- **SM-2 — Save error:** IF a sub-page save fails, THEN the sub-page shall show the error above Save and keep the entered values.
- **SM-2 — App status names services:** The App status page shall show "Photon (places) and OSRM (driving distance)".

Attention ([State Patterns](../../ux-settings-mileage/EXPERIENCE.md#state-patterns)):

- **SM-3 — Backup dot:** WHILE `backupNudge` returns a nudge, the Backup row shall show an amber dot and "N days ago".
- **SM-3 — Rate check dot:** WHILE the IRS rate check is due, the Mileage rate row shall show an amber dot.
- **SM-3 — Status dot:** WHILE App status reports a problem or low disk, the App status row shall show an amber dot and the problem count.
- **SM-3 — Needs-action order:** The hub shall move Church admin rows needing action to the top of that group.
- **SM-3 — Text with colour:** The hub shall pair every amber dot with words.

Mileage rate page (mockup 03, [Key Flows](../../ux-settings-mileage/EXPERIENCE.md#key-flows), Flow 4):

- **SM-3 — Rate first:** The Mileage rate page shall show the current rate and its start date at the top.
- **SM-3 — One-tap confirm:** WHEN an admin taps Still correct, the app shall record the check date and clear the rate check for every admin.
- **SM-3 — Add rate sheet:** WHEN an admin taps Add a new rate, the app shall open a sheet with rate, start and optional end.

Saved places ([Technical review](../../ux-settings-mileage/ux-epic-settings-mileage.md#technical-review), TD-2 and TD-4 write side):

- **SM-4 — Church address:** WHEN an admin picks a place on the Church address page, the app shall save it through `PUT /api/org/church`.
- **SM-4 — Church admin only:** IF a non-admin calls `PUT /api/org/church`, THEN the server shall refuse with 403.
- **SM-4 — Home address:** WHEN a person picks a street address on the Home address page, the app shall save it with precision "address".
- **SM-4 — Home area kept:** IF the picked home place is a city or ZIP, THEN the app shall save it with precision "area".
- **SM-4 — Home cleared:** WHEN a person clears the Home address, the app shall remove the home label and coordinates.
- **SM-4 — Home row value:** The hub shall show "Set · private" for an address, the city for an area, and "Add" with an amber dot when empty.

## Invariants & Boundaries

- Binding invariants: `INV-2` (owner scope), `INV-4` (readable and tappable)
- Must not change: `GET /api/settings` fields `reportEmails` and `emailAvailable` (story 3 reads them); the People & invites and Chart of accounts pages' content; how account suggestions use the role title.
- Out: the Mileage tab's rate-check line (story 3); the place search view itself (story 1).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| SM-1 admin | Admin opens Settings | Four groups in order; Church admin first after the card | Playwright at 390px |
| SM-1 staff | Staff opens Settings | No Church admin group; Mileage rate row has no chevron | Playwright |
| SM-2 save | Change the report email and save | Hub row shows the new address | Playwright |
| SM-3 backup | Last backup 41 days ago | Backup row: amber dot, "41 days ago", first in its group | Playwright with seeded date |
| SM-3 confirm | Rate check due; admin taps Still correct | Mileage tab line gone; row dot gone | Playwright |
| SM-4 church | Admin picks "1200 W Main St, Peoria" | Church row shows the street; trip sheet shows a Church chip | Playwright, with story 1 |
| SM-4 403 | Staff session calls `PUT /api/org/church` | 403; church unchanged | Route test |
| SM-4 home | Staff picks a street address, then a ZIP | Row "Set · private", then the city; Home chip only for the address | Playwright |
| INV-2 | Two users set different homes | Each `GET /api/settings` returns only its owner's home | Route test |
| INV-4 | Hub and sub-pages at 390px | No text under 12px; rows at least 44px | Playwright measurement |

Verify: As an admin with a last backup over 30 days old, see Backup flagged and set the church address; as staff, set a home address, see no admin group, log a trip to Home, and see "Home" on the mileage report.

## References

- parent — _bmad-output/epic-settings-mileage/epic-settings-mileage.md, section Requirements
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#information-architecture
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#component-patterns
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#state-patterns
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#key-flows (Flows 4 and 5)
- design — _bmad-output/ux-settings-mileage/mockups/01.png, 02.png, 03.png
- architecture — _bmad-output/ux-settings-mileage/ux-epic-settings-mileage.md#technical-review (write side of TD-2 and TD-4)
