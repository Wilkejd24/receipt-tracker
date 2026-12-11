---
type: epic
title: "Staff manage settings and log trips without friction"
okrs: []
invariants: [INV-1, INV-2, INV-3, INV-4]
sources:
  - _bmad-output/ux-settings-mileage/ux-epic-settings-mileage.md
companions:
  - _bmad-output/ux-settings-mileage/EXPERIENCE.md
  - _bmad-output/ux-settings-mileage/mockups/index.html
after: []
refined: true
risk: high
---

# Staff manage settings and log trips without friction

## Description

Ships Sally's Settings and Mileage redesign ([ux-epic-settings-mileage.md](../ux-settings-mileage/ux-epic-settings-mileage.md)) under Winston's technical review (TD-1 to TD-8, same file, section Technical review). Settings becomes one grouped list that shows current values. The Mileage tab loses its duplicate button and hidden swipe actions. The trip sheet offers saved places and type-ahead place search through Photon instead of guessing.

## Outcome

Staff log a trip in a few taps whether they log it on the spot or hours later, and every person can see and change their settings without scrolling one long page.

## OKRs

None set. The `Done when` checks stand in for a measure (see Notes).

## Invariants

- **INV-1 — Additive migrations:** Every schema change in this epic shall add nullable columns only, with no rename, drop or backfill.
- **INV-2 — Owner scope:** The server shall read the church place by `orgIdOf(userId)` and trips and the home address by `userId` only.
- **INV-3 — Home stays private:** IF a trip end is the saved place Home, THEN reports, CSVs and emails shall print "Home", never the street address.
- **INV-4 — Readable and tappable:** Every new or changed control shall keep text at 12px or larger and touch targets at 44px or larger.

## Requirements

Verbatim from the UX run, section Context and inherited system. Behaviour detail lives in [EXPERIENCE.md](../ux-settings-mileage/EXPERIENCE.md).

- **SM-1 — Grouped settings:** The Settings hub shall show every setting as a row with its current value, grouped by job.
- **SM-2 — One job per page:** The app shall show each form (profile, password, report email, Share menu key) on its own sub-page.
- **SM-3 — Attention first:** WHILE a setting needs action, the hub shall show an amber dot and a plain value on its row.
- **SM-4 — Saved places:** The app shall offer Church, set by an admin, and Home, private to each person, as one-tap places.
- **SM-5 — Calmer Mileage tab:** The Mileage tab shall show the period total, a report action and the trip list, with no duplicate Log a trip button.
- **SM-6 — No hidden trip actions:** WHEN a person taps a trip, the app shall open a sheet with Save, Repeat today and Delete.
- **SM-7 — Suggest, don't guess:** WHEN a new trip opens, the app shall offer Here, Church, Home and the last stop today as one-tap choices for each end.
- **SM-8 — Search like a maps app:** The app shall open place search full screen, with Here, saved and recent places ready, and type-ahead results.
- **SM-9 — Search never blocks:** IF search fails or finds nothing, THEN the app shall let the person finish the trip with a typed place and typed miles.
- **SM-10 — Provider behind the server:** The UI shall not name or call the search provider directly.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **1** | Log a trip with place search: migration, Photon in `geo.ts`, Here label, full-screen place search, trip sheet suggestions and distance | SM-7, SM-8, SM-9, SM-10 | INV-1, INV-2, INV-3, INV-4 | — |
| **2** | Settings hub and saved places: grouped hub, sub-pages, attention dots, Mileage rate page, Church and Home addresses | SM-1, SM-2, SM-3, SM-4 | INV-2, INV-4 | — |
| **3** | Calmer Mileage tab: period dropdown, report sheet, route-first rows, trip sheet edit with Repeat and Delete | SM-5, SM-6 | INV-4 | — |

## Done when

- On a 390px phone, a person logs a trip from + with a typed search ("Pane" near Peoria) and saves it with road miles filled in.
- With the map service unreachable, a person still saves a trip with a typed place and typed miles.
- An admin sets the church address and a staff member sets a home address; both appear as one-tap places on the trip sheet, and a report for a trip to Home prints "Home".
- Settings shows every setting with its value; Backup older than 30 days shows an amber dot; staff see no admin group.
- The Mileage tab has no Log a trip button; tapping a trip offers Repeat today and Delete without swiping.
- `npm test && npm run typecheck && npm run lint` pass, and `npm run db:generate` produces nothing new on a clean tree.

## Boundaries

- Non-goal: offline trip saving; the upload queue stays receipts-only.
- Non-goal: a route map preview, and desktop layouts.
- Non-goal: self-hosting Photon (revisit per TD-7 notes if staff report search failures).
- Touch point: People & invites and Chart of accounts pages keep their content; only their Settings rows change.
- Touch point: OSRM driving distance (`/api/geo/route`) is consumed unchanged.

## References

- ux — _bmad-output/ux-settings-mileage/ux-epic-settings-mileage.md, sections Context and inherited system, Technical review
- ux — _bmad-output/ux-settings-mileage/EXPERIENCE.md
- ux — _bmad-output/ux-settings-mileage/mockups/index.html

## Notes

- Decision (2026-12-11): No epic PRD. Sally's UX run and Winston's review settle behaviour, edge cases and data; stakes are internal.
- Decision (2026-12-11): Sofia's cut, three journeys in build order. Story 1 (trip with place search) goes first because Photon is the riskiest path and it owns the one migration (TD-1). Stories 2 and 3 wait on story 1: story 2 reuses its place search and columns; story 3 edits the same trip sheet. Stories 2 and 3 can run in parallel; their only shared surface is `GET /api/settings`, whose report-email fields story 2 keeps unchanged.
- Decision (2026-12-11): Winston's separate migration and server-geo slices are folded into story 1, because a migration or endpoint alone is not a verifiable journey.
- Decision (2026-12-11): Story 1 reads the church place and `home_precision` (TD-2, TD-4 read side) and stores "Home" labels (TD-5, INV-3); story 2 owns the writes (`PUT /api/org/church`, picked-place `PUT /api/settings`).
- Decision (2026-12-11): Flow 4 is split by surface: the Mileage-tab rate-check and no-rate lines are story 3; the Mileage rate page with Still correct is story 2.
- Assumption: No OKR is needed for an internal tool; the Done when checks are the acceptance bar.
