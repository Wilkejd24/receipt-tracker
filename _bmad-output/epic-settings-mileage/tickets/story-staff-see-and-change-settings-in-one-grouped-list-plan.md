---
title: 'Staff see and change settings in one grouped list'
type: feature
ticket: '2'
created: '2026-12-11'
status: built
baseline_revision: '67d6c268575e82366685f32086ebe7e14d84c7df'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/epic-settings-mileage/tickets/story-staff-see-and-change-settings-in-one-grouped-list.md
  - _bmad-output/epic-settings-mileage/tickets/story-staff-see-and-change-settings-in-one-grouped-list-winston-review.md
  - _bmad-output/ux-settings-mileage/EXPERIENCE.md
  - _bmad-output/ux-settings-mileage/ux-epic-settings-mileage.md
  - _bmad-output/ux-settings-mileage/mockups/01.png
  - _bmad-output/ux-settings-mileage/mockups/02.png
  - _bmad-output/ux-settings-mileage/mockups/03.png
  - src/app/(app)/settings/page.tsx
  - src/app/api/settings/route.ts
  - src/lib/org.ts
  - src/lib/settings.ts
  - src/lib/status.ts
  - src/components/PlaceSearch.tsx
  - src/components/MileageRates.tsx
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** SM-1, SM-2, SM-3, SM-4; INV-2, INV-4

**Problem:** Settings is one long page of stacked forms. It shows no current values and flags nothing that needs action. Home is a typed "home area" that the server geocodes, and there is no way to set the church place (story 1 only reads `church` and `homePrecision`).

**Approach:** Replace the page with a server-rendered grouped hub of value rows, with an amber dot and words where action is needed. Each form moves to its own `/settings/*` sub-page, which returns to the hub after it saves. Rebuild `/settings/mileage` per mockup 03. Add the write side of TD-2 and TD-4: an admin-only `PUT /api/org/church`, and a picked-place `home` field with a precision on `PUT /api/settings`, both set through story 1's `PlaceSearch` in `mode="saved"`.

## Boundaries & Constraints

**Always:** INV-2: the church is written to the caller's own org, home only to the caller's `settings` row, and no id ever comes from the body or the URL. INV-4: rows and controls are at least 44px (rows 56px), and text is at least 12px. Every amber dot has words next to it. `GET /api/settings` keeps `settings.reportEmails` and `emailAvailable` exactly as they are, and new fields may only be added. `/settings/mileage`, `/settings/accounts` and `/settings/organization` keep their paths, and the Mileage rate page stays at `/settings/mileage` (story 3 links there). Staff who open an admin sub-page are redirected to `/settings`. Money and rates are formatted with the existing helpers.

**Decisions (2026-12-11, owner):**
- Home precision: a result with a house number, a named place, or a street with no house number is "address" (Home chip offered, trips print "Home"). Only a city, ZIP or larger area (`osm_key` place/boundary, or type city/district/locality/county/state/country, or any `areasOnly` result) is "area". This overrides Winston's lean (review item 12).
- App status dot: only receipt reading not set up (and not in test mode), storage not persistent, and low disk count as problems. Email not set up shows on the status page but raises no dot.
- Empty church address: the admin hub shows "Add" with an amber dot, and the row moves to the top of Church admin, like Home.
- Here picked as Home with no street label (the reverse lookup found only a city, or failed): save it with precision "area" and the city as its label. The hub then shows the city, there is no Home chip, and trips are not relabelled "Home". With no city either, the Here row can't be picked in saved mode.
- Church Here pick needs a street (user confirmed 2026-12-11): on the Church address page, a Here pick with no street or place label (only a city, or nothing) is not saved, and the Here row stays disabled; typing an address in search still works. Home keeps SM-4j (a city-only Here saves as "area").
- Fixed routes: `/settings/mileage` (rate page, Still correct) and `/settings/reports` (Send reports to). Story 3 links its report sheet's "Send reports to" to `/settings/reports`; story 2 merges before story 3.

**Never:** No migration (INV-1: the TD-1 columns exist, and `db:generate` stays empty). Don't touch `MileageManager.tsx`, `TripSheet.tsx` or `src/app/(app)/mileage/` (story 3, ticket 3). The Mileage-tab rate-check and no-rate lines belong to story 3. Don't change the content of `OrgManager` or `AccountsManager`, or how account suggestions use the role title. The place-search view's behaviour belongs to story 1, and only the additive `precision` passthrough is allowed. No church clearing and no `DELETE` route. No second geocode on save. No `window.prompt` or `window.alert`.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| SM-4a | Church set | Admin `PUT /api/org/church` `{label:"1200 W Main St, Peoria, IL", lat:40.6936123, lon:-89.5889456}` | 200 `{church}`; org row stores 40.69361, -89.58895; members' `GET /api/settings` `church` updated | Bad body → 400 "Invalid data" |
| SM-4b | Church 403 | Staff calls the same | 403 "Only an admin can do that."; church unchanged | — |
| SM-4c | Bare word | `label: "home"` on church or home | 422; nothing written | — |
| SM-4d | Home address | `home:{…, precision:"address"}` | All four home columns set; hub "Set · private"; Home chip offered | — |
| SM-4e | Home area | ZIP/city result (`precision:"area"`) | Hub shows the label (city); no Home chip; trips not relabelled | — |
| SM-4i | Church empty | Admin, no church set | Church address row "Add" + amber dot, first in Church admin | — |
| SM-4j | Here as Home, no street | Saved-mode Here pick where `here.label` is empty and `here.area` is "Peoria, IL" | Saved with label "Peoria, IL", precision "area"; hub shows the city; no Home chip | `here.area` empty too → Here row disabled |
| SM-4k | Here as Church, no street | Saved-mode Here pick on the Church address page where `here.label` is empty (`here.area` "Peoria, IL" or empty) | Not saved; Here row disabled; `savedHerePick(…, {requireStreet: true})` returns null | Search for the address instead |
| SM-4f | Home cleared | `home: null` | label, lat, lon, precision all null; hub "Add" + amber dot | — |
| SM-4g | Home untouched | Body without `home` (Profile save) | Home columns unchanged | — |
| SM-4h | Precision from Photon | housenumber; named POI; street with no house number; `place`/`boundary`/city/postcode; `areasOnly` | address; address; address; area; area | — |
| INV-2 | Two homes | Users A and B set different homes | Each GET returns only its own home; church shared within the org only | — |
| SM-3a | Backup | Admin with data, last backup 41 days ago | Backup row first in Church admin, dot, "41 days ago" | Never backed up → "Never" + dot |
| SM-3b | Rate due | `rateReminder(...).due` true, admin | Mileage rate row dot + "$0.70 a mile", moved to top; staff row plain | No rates → admin "Not set" + dot |
| SM-3c | Status | Receipt reading not set up (not mock), storage not persistent, or low disk | App status dot + "N problems"; else "All working"; email not set up alone → "All working", no dot | — |
| SM-2 | Save error | Report email "bad@" | Error in `role="alert"` above Save; fields keep values; stays on page | — |

</frozen-after-approval>

## Code Map

- `src/app/(app)/settings/page.tsx` -- rewrite as the hub (server component, `force-dynamic`, no skeleton). Keep `publicOrigin()` and move it to the share page.
- `src/lib/settings-hub.ts` (new) -- pure `hubModel(input)` → ordered groups and rows `{id, label, value, href|null, attention}`. This holds the ordering, dot and value rules so they can be unit-tested without a browser. Inputs come from `getSettings`, `getChurch(orgIdOf)`, `listMembers(me.orgId)`, `listChartYears`, `listRates` + `rateForDate` + `rateReminder(getRateCheckedAt, …, getCheckMonths)`, `getStatus` + `backupNudge`, `hasShareKey`.
- `src/components/SettingsRow.tsx` (new) -- row and group card per mockups 01–02: icon tile, label, value, amber dot, chevron only when `href`. Also a `SubPage` wrapper with the "‹ Settings" back link and title.
- `src/lib/status.ts` -- add `statusProblems(s): string[]`: receipt reading not set up and not mock, storage risk, `diskWarning`; never email and `backupAgeDays(lastBackupAt, now)`. Leave `backupNudge` as it is.
- `src/components/StatusCard.tsx` -- add the "Maps" row: "Photon (places) and OSRM (driving distance)" (SM-2).
- New sub-pages under `src/app/(app)/settings/`: `profile` (name, role; `PUT /api/settings` `{displayName, roleTitle}`), `password` (`PasswordCard` body), `reports` (`reportEmails`; the existing 422 message from `parseEmailList`), `share` (`ShareKeyCard`, unchanged), `home`, admin-only `church`, `backup` (`BackupCard`), `status` (`StatusCard`).
- `src/components/ProfileForm.tsx` -- reduce to name and role. Drop the home area and report email fields, and save then go to the hub. `ReportEmailsForm` follows the same pattern. Save error goes above Save.
- `src/components/SavedPlacePage.tsx` (new, client) -- shared by `home` and `church`: current value, "Change"/"Add" opens `PlaceSearch mode="saved"` (title "Your home address" / "Church address"). It opens at once when empty (Flow 5). Home also gets "Remove home address". A pick PUTs and then goes to `/settings`.
- `src/components/useHere.ts` (new) -- the geolocation + `/api/geo/where?mode=here` → `HereState` logic copied from `TripSheet.tsx:96-112`. TripSheet itself stays as it is.
- `src/components/PlaceSearch.tsx` -- additive only: `Result` and `PickedPlace` get optional `precision`. A result pick passes it through. A Here pick in saved mode goes through a pure `savedHerePick(here, saved)` in `src/lib/places.ts`. With a street or place label it returns `precision:"address"`. With only a city it returns the city as the label and `precision:"area"`. With neither it returns null, which disables the row. It never returns "My location" (Winston 9, owner decision).
- `src/lib/geo.ts` -- `photonPrecision(props)` next to `photonParts`. `Place.precision` is set in `searchPlaces`, and is always "area" when `areasOnly`. `areasOnly` stays.
- `src/lib/org.ts` -- `setChurch(orgId, {label, lat, lon})`. `src/lib/settings.ts` -- the `updateSettings` patch gains `homePrecision`.
- `src/lib/places.ts` (new, small) -- shared zod `savedPlaceBody` (trimmed label 1–200, refuses "church"/"home" in any case, finite lat/lon in range) and `round5`. The same rule as `mileage.ts` `coord()`, which may be exported and reused.
- `src/app/api/org/church/route.ts` (new) -- `PUT`: `denyUnlessAdmin()`, then `(await currentUser())!.orgId` (mirrors `api/org/route.ts`), validate, `setChurch`.
- `src/app/api/settings/route.ts` -- PUT: remove `homeArea` and the `searchPlaces` import. Add `home: savedPlaceBody.extend({precision: enum}) | null`, optional. GET is unchanged.
- `src/components/MileageRates.tsx` -- rebuild for mockup 03. "Rate now" card from `rateForDate(today)`, else the newest. IRS check card: "Checked with the IRS {date}", See IRS rate ↗, Still correct (`POST /api/mileage/rates/confirm`), and "Remind me every" (`/interval`). "Earlier rates" list. "+ Add a new rate" bottom sheet (rate, start, optional end). Tapping a rate opens the same sheet with Remove, so editing still works. `readOnly` for staff shows the card and history only. Page `/settings/mileage/page.tsx`: back link "‹ Settings" for admins. Staff keep their current back link.
- Tests: `tests/trip-places-routes.test.ts` style (temp `DATA_DIR`, `vi.mock("@/lib/api")`). The new mock must give `currentUser` with a role and a role-aware `denyUnlessAdmin`.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/places.ts`, `src/lib/org.ts`, `src/lib/settings.ts` -- shared schema, `round5`, `setChurch`, `homePrecision` patch -- SM-4, Winston 3/4.
- [x] `src/app/api/org/church/route.ts`, `src/app/api/settings/route.ts` -- church PUT; three-state `home`; drop `homeArea` -- SM-4, INV-2.
- [x] `src/lib/geo.ts`, `src/components/PlaceSearch.tsx` -- `photonPrecision` and the passthrough -- SM-4 precision.
- [x] `src/lib/status.ts`, `src/lib/settings-hub.ts`, `src/components/SettingsRow.tsx`, `src/app/(app)/settings/page.tsx` -- hub with groups, values, dots and needs-action order -- SM-1, SM-3.
- [x] Sub-pages `profile`, `password`, `reports`, `share`, `home`, `church`, `backup`, `status`, plus `ProfileForm`, `SavedPlacePage`, `useHere`, `StatusCard` -- SM-2, SM-4.
- [x] `src/components/MileageRates.tsx`, `src/app/(app)/settings/mileage/page.tsx` -- mockup 03 -- SM-3.
- [x] `src/lib/places.ts`, `src/components/PlaceSearch.tsx` -- `savedHerePick` and its use in saved mode; test in `tests/settings-places-routes.test.ts`: street label → address; empty label with area → area with the city label; both empty → null -- SM-4j.
- [x] `tests/settings-places-routes.test.ts` (new), `tests/settings-hub.test.ts` (new), `tests/geo.test.ts` (extend) -- every matrix row: SM-4a–h, INV-2, SM-3a–c via `hubModel`, and the `photonPrecision` fixtures (house number, named POI and bare street → address; city, ZIP, `areasOnly` → area), and `statusProblems` (email not set up alone → none).

**Acceptance Criteria:**
- SM-1: WHEN an admin opens `/settings`, the system shall show the identity card, then Church admin, Mileage and reports, This phone, and Your login, in that order. Staff see the same without Church admin, and their Mileage rate row has no chevron.
- SM-2: WHEN a sub-page save succeeds, the system shall go to `/settings`, and the row shall show the new value.
- SM-3: WHEN an admin taps Still correct, the system shall record today's date on the org, and both the hub dot and `GET /api/mileage` `rateCheck.due` shall clear for every admin.
- SM-3: WHEN an admin taps "+ Add a new rate", the system shall open a bottom sheet with rate, start and optional end.
- INV-4: WHEN the hub and every sub-page are measured at 390px, the system shall show no text under 12px and no control under 44px.

## Implementation Notes

- Church Here pick (SM-4k): `savedHerePick` takes `{requireStreet}`; `PlaceSearch` passes it through a `requireStreet` prop, set by `SavedPlacePage` for the church only.
- "Rate now" uses the server's date: `/settings/mileage/page.tsx` passes `todayIso()` to `MileageRates` as `today`, which picks the current, earlier and starting-later rates with it (the same date as the hub and `GET /api/mileage`). The client `localToday()` is gone.
- "Edit this rate" is a real `<button type="button">` styled like TripSheet's "Change miles" (white, ringed, 44px), not a text link.
- Still correct and "Remind me every" show a `role="alert"` line when the save fails; the select goes back to its previous value.

## Plan Change Log

## Review Triage Log

## Design Notes

- **Winston's review** (full record in the `-winston-review.md` file next to this plan). Org for the church write comes from `currentUser().orgId`, not `orgIdOf`, because `orgIdOf` falls back to the default org. One shared place schema for both routes. The server refuses a bare "Church"/"Home" label. `home` has three states: absent means untouched, null clears all four columns together, and an object sets all four. A partial write is never allowed, because the search-centre fallback needs both coordinates. Precision is decided once, in `geo.ts`, from Photon `housenumber`/`osm_key`/`type`. The client echoes it and the server takes the enum without a second geocode, because a wrong value only affects the owner's own data. No backfill when home changes: past "Home" trips stay "Home", and new trips follow the new precision (INV-3 rule in `mileage.ts` unchanged). No migration.
- **Precision rule** (owner decision, overrides Winston's lean):
  ```ts
  if (p.housenumber) return "address";
  if (["place","boundary"].includes(p.osm_key ?? "") || AREA_TYPES.has(p.type ?? "")) return "area";
  return "address"; // named place, or a street with no house number
  ```
- **Hub values.** Church row: the label's first segment. Home: "Set · private", the label (area), or "Add" + dot. Reports: the address list, truncated, or "Not set". Share menu: "On"/"Off". People: "N people · M invites". Chart: "{newest year} · {active}". Backup: "N days ago" (amber when nudged; "Never" + dot). Rate: "$0.70 a mile". Status: "All working" or "N problems". Empty church: "Add" + dot (admin). Church admin base order is People, Chart, Mileage rate, Church address, Backup, App status. Rows needing action move to the top, keeping their relative order. Only admins see the rate dot (State Patterns: staff see nothing).
- **Duplication.** `useHere` copies TripSheet's ~15 lines instead of extracting from TripSheet, which story 3 is editing in parallel. Consolidate in a follow-up once both have merged.
- **Take the tour** sits under Your login (EXPERIENCE.md IA wins over mockup 02, which shows it under This phone).
- **Route record for story 3:** the Mileage rate page with Still correct is `/settings/mileage`. Send reports to is `/settings/reports` (story 3's report sheet links there; fixed). Other new routes: `/settings/{profile,password,share,home,church,backup,status}`.


## Verification

**Commands:**
- `npx vitest run tests/settings-places-routes.test.ts tests/settings-hub.test.ts tests/geo.test.ts tests/trip-places-routes.test.ts` -- expected: pass
- `npm test && npm run typecheck && npm run lint` -- expected: pass
- `npm run db:generate` -- expected: no new migration

**Manual checks:**
- No Playwright in the repo. With the `run` skill (or an ad-hoc headless browser if one is available), at 390px: the admin and staff hubs match mockups 01–02. Seed `last_backup_at` 41 days back and check the Backup row. Still correct clears the dot. Save a report email and check the hub row. Set the church, then a home street address, then a ZIP, and check the hub values and the trip sheet chips (with `/api/geo/*` stubbed). Run the INV-4 measurement script over the hub and sub-pages.

## Review Triage Log

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | Church "Here" pick with no street label saves the city as the church label with the exact device coordinates; the plan only specified this for Home (SM-4j) | medium | intent_gap, resolved by the user on 2026-12-11 | Verified in `savedHerePick` and `SavedPlacePage.tsx`: church saved a city label with exact coordinates and the area flag was dropped. The user chose: the church page requires a street, and Here stays disabled until one is found. Decision and matrix row SM-4k added; fix applied to the finished code instead of a full rework, at the user's direction. |
| 2 | "Rate now" picks the rate with the phone's date, while the hub and `GET /api/mileage` use the server's | low | patch (promoted by the user) | `MileageRates.tsx` used a client `localToday()`; they can differ near midnight across time zones. The user asked for the server date; `todayIso()` is now passed from the page as a prop. |
| 3 | "Still correct" and "Remind me every" ignore a failed save, so the page reloads as if it worked | low | patch | Verified: the POST result was never checked. Now shows an alert and keeps the old value. |
| 4 | No automated check for INV-4 or the amber-dot-with-words rule | false | rejected | Not a code defect. The plan's Verification names a manual 390px measurement, run on the final code. |
| 5 | Long labels such as "Send from the Share menu" could squeeze their value at 390px | maybe-false | rejected | Unconfirmed layout speculation; the 390px measurement covers it. |
