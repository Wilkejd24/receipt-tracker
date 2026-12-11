---
id: 1
type: story
title: "Staff log a trip with place search"
parent: epic-settings-mileage
covers: [SM-7, SM-8, SM-9, SM-10]
invariants: [INV-1, INV-2, INV-3, INV-4]
context: [src/lib/settings.ts, src/app/api/settings/route.ts, src/lib/mileage-report.ts, _bmad-output/ux-settings-mileage/EXPERIENCE.md, _bmad-output/ux-settings-mileage/ux-epic-settings-mileage.md, src/lib/geo.ts, src/lib/mileage.ts, src/app/api/mileage/route.ts, src/app/api/mileage/frequent/route.ts, src/app/api/geo/search/route.ts, src/app/api/geo/where/route.ts, src/components/TripSheet.tsx, src/components/MileageManager.tsx, src/components/PlaceField.tsx, src/components/SearchNear.tsx, src/db/schema.ts, drizzle/meta/_journal.json, tests/geo.test.ts, README.md]
after: []
refined: false
hitl: false
risk: high
---

# Staff log a trip with place search

## Description

From the + button, a person picks each end of a trip from Here, saved places, recent places or type-ahead search, and the road miles fill in. This story lays the ground the other two stories build on: the epic's one migration, Photon behind the app's search routes, the read side of the church and home places, and a place search that story 2 reuses for addresses.

## Requirements

Trip sheet ([Trip sheet defaults](../../ux-settings-mileage/EXPERIENCE.md#trip-sheet-defaults), mockup 05):

- **SM-7 — Nothing prefilled:** WHEN a new trip sheet opens, the trip sheet shall show From and To empty, One way selected and the date Today.
- **SM-7 — Suggestions per end:** WHILE an end is empty, the trip sheet shall show up to 4 one-tap suggestions in the order Here, Church, Home, last stop today.
- **SM-7 — Named Here:** The trip sheet shall show the Here suggestion with its label, for example "Here · St. Mary’s Hospital".
- **SM-7 — Here unavailable:** IF the location is off or takes more than 5 s, THEN the trip sheet shall leave out the Here suggestion.
- **SM-7 — Unset places:** IF the church place or an address-precision Home is not set, THEN the trip sheet shall leave out that suggestion.
- **SM-7 — Usual trip chip:** WHEN a person taps a usual-trip chip, the trip sheet shall replace From, To, miles and round trip with the chip's values.
- **SM-7 — Road miles:** WHEN both ends have coordinates, the trip sheet shall fill the miles input with the driving distance and show the distance strip.
- **SM-7 — Typed miles kept:** The trip sheet shall not overwrite a typed miles value until From or To changes.
- **SM-7 — Date choices:** The trip sheet shall offer Today, Yesterday and Pick a date.
- **SM-7 — Save state:** WHILE the trip has no miles, the trip sheet shall disable Save.
- **SM-7 — Usual trip naming:** WHEN a person taps "Save as a usual trip", the trip sheet shall show an inline name field.

Place search ([Place search](../../ux-settings-mileage/EXPERIENCE.md#place-search), mockups 06–07):

- **SM-8 — Full screen:** WHEN a person taps From or To, the app shall open place search full screen with the keyboard focused.
- **SM-8 — Ready list:** WHILE the query is empty, place search shall list Here, then saved places, then up to 5 recent places.
- **SM-8 — Type-ahead:** WHEN the query has 2 or more characters and typing pauses for 250 ms, place search shall request results.
- **SM-8 — Stable results:** WHILE a request is in progress, place search shall keep the previous results on screen.
- **SM-8 — Progress bar:** IF a request takes more than 300 ms, THEN place search shall show a thin progress bar.
- **SM-8 — Stale responses:** WHEN a newer request starts, place search shall discard every older response.
- **SM-8 — Result row:** Place search shall show each result's name with matched letters bold, its street and city, and its distance.
- **SM-8 — Local first:** Place search shall list saved and recent matches, then results within 45 miles nearest first, then "Farther away".
- **SM-8 — Search centre line:** Place search shall show one footer line naming the search centre, with Change.
- **SM-8 — Focus return:** WHEN place search closes, the app shall return focus to the route line that opened it.
- **SM-8 — Results announced:** WHEN results change, place search shall announce the result count in a polite live region.
- **SM-8 — Recent places:** The app shall build recent places from the person's trips in the last year, newest first, one per label.
- **SM-8 — Reusable search:** Place search shall accept a title and a saved-place mode, so story 2 can use it for Home and Church addresses.

Failures ([State Patterns](../../ux-settings-mileage/EXPERIENCE.md#state-patterns), mockup 08):

- **SM-9 — Use as typed:** Place search shall show "Use “<query>” as typed" as its last row.
- **SM-9 — No match:** IF a search finds nothing, THEN place search shall show "No places match “<query>”" with a spelling hint.
- **SM-9 — Search down:** IF the search route fails, THEN place search shall show the search-down line and keep saved and recent places usable.
- **SM-9 — Route error:** IF the driving distance fails, THEN the trip sheet shall show "Couldn’t get the distance. Type the miles." and focus the miles input.
- **SM-9 — Typed place:** WHEN a person uses a place as typed, the trip sheet shall store null coordinates and show the miles input.

Server and data ([Technical review](../../ux-settings-mileage/ux-epic-settings-mileage.md#technical-review), [Chosen provider: Photon](../../ux-settings-mileage/EXPERIENCE.md#chosen-provider-photon)):

- **SM-10 — No provider in the browser:** The browser shall call only `/api/geo/*` for places and distances.
- **SM-10 — Photon search (TD-6):** The search route shall make one Photon request per search, at the base URL in `PHOTON_URL`.
- **SM-10 — Country filter (TD-6):** The search route shall drop results whose country is not in `GEO_COUNTRIES`.
- **SM-10 — Timeout (TD-7):** IF Photon does not answer within 4 s, THEN the search route shall return the existing search-down error.
- **SM-10 — Search cap (TD-7):** IF one person sends more than 60 searches in a minute, THEN the search route shall refuse the excess.
- **SM-10 — Here label (TD-8):** The where route shall label Here with a saved place within 0.1 mi, else the reverse-lookup street address.
- **SM-10 — Business name limit (TD-8):** The where route shall use a business name only when that business is within 30 m.
- **SM-10 — Migration (TD-1):** The migration shall add every TD-1 column as nullable, and no other change.
- **SM-10 — Trip coordinates (TD-3):** The trip and usual-trip routes shall store each picked end's coordinates rounded to 5 decimals.
- **SM-10 — Saved places read (TD-2, TD-4):** `GET /api/settings` shall return the church place to every member and the home place to its owner only.
- **SM-10 — Home label (TD-5):** WHEN a trip end is the saved place Home, the trip routes shall store the label "Home".

## Invariants & Boundaries

- Binding invariants: `INV-1` (additive migrations), `INV-2` (owner scope), `INV-3` (Home stays private), `INV-4` (readable and tappable)
- Must not change: `/api/geo/route` and OSRM; the mileage report, CSV and email formats; existing trips without coordinates, which fall back to a search when tapped as a recent place.
- Out: the Mileage tab layout and trip edit actions (story 3); setting the church and home addresses (story 2).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| SM-10 country filter | Photon fixture: "Panera" villages in India and Italy, plus Panera Bread in East Peoria | Only the US result, with `away` set | Unit test, `tests/geo.test.ts` |
| SM-10 far marker | Fixture results at 3 mi and 120 mi | Nearest first; the 120 mi result marked far | Unit test |
| SM-10 label build | Photon properties name, housenumber, street, city, state | "Panera Bread", "496 West Washington Street, East Peoria" | Unit test |
| SM-10 timeout | Fetch that never resolves | Search-down 502 in about 4 s | Unit test with fake timers |
| SM-10 Here label | Point 0.05 mi from Church; point 200 m from a business | "Church"; the street address, not the business | Unit test |
| SM-10 migration | `npm run db:generate` on a clean tree after commit | No new migration; the SQL holds only `ADD COLUMN` | CI migration check |
| SM-7 suggestions | New trip, location on, Church set, Home not set | To shows Here · label and Church; no Home chip; nothing filled in | Playwright at 390px |
| SM-8 type-ahead | Type "Pane" near Peoria | Panera Bread rows with bold "Pane", address and miles | Playwright, live or fixture |
| SM-9 search down | Search route returns 502 | Search-down line; a recent place still picks; Use as typed works | Playwright with route stub |
| SM-9 route error | Route call fails | Distance strip asks for miles; miles input focused | Playwright with route stub |
| INV-3 | Pick Home as To, save, open the mileage CSV | CSV shows "Home", not the street | Integration test |
| INV-4 | Trip sheet and place search at 390px | No text under 12px; every control at least 44px | Playwright measurement |

Verify: On a 390px phone near Peoria, type "Pane", pick Panera Bread, pick Here, and save with road miles; then block the map service and save a trip with a typed place and typed miles.

## References

- parent — _bmad-output/epic-settings-mileage/epic-settings-mileage.md, section Requirements
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#trip-sheet-defaults
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#place-search
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#chosen-provider-photon
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#state-patterns
- design — _bmad-output/ux-settings-mileage/EXPERIENCE.md#accessibility-floor
- design — _bmad-output/ux-settings-mileage/mockups/05.png, 06.png, 07.png, 08.png
- architecture — _bmad-output/ux-settings-mileage/ux-epic-settings-mileage.md#technical-review (TD-1, TD-3, TD-5 to TD-8; read side of TD-2 and TD-4; Tests paragraph)

## Notes

- Decision (2026-12-11): High risk because the provider is new and the migration runs against live data. Beyond the criteria, the builder runs the new migration against a copy of a real database before merge.
- Decision (2026-12-11): README replaces the `NOMINATIM_URL` row with `PHOTON_URL` and keeps `OSRM_URL` and `GEO_COUNTRIES`.
