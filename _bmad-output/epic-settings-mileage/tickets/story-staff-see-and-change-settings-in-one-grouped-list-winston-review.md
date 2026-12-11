---
title: 'Winston review: write side of TD-2 and TD-4 (story 2)'
date: '2026-12-11'
reviewer: Winston (bmad-agent-architect), run headless
baseline_revision: '67d6c268575e82366685f32086ebe7e14d84c7df'
---

# Winston review: write side of TD-2 and TD-4

How this ran: the `bmad-agent-architect` skill was invoked with a non-interactive request. Customization resolved (no overrides). Since this is a focused whiteboard review and not a design document, no `bmad-facilitate` run was made. The planner wrote this record in Winston's voice, after reading the files below at the baseline revision. It is a faithful condensed record, not a transcript.

Read: `ux-epic-settings-mileage.md` (Technical review), `src/lib/org.ts`, `src/lib/settings.ts`, `src/lib/api.ts`, `src/app/api/settings/route.ts`, `src/app/api/org/route.ts`, `src/lib/geo.ts` (`searchPlaces`, `photonParts`, `reverseHere`), `src/components/PlaceSearch.tsx`, `src/lib/mileage.ts` (`coord`, `end`, the Home rule), `src/app/api/geo/where/route.ts`, `tests/trip-places-routes.test.ts`.

## Draft under review

1. `PUT /api/org/church`: `denyUnlessAdmin()` first. orgId = `orgIdOf(currentUserId())`. zod body `{label, lat, lon}`. New `setChurch(orgId, place)` in `org.ts` rounds to 5 dp. Responds `{church}`. No clearing.
2. `PUT /api/settings` gains `home: {label, lat, lon, precision} | null`. null clears all four columns. Written only for `currentUserId()`. The typed `homeArea` geocode path is removed. GET is unchanged.
3. `Place` gains `precision` from Photon props: `osm_key` "place" or "boundary" → area, else address. A Here pick in saved mode → address. The client echoes it back and the server trusts the enum.

## Findings

1. **Church route shape: keep, with one change.** `PUT /api/org/church` next to `/api/org` is the right home, and so is `denyUnlessAdmin()` before anything is parsed. Change: take the org from `(await currentUser())!.orgId`, as `/api/org/route.ts` already does, and don't use `orgIdOf(currentUserId())`. Both read `users.org_id`, so INV-2 holds either way. But `orgIdOf` falls back to `DEFAULT_ORG_ID` when a user row is missing, and a write path should not have a fallback org. Reads keep `orgIdOf` as story 1 built them.
2. **Admin 403: keep, and test it for real.** `denyUnlessAdmin()` returns 401 when signed out and 403 for non-admins. The existing route tests mock `denyUnlessAdmin` to always return null, so a 403 test needs its own mock that switches on role. The test must show the church row unchanged after the 403. The route is not in `PUBLIC`.
3. **Validation: change. One shared schema, plus a guard on the label.** Define a single `savedPlaceBody` zod schema with label trimmed to 1–200 characters (whitespace collapsed), and lat/lon finite and in range. Use it in both routes so the two can't drift. Round coordinates with the same 5-decimal rule as `mileage.ts` `coord()`, either by exporting it or by a shared `round5`. Add a server guard: refuse a label that is just "Church" or "Home" (any case) with 422. Story 1's review (finding 5) fixed this on the client. The server is the place that keeps a bare saved-place word from being stored as an address. Otherwise a trip to a recent "Home" could match a church whose label is "Home". Return 400 "Invalid data" for a body that doesn't match the schema, as `/api/settings` does now.
4. **`home` on `PUT /api/settings`: keep the field. Change its three-state contract.** `home` absent leaves home untouched (the Profile and Reports pages send partial bodies). `home: null` clears `home_label`, `home_lat`, `home_lon` and `home_precision` together, in one update. `home: {…}` sets all four. Never write some of them: a label without coordinates breaks the search-centre fallback in `/api/geo/search`. Use `z.union([placeWithPrecision, z.null()]).optional()`. The PUT response stays `{ok: true}`, and GET stays byte-for-byte compatible for `reportEmails` and `emailAvailable`.
5. **Removing `homeArea`: keep.** TD-4 says the API takes a picked place "instead of" geocoding. The zod object is not strict, so a stale cached client that still sends `homeArea` has the key dropped. It does not get an error, and home is unchanged. That is acceptable for an installed PWA during one deploy. Keep `searchPlaces`'s `areasOnly` option, because place search's "Change" centre line still uses it.
6. **Owner scope (INV-2): keep.** Home writes go through `updateSettings(userId, …)`, which is keyed by `settings.userId`. No route takes a user id from the body or the URL. Add a test: two users set different homes, and each GET returns only its own.
7. **Additive schema (INV-1): keep.** Every column is already there from TD-1 (`church_*`, `home_precision`). This story adds no migration, and `npm run db:generate` must produce nothing. `updateSettings`'s patch type gains `homePrecision`, which is a type change only.
8. **Where precision is decided: change. Derive it on the server in `geo.ts`, from Photon's `type` as well as `osm_key`.** Add `photonPrecision(props): "address" | "area"` next to `photonParts`, and set `Place.precision` in `searchPlaces`. `areasOnly` results are always area. From memory of Photon's GeoJSON (check it against a live response or the fixtures): `type` is one of house, street, locality, district, city, county, state, country or other, and ZIP codes come as `osm_key` "place" with `osm_value` "postcode", or as "boundary" with "postal_code". Lean rule:
   - **address:** `housenumber` is present, or the feature is a named POI. A POI is anything that isn't `place`, `boundary` or `highway`, which matches `isBusiness` in `reverseHere`.
   - **area:** `osm_key` is `place` or `boundary`, or `type` is city, district, locality, county, state or country, or the feature has no housenumber and no POI name.
   - **A street with no house number (`highway`, `type: street`)** is the one real judgement call; see item 12.
   The client echoes the value it was given. The server takes it as an enum and does not recompute it. Recomputing would need a second Photon call on save, which fails exactly when search is down. A wrong value from the client only changes the owner's own Home suggestion and their own privacy rule, so nobody else is exposed.
9. **Here in saved mode: keep "address", with one tidy-up.** A GPS fix is a precise point, and precision is about the coordinates, not the words. When reverse lookup fails, PlaceSearch falls back to `here.area` or "My location" for the label. Prefer `here.area` (the city) over "My location", so the Church page and hub never show "My location" as an address. This is a small change in `PlaceSearch`'s saved-mode branch, which story 3 does not touch.
10. **Interaction with INV-3: keep. Leave history alone and note one effect.** `mileage.ts` makes an end "Home" only when `homePrecision` is "address". Clearing home or downgrading it to an area changes only new trips. Past trips keep their stored "Home" label and coordinates. That is correct (no backfill, INV-1 spirit) and needs no code. Known effect: after someone clears an address home, picking that same street as a search result is no longer rewritten to "Home". They have said it is no longer their home, so this is acceptable. Write it down; don't build anything for it.
11. **Clearing the church: keep "no clear" for this story.** The story asks for set only. An admin fixes a wrong church by picking another place. Clearing would mean every trip sheet loses the Church chip, which is a product call that nobody has asked for. Don't add `DELETE` speculatively.
12. **Human decision: what a street with no house number, or a named place picked as Home, counts as.** Option A treats it as "area": no Home chip, no "Home" relabelling, and the hub shows the label. Option B treats it as "address": a Home chip that may sit a few hundred metres off, and trips to it print "Home". My lean is A for a bare street and "address" for a named POI with a street (an apartment complex). The ticket only names "street address" → address and "city or ZIP" → area. This is a privacy-versus-convenience call for the owner, not a technical one.

## Verdict summary

| # | Item | Verdict |
|---|------|---------|
| 1 | Church route, org from `currentUser().orgId` | change |
| 2 | 403 for non-admins with a role-aware test | keep |
| 3 | Shared schema, 5-dp rounding, refuse bare "Church"/"Home" label | change |
| 4 | `home` absent / null / object, all four columns together | change (contract made explicit) |
| 5 | Drop `homeArea` | keep |
| 6 | Owner scope by `userId` | keep |
| 7 | No migration | keep |
| 8 | `photonPrecision` in `geo.ts` on Photon `type` + `osm_key`; client echoes it | change |
| 9 | Here = address; prefer area over "My location" | keep, with tidy-up |
| 10 | No backfill when home changes | keep |
| 11 | No church clearing | keep |
| 12 | Bare street / named place as Home | human decision |

## Owner decisions after the review (2026-12-11)

- **Item 12, decided (b), overriding Winston's lean:** a street with no house number and a named place both count as precision "address". Only a city, ZIP or larger area counts as "area". Rule: house number → address; `osm_key` place/boundary or type city/district/locality/county/state/country (and every `areasOnly` result) → area; everything else → address.
- App status dot: only receipt reading, storage and low disk; email not set up raises no dot.
- Empty church address: "Add" with an amber dot, first in Church admin.
