---
title: 'Trip-sheet place search moves from Nominatim to Photon'
type: feature
ticket: ''
created: '2026-12-11'
status: in-review
baseline_revision: '8a156a2c4aff75071f6ea97f6e88ccf866e7336e'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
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
- [x] `src/lib/geo.ts` -- Replace Nominatim search with Photon: `PHOTON_URL` (default `https://photon.komoot.io`), `GEO_DEFAULT_NEAR` ("lat,lon", default church 41.6445,-87.9328); box ±0.45° lat, ±0.45/cos(lat)° lon; `limit=15&lang=en`; 4 s timeout, one retry; country filter from `GEO_COUNTRIES` (upper-cased, comma list); `photonLabel(props)` with a US state→abbreviation map; remove `labelFor`, `shortLabel`, `RINGS`, `Row`-for-search; update the module header comment -- the provider swap itself.
- [x] `src/app/api/geo/search/route.ts` -- 502 message from R5; comment says up to 6 -- user-facing failure text.
- [x] `src/components/PlaceField.tsx` -- debounce 300 ms, search from 3 letters; while typing, list recents containing the typed text (case-insensitive, max 3) above results; show "© OpenStreetMap contributors" under results; update the comment -- type-ahead feel and attribution.
- [x] `tests/geo.test.ts` -- rewrite search tests for R1–R7 with Photon-shaped fakes (assert `bbox=`, `lat=`, no box on fallback, retry count, cache, labels) -- covers the matrix.
- [x] `README.md` -- geo row: `PHOTON_URL` (search), `NOMINATIM_URL` (place name for "search near" only), `OSRM_URL`, `GEO_COUNTRIES`, `GEO_DEFAULT_NEAR` -- operators can repoint it.

**Acceptance Criteria:**
- WHEN a person types a place on the trip sheet, the system shall send no request to Nominatim for that search.
- WHEN search results are shown, the field shall show "© OpenStreetMap contributors".
- WHEN a person types 3 or more letters and pauses 300 ms, the field shall search.

## Implementation Notes

- Built as planned. `searchPlaces` keeps its signature; new exports `photonLabel`, `PhotonProps`, `defaultNear`. Retries have no delay between attempts. The client-side fetch-failure note in `PlaceField` now uses the R5 wording too.
- Labels dedupe case-insensitively, so a street result whose `name` equals `street`, or a city whose `name` equals `city`, isn't repeated. State abbreviations apply only to US results; others keep the full state name.
- Live check 2026-12-11: `searchPlaces("starbuks", near = church)` returned Starbucks Homer Glen (1 mi) then Lemont State St (3 mi): success signal met.
- **R3 (resolved, see Plan Change Log — home-area and "Set a city" lookups use `areasOnly`):** live, `searchPlaces("Peoria, IL")` with no `near` returns Chicago-area "Peoria Street"/"Peoria Charter Coach" results from the default-center box, so the fallback never runs and Settings' home area would resolve to a Chicago street, not Peoria. The frozen R3 row requires both "box around the default center first" and "first result is Peoria, IL", which the live server doesn't allow together. Implemented the box-first behavior literally; the unit test for R3 uses a fake where the box is empty. Options: skip the box when no `near` is given (conflicts with "first Photon request carries a bounding box"), or have Settings pass a hint / prefer `osm_key=place` results.
- Photon's `city` is sometimes a township ("Lake Township", "West Chicago Township") for unincorporated Cook County addresses, so some labels name the township.

## Plan Change Log

- Post-implementation (orchestrator, before review): R3 could not be met box-first on the live server for the Settings home-area lookup. Amended: `searchPlaces` gained `opts.areasOnly` (`osm_tag=place`), and Settings and SearchNear's "Set a city" use it, which keeps the box first and makes "Peoria, IL" resolve to Peoria. Also, an unreadable 200 reply now counts as a retryable failure. KEEP: everything else as implemented.

## Review Triage Log

**Pass 1 (quick lens):** high 0 · medium 1 · low 3 · false 2 · maybe-false 0 · pre-existing 1

| # | Finding | Verdict | Route | Evidence / action |
|---|---------|---------|-------|-------------------|
| 1 | `SearchNear.setCity` searches all features in the box, so "Peoria, IL" can pick a Chicago street | medium | patch | Confirmed: it calls `/api/geo/search?q=` with no near → home area or church box. Fix: `areas=1` on the route → `areasOnly`. The flag mirrors the existing internal option and is only used by our own client, so I treated it as a patch, not a plan rewrite. |
| 2 | SearchNear "Searching the whole country" status is now untrue | low | patch | Confirmed: no-near searches box the default center first. Copy fix. |
| 3 | Out-of-state home areas with Illinois namesakes ("Lockport, NY") resolve to Illinois | false | — | Live: "Lockport, NY", "Plainfield, NJ", "Burbank, CA" with `areasOnly` all resolved to the right state; Photon weighs the state term. |
| 4 | Plan bookkeeping doesn't record the R3 / settings-route change | false | — | Names no code defect; Implementation Notes updated anyway. |
| 5 | `photonLabel` gives "Illinois, IL" for a state-level result | low | patch | Confirmed: dedupe compares the full name before abbreviating. Direct correction. |
| 6 | Retrying non-OK responses leaves their bodies unread; JSON-parse retry isn't in Design Notes | low | patch | Body release: one-line fix. JSON-parse retry was added on purpose (live probes saw unreadable replies) and is noted under Implementation Notes. |
| 7 | Cached `away` / order belongs to the first searcher in a 0.1° cell | low | defer | Pre-existing (old key had the same rounding). Logged in deferred-work.md. |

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

- Review of the implementer's report (orchestrator): the box-first rule made the Settings home-area lookup answer "Peoria, IL" with a Chicago street on the live server. Fixed in code, not by changing the matrix: `searchPlaces(…, { areasOnly: true })` adds `osm_tag=place` to both requests, and `src/app/api/settings/route.ts` uses it. The box still comes first, and live checks show "Peoria, IL" and "60439" resolve correctly. Added a unit test for it.
