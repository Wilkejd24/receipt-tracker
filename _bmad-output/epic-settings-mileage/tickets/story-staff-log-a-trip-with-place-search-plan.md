---
title: 'Staff log a trip with place search'
type: feature
ticket: '1'
created: '2026-12-11'
status: in-review
baseline_revision: 'afd601c215ba045eca5db95eb2e73d8125722ac8'
route: full
route_source: auto
risk: high
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/epic-settings-mileage/tickets/story-staff-log-a-trip-with-place-search.md
  - _bmad-output/ux-settings-mileage/EXPERIENCE.md
  - _bmad-output/ux-settings-mileage/ux-epic-settings-mileage.md
  - _bmad-output/ux-settings-mileage/mockups/05.png
  - _bmad-output/ux-settings-mileage/mockups/06.png
  - _bmad-output/ux-settings-mileage/mockups/07.png
  - _bmad-output/ux-settings-mileage/mockups/08.png
  - src/lib/geo.ts
  - src/lib/mileage.ts
  - src/components/TripSheet.tsx
  - src/db/schema.ts
  - tests/geo.test.ts
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** SM-7, SM-8, SM-9, SM-10; INV-1, INV-2, INV-3, INV-4

**Problem:** The trip sheet asks for From/To in two small type-ahead boxes with a separate "search near" block; it can't offer saved places, keeps no coordinates, and uses `window.prompt`/`alert`. Search sits on Photon already (main, PR #15) but with a box-then-fallback, a retry, a Nominatim reverse lookup and no "far" marker, which the epic's TD-6–TD-8 replace.

**Approach:** One additive migration (TD-1); `geo.ts` search and reverse both on Photon per TD-6–TD-8 with a per-user cap; trip routes store rounded coordinates and the "Home" label; `GET /api/settings` adds the church and home places; a new reusable full-screen `PlaceSearch` and a rebuilt trip sheet replace `PlaceField` and `SearchNear`.

## Boundaries & Constraints

**Always:** INV-1 — the migration only adds the TD-1 nullable columns. INV-2 — church read by `orgIdOf(userId)`, trips/home by `userId`. INV-3 — an end that is the saved place Home is stored, reported and exported as "Home". INV-4 — new controls ≥44px, text ≥12px. The browser calls only `/api/geo/*`. Money stays integer cents. Existing trips with no coordinates keep working (tapping one as a recent place runs a search, as today).

**Decisions (2026-12-11, owner left both to the builder):**
- Search shape: one Photon request per search, biased to the centre with `lat`/`lon`, no bounding box, no retry; the server filters to `GEO_COUNTRIES`, sorts nearest first and marks results past 45 mi `far`. This replaces main's box-plus-fallback and retry.
- Migration on real data: the builder tests migration `0011` against a database built from migrations 0000–0010 with seeded rows; the owner runs the app against a copy of the Railway database before merging.

**Never:** No change to `/api/geo/route`/`routeMiles`/OSRM, or to the mileage report, CSV or email formats. No Mileage-tab layout or trip edit actions (story 3). No writes of the church or home place, no Settings UI (story 2). No second provider, no retry. No `window.prompt`/`alert` in the trip sheet.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| SM-10a | Country filter | Photon returns "Panera" villages in IN and IT plus Panera Bread, East Peoria | Only the US result, with `away` | — |
| SM-10b | Far marker | US results at 3 mi and 120 mi from the centre | Nearest first; 120 mi result has `far: true` | — |
| SM-10c | Label build | name, housenumber, street, city, state | `name` "Panera Bread", `address` "496 West Washington Street, East Peoria" | No name → address is the name |
| SM-10d | Timeout | Photon never answers | `/api/geo/search` 502 search-down after ~4 s; one request, no retry | Place search shows search-down line |
| SM-10e | Search cap | 61st search by one user within 60 s | 429, treated by the UI as search-down | Next minute works |
| SM-10f | Here label | point 0.05 mi from Church; point with a business 200 m away | "Church"; the street address, not the business | Reverse fails → label "" and Here row shows coordinates-free fallback |
| SM-10g | Trip coordinates | POST trip with ends at 40.6936123,-89.5889456 | Stored 40.69361,-89.58895; typed end stores nulls | Out-of-range coordinate → stored null |
| INV-3 | Home end | Trip with `endSaved: "home"` and any label | Stored label "Home"; CSV shows "Home" | — |
| INV-2 | Saved places read | Member of the org; another user | Both get `church`; each gets only their own home | — |
| INV-1 | Migration | `npm run db:generate` on a clean tree | Nothing new; SQL is only `ADD COLUMN` | — |
| SM-9 | Route error | `/api/geo/route` fails | "Couldn’t get the distance. Type the miles."; miles input focused | — |

</frozen-after-approval>

## Code Map

- `src/db/schema.ts` -- add TD-1 columns: `organizations.churchLabel/churchLat/churchLon`, `settings.homePrecision`, `startLat/startLon/endLat/endLon` on `mileageTrips` and `frequentTrips` (all nullable, `real`/`text`). Then `npm run db:generate` → `drizzle/0011_*.sql` + `drizzle/meta`.
- `src/lib/geo.ts` -- current Photon code from PR #15: keep `photonLabel`, `PhotonProps`, `STATES`, `haversineMiles`, `milesFromMeters`, `routeMiles`, `defaultNear`, `countries`, cache, UA. Replace `photonGet` (retry loop), `fetchPlaces` box+fallback, Nominatim `reversePlace` + `throttled`. `Place` gains `name`, `address`, `far?`; `label` stays (full "name, street, city, ST").
- `src/app/api/geo/search/route.ts` -- centre = `near` param, else home, else church; add 60/min per-user in-memory cap (new small helper in `geo.ts`, not `ratelimit.ts`, which is SQLite/login-specific).
- `src/app/api/geo/where/route.ts` -- `mode=here` returns `{label, saved: "church"|"home"|null, area}`; default mode returns `{label: area}` (search-centre line).
- `src/app/api/settings/route.ts` GET -- add `church` (via new `getChurch(orgId)` in `src/lib/org.ts`) and `homePrecision`; PUT `homeArea` path keeps working (it calls `searchPlaces(..., {areasOnly})`).
- `src/lib/settings.ts` -- default object gains `homePrecision: null`.
- `src/lib/mileage.ts` -- `TripInput`/`clean()` accept `startLat…endLon` and `startSaved/endSaved`; round to 5 dp; Home rule; `TripView` and `listFrequent` return coordinates. Used by `POST /api/mileage`, `PUT /api/mileage/[id]`, `POST /api/mileage/frequent` (no route change needed).
- `src/lib/mileage-report.ts`, export/email routes -- unchanged; INV-3 holds because the stored label is "Home".
- `src/components/PlaceField.tsx`, `SearchNear.tsx` -- only used by `TripSheet`; delete.
- `src/components/TripSheet.tsx` -- rebuild new-trip mode per mockup 05; edit mode (`trip` set) keeps working with the same route card. `usualTrips()` in `src/lib/usual-trips.ts` -- carry coordinates through.
- `src/components/MileageManager.tsx` -- only change: drop `recentPlaces`; pass `history` (now with coordinates). Layout untouched (story 3).
- `tests/geo.test.ts` -- rewrite box/fallback/retry/Nominatim tests for TD-6–TD-8; keep label, miles, haversine, route tests. `tests/mileage.test.ts`, `tests/usual-trips.test.ts` -- extend.
- `README.md:73` -- geo row: `PHOTON_URL` replaces `NOMINATIM_URL`; keep `OSRM_URL`, `GEO_COUNTRIES`, `GEO_DEFAULT_NEAR`.

## Tasks & Acceptance

**Execution:**
- [ ] `src/db/schema.ts`, `drizzle/` -- TD-1 columns; generate migration; check the SQL is `ADD COLUMN` only -- INV-1.
- [ ] `src/lib/geo.ts` -- `searchPlaces`: one Photon `/api` call (`q`, `lat`, `lon`, `limit=15`, `lang=en`, 4 s timeout, no retry), country filter, `away`, nearest first, `far` beyond 45 mi, `name`/`address` split, 2-char minimum; `areasOnly` keeps `osm_tag=place`. `reverseHere(point, saved)` and `reverseArea(point)` via Photon `/reverse` (TD-8 rule, 30 m business limit by haversine). `takeSearch(userId)` 60/min cap. Remove Nominatim -- TD-6–TD-8.
- [ ] `src/app/api/geo/search/route.ts`, `where/route.ts` -- wire the above; 429 for the cap, existing 502 text for failures -- SM-10.
- [ ] `src/lib/org.ts`, `src/lib/settings.ts`, `src/app/api/settings/route.ts` -- read side of church and `homePrecision` -- TD-2/TD-4 read.
- [ ] `src/lib/mileage.ts`, `src/lib/usual-trips.ts` -- coordinates and Home label -- TD-3, TD-5.
- [ ] `src/components/PlaceSearch.tsx` (new) -- full-screen combobox view: props `title`, `mode: "trip" | "saved"`, `here`, `saved`, `recents`, `centre`, `onPick`, `onClose`; ready list, 250 ms/2-char type-ahead, stale-response discard, kept results, 300 ms progress bar, bold matches, local then "Farther away", Use as typed (trip mode), no-match, search-down, location-off row, centre line with Change (city/ZIP, this trip only), privacy line, polite count, arrow keys/Enter, focus return -- SM-8, SM-9.
- [ ] `src/components/TripSheet.tsx`, `MileageManager.tsx`; delete `PlaceField.tsx`, `SearchNear.tsx` -- route card with tokens and swap, up to 4 suggestions per empty end (Here ≤5 s, Church, Home if `address`, last stop today; not equal to the other end), usual-trip chips, distance strip, typed-miles guard, Today/Yesterday/Pick a date, Save disabled without miles, inline usual-trip name -- SM-7, SM-9.
- [ ] `tests/geo.test.ts`, `tests/mileage.test.ts`, `tests/usual-trips.test.ts` -- matrix rows SM-10a–g, INV-2, INV-3 (CSV via `mileage-report`).
- [ ] `README.md` -- geo row.

**Acceptance Criteria:**
- SM-7: WHEN a new trip sheet opens, From and To are empty, One way and Today are selected, and Save is disabled.
- SM-7: WHILE an end is empty, the sheet shows ≤4 suggestions in the order Here · label, Church, Home, last stop today, leaving out unavailable ones.
- SM-7: WHEN both ends have coordinates, the miles fill from `/api/geo/route` unless miles were typed since From or To last changed.
- SM-8: WHEN From or To is tapped, place search opens full screen with the field focused, and on close focus returns to that route line.
- SM-9: WHEN the search route fails, saved and recent places still pick and "Use as typed" stores a null-coordinate end.
- INV-4: At 390px, no text in the trip sheet or place search is under 12px and every control is at least 44px tall.

## Implementation Notes

- Migration is `drizzle/0011_trip_places.sql` (renamed from the generated name, journal tag updated); 12 `ADD COLUMN`s only. `tests/migration-0011.test.ts` builds a database at 0010 with seeded orgs, settings, trips and usual trips, opens it through `openDb` and checks rows are unchanged.
- Home rule: the "label equals `homeLabel`" fallback applies only when `homePrecision` is `"address"`, so a trip to "Peoria, IL" is not renamed "Home" for someone whose home area is "Peoria, IL".
- `reverseHere` also returns `name` (the short text after "Here ·") beside `label`, `saved`, `area`; it picks the nearest addressed feature by haversine, not Photon's order. Reverse failure → empty label; place search then offers Here as "Your current location" and stores "My location".
- `areasOnly` searches keep Photon's relevance order (Settings home area takes the best match, not the nearest).
- MileageManager "repeat today" now also sends the trip's coordinates (body only, no layout change).
- Route-level tests are in `tests/trip-places-routes.test.ts` (INV-2 settings read, centre fallback, 502, 429, where route).

## Plan Change Log

## Review Triage Log

**Pass 1 (quick lens), 2026-12-11.** Verdicts: high 0, medium 3, low 3, false 1, maybe-false 0. All real findings routed to patch; none to intent_gap, bad_plan or defer.

| # | Finding | Verdict | Route | Evidence / action |
|---|---------|---------|-------|-------------------|
| 1 | `TripSheet.closeSearch` focuses the other empty line after a pick | medium | patch | SM-8 and the frozen AC say focus returns to the opener; code at TripSheet.tsx:162 sends it to the other end. Fix: always focus the opener. |
| 2 | Old road miles stay when an end changes to a coordinate-less place or the route fails | medium | patch | `requestRoute` idle/error branches leave `miles`; Save stays enabled with miles for a different trip. Fix: clear miles on end change without a new distance; keep on swap and chip. |
| 3 | `recentPlaces` walks same-day trips oldest first | low | patch | `queryTrips` orders desc(date), asc(createdAt); stable date sort keeps that. Chained trips in one day (Flow 3) are common. Fix: newest logged first within a date. |
| 4 | Place search mixes distances from two points | false | reject | EXPERIENCE.md defines both: results show "distance from the search centre", recent places "their distance from the person". With no known person, no distance is correct. |
| 5 | Saved mode Here near a saved place returns the word "Church"/"Home" | medium | patch | `hereRow.pick` uses `here.label`, which `reverseHere` sets to the saved word; story 2 would store it as an address. Fix: in saved mode use the saved place's address label, kind "here". |
| 6 | 1-character query shows the previous query's results | low | patch | `typed.length < 2` branch never clears `results`; reproduced by reading the section builder. Fix: clear results and resultsFor. |
| 7 | "© OpenStreetMap contributors" credit dropped (orchestrator) | low | patch | Present on main (PR #15) and required by the OSM data licence; absent from PlaceSearch.tsx. Fix: restore at ≥12px. |

## Design Notes

- **Stored label vs shown name.** A picked search result stores the full `label` ("Panera Bread, 4125 N Sterling Ave, Peoria, IL") so the report keeps the address without a new column; the UI token shows `name`. Saved places store "Church" / "Home". Here stores its resolved label (which is "Church"/"Home" when within 0.1 mi, so INV-3 holds for Here at home).
- **Home on the server.** The client sends `startSaved`/`endSaved: "home" | "church" | null`; `clean()` forces the label to "Home" for `"home"`, and also when the submitted label equals the user's `homeLabel` (case-insensitive), so a client bug cannot leak the street.
- **Recent places** are built client-side from `history` (last year, newest first, distinct by label, excluding "Home"/"Church"/"My location"), carrying coordinates when present; a coordinate-less one runs a search on tap.
- **Search centre:** device → home (any precision) → church → `GEO_DEFAULT_NEAR`. Server applies the same fallback when `near` is absent.
- **Cap:** module-level `Map<userId, number[]>` of timestamps, pruned per call; resets on restart, which TD-7 accepts.
- **Miles guard:** `milesTyped` set on input change, cleared when From or To changes; a usual-trip chip sets miles and both ends without triggering a route call.

## Verification

**Commands:**
- `npx vitest run tests/geo.test.ts tests/mileage.test.ts tests/usual-trips.test.ts` -- expected: pass
- `npm test && npm run typecheck && npm run lint` -- expected: pass
- `npm run db:generate` after committing -- expected: "No schema changes"
- Migration against an existing database: build a DB at `0010` with seeded orgs, settings, trips and usual trips, start the app on it, confirm migration `0011` applies and old rows read back unchanged.

**Manual checks:**
- Playwright at 390px with `/api/geo/*` stubbed: mockup 05–08 states (suggestions, type-ahead "Pane", search down, route error), and the INV-4 measurement script over every visible control and text node.
- Live (if the network allows photon.komoot.io): "Pane" with centre Peoria lists Panera Bread first.
