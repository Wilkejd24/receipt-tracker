---
title: 'Trip-sheet place search moves from Nominatim to Photon'
type: feature
ticket: ''
created: '2026-12-11'
status: in-progress
baseline_revision: '8a156a2c4aff75071f6ea97f6e88ccf866e7336e'
route: full
route_source: auto
risk: medium
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context:
  - _bmad-output/tech-evaluation-location-search/tech-evaluation-location-search.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The trip sheet's From/To search calls the public Nominatim server as people type, which Nominatim's usage policy forbids, and it misses typos ("starbuks") and lists Chicago chains instead of ones near Lemont.

**Approach:** Per the evaluation's Recommendation, `searchPlaces` in `src/lib/geo.ts` calls Photon (photon.komoot.io) inside a ~30-mile box around the searcher, sorts nearest first, retries once and then tells the person to type the address. OSRM stays for miles; Nominatim stays only for the one-off `reversePlace` label. The field searches sooner (300 ms, 3 letters), shows matching recent places above results, and credits OpenStreetMap.

**Success signal:** typing "starbuks" on the trip sheet near the church lists the Homer Glen / Lemont Starbucks first, with no Nominatim call.

## Boundaries & Constraints

**Always:** every search is a server-side call (browsers never call Photon); the first Photon request for a search carries a bounding box; a descriptive User-Agent is sent; results stay cached an hour; all provider calls stay inside `src/lib/geo.ts`; `Place` shape (`label`, `lat`, `lon`, `away?`) is unchanged so callers and stored trips are untouched.

**Never:** no Google/Mapbox/other provider; no change to `routeMiles`/OSRM or `reversePlace`'s provider; no schema change; no hard-coded church outside `geo.ts`'s configurable default; no browser-side call to photon.komoot.io.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| R1 | Local search | "starbuks", near = church | One Photon call with `bbox` (~30 mi) and `lat`/`lon` bias; up to 6 US results, nearest first, each with `away` | — |
| R2 | Nothing nearby | "Indianapolis Convention Center", near set | Box returns nothing → one unbounded, unbiased call; results filtered to `GEO_COUNTRIES`, sorted by distance | — |
| R3 | No near given (Settings home-area lookup) | "Peoria, IL", no near | Box around the default center (church, or `GEO_DEFAULT_NEAR`), then unbounded fallback; first result is Peoria, IL; no `away` on results | — |
| R4 | Flaky server | first request times out (4 s) or returns 5xx/429 | Retried once; success returns results | — |
| R5 | Server down | both attempts fail | `searchPlaces` throws; `/api/geo/search` answers 502 "Search isn't responding. Type the address and enter the miles." | Field shows that note; typed text kept |
| R6 | Short / repeat query | "ab"; then same query different case | `[]` with no call; repeat served from cache | — |
| R7 | Labels | Photon feature with name, housenumber, street, city, state "Illinois" | "Starbucks, 1251 State Street, Lemont, IL"; a street or city result doesn't repeat its name | — |

</frozen-after-approval>

## Code Map

- `src/lib/geo.ts` -- `searchPlaces`, `fetchPlaces`, `RINGS`, `labelFor`, `shortLabel`, `Row` are Nominatim-specific: replace. Keep `Place`, `Near`, `UA`, `haversineMiles`, `milesFromMeters`, `cache`/`CACHE_MS`, `routeMiles`, `reversePlace` + `throttled` (Nominatim's 1 req/s still applies to reverse).
- `src/app/api/geo/search/route.ts` -- passes device or home `near`; update the 502 message and the "up to 5" comment.
- `src/app/api/settings/route.ts:32` -- calls `searchPlaces(homeArea)` with no near; must keep working (R3). No change expected.
- `src/components/PlaceField.tsx` -- 700 ms debounce, `< 4` letter guard; results list; `recents` shown only when empty. `SearchNear.tsx`, `TripSheet.tsx` unchanged.
- `tests/geo.test.ts` -- Nominatim-shaped search/label tests to rewrite; keep miles, haversine, route tests.
- `README.md:73` -- geo env var row.

Photon response (probed 2026-12-11): `FeatureCollection`; `features[].geometry.coordinates = [lon, lat]`; `properties`: `name, housenumber, street, city, district, locality, county, state ("Illinois"), postcode, countrycode ("US"), osm_key, type`. With `bbox` + `lat/lon`, `limit=10` already ranks local Starbucks first; `lat/lon` bias *without* a box drowns "peoria il" in Chicago results, so the fallback call carries neither.

## Tasks & Acceptance

**Execution:**
- [ ] `src/lib/geo.ts` -- Replace Nominatim search with Photon: `PHOTON_URL` (default `https://photon.komoot.io`), `GEO_DEFAULT_NEAR` ("lat,lon", default church 41.6445,-87.9328); box ±0.45° lat, ±0.45/cos(lat)° lon; `limit=15&lang=en`; 4 s timeout, one retry; country filter from `GEO_COUNTRIES` (upper-cased, comma list); `photonLabel(props)` with a US state→abbreviation map; remove `labelFor`, `shortLabel`, `RINGS`, `Row`-for-search; update the module header comment -- the provider swap itself.
- [ ] `src/app/api/geo/search/route.ts` -- 502 message from R5; comment says up to 6 -- user-facing failure text.
- [ ] `src/components/PlaceField.tsx` -- debounce 300 ms, search from 3 letters; while typing, list recents containing the typed text (case-insensitive, max 3) above results; show "© OpenStreetMap contributors" under results; update the comment -- type-ahead feel and attribution.
- [ ] `tests/geo.test.ts` -- rewrite search tests for R1–R7 with Photon-shaped fakes (assert `bbox=`, `lat=`, no box on fallback, retry count, cache, labels) -- covers the matrix.
- [ ] `README.md` -- geo row: `PHOTON_URL` (search), `NOMINATIM_URL` (place name for "search near" only), `OSRM_URL`, `GEO_COUNTRIES`, `GEO_DEFAULT_NEAR` -- operators can repoint it.

**Acceptance Criteria:**
- WHEN a person types a place on the trip sheet, the system shall send no request to Nominatim for that search.
- WHEN search results are shown, the field shall show "© OpenStreetMap contributors".
- WHEN a person types 3 or more letters and pauses 300 ms, the field shall search.

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Design Notes

- One box (~30 mi) replaces the 3-ring widening: Photon's bias ranks well inside a box, and the evaluation sized the box at 30 mi. Fallback is unbounded with no bias (see probe) and sorted by distance afterward when near is known.
- `away` is attached only when the caller passed `near`; the default center only bounds the search, so "x mi away" never claims distance from a church the person isn't at.
- Retry only on network error, timeout, 429 or 5xx; a 4xx is thrown at once.
- The church and the usual trips already appear above the fields (`TripSheet` usual-trips chips, recents when empty); matching recents while typing covers "saved places first" without new storage.

## Verification

**Commands:**
- `npx vitest run tests/geo.test.ts` -- expected: all pass
- `npm test && npm run typecheck && npm run lint` -- expected: all pass

**Manual checks (if no CLI):**
- With the dev server and `PHOTON_URL` default, `/api/geo/search?q=starbuks&near=41.6445,-87.9328` returns a Homer Glen or Lemont Starbucks first.
- Owner follow-up (needs production data, not available here): run 20 real From/To labels from `mileage_trips` through search; fewer than 18 found → revisit Google per the evaluation.
