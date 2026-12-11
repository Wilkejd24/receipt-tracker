---
title: 'Staff see a calmer Mileage tab with visible trip actions'
type: feature
ticket: '3'
created: '2026-12-11'
status: draft
baseline_revision: '67d6c268575e82366685f32086ebe7e14d84c7df'
route: full
route_source: auto
risk: low
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context:
  - _bmad-output/epic-settings-mileage/tickets/story-staff-see-a-calmer-mileage-tab-with-visible-trip-actions.md
  - _bmad-output/ux-settings-mileage/EXPERIENCE.md
  - _bmad-output/ux-settings-mileage/mockups/04.png
  - _bmad-output/ux-settings-mileage/mockups/09.png
  - src/app/(app)/mileage/page.tsx
  - src/components/MileageManager.tsx
  - src/components/TripSheet.tsx
  - src/components/SwipeRow.tsx
  - src/lib/money.ts
  - src/app/api/settings/route.ts
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** SM-5, SM-6; INV-4

**Problem:** The Mileage tab repeats the + button's "Log a trip", spreads the period over six chips, hides the report behind a toggle, lists trips by purpose with no route or dollars, and shows a paragraph-long rate reminder. Repeat and Delete are swipe-only, with a "Remove this trip" link floating over the sheet.

**Approach:** Rebuild the tab body in `MileageManager` per mockup 04 (rate line, summary card with period dropdown and Make report, route-first rows, skeleton and empty states) with a report bottom sheet; give story 1's `TripSheet` edit mode Repeat today and Delete trip buttons with in-sheet errors (mockup 09), and remove usual trips from the trip sheet. Rate check and no-rate data already come from `GET /api/mileage`; the only server change is an `anyTrips` flag there.

## Boundaries & Constraints

**Always:** INV-4 — every new or changed control is ≥44px tall and all text ≥12px at 390px. Money stays integer cents, shown with `formatCents`; the summary total stays the server's once-rounded `summary.cents`. The rate check line is computed only from `GET /api/mileage`'s existing `rateCheck` (null for staff) and `rates`. Swipe actions stay as shortcuts and every swipe action also exists in the trip sheet.

**Decisions (user, 2026-12-11):**
- The report sheet's "Send reports to" link goes to `/settings/reports`. Story 2 owns that page and merges before story 3, so the route exists.
- Scope change: the trip sheet drops the "Your usual trips" chips and the "Save as a usual trip" link with its inline name field; `MileageManager` stops passing `frequent` and `history` to `TripSheet`. The `frequent_trips` table, its columns and all saved rows stay (no migration, no drop); the API may keep returning them.
- The first-trip message reads exactly "Log your first trip. It'll show up here." This replaces the ticket's wording (user decision, 2026-12-11).

**Never:** No change to `src/app/(app)/settings/**`, `MileageRates.tsx`, `ProfileForm.tsx`, settings/org APIs or the `GET /api/settings` contract (story 2, ticket 2 — read only). No Mileage rate page or "Still correct" (story 2). No change to place search or new-trip suggestions beyond the decision above (story 1, ticket 1). No change to report contents, export formats, email body or `/api/mileage/export|email`. No schema change or migration; `frequent_trips` untouched. No `window.prompt`/`window.alert`/`window.confirm` added; no floating links over sheets.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| SM-5a | Row text | Trip Church → "St. Mary’s Hospital, 123 Main St, Peoria, IL", purpose "Hospital visit", round trip, 12.4 mi, rate 0.70 | Title "Church → St. Mary’s Hospital"; meta "Hospital visit · round trip"; right "12.4 mi" over "$8.68" | — |
| SM-5b | No route | Trip with no start or no end | Title = purpose, else "Trip"; meta "round trip" only when round trip | — |
| SM-5c | Unrated row | `rateX10000` null | "No rate" in place of dollars | — |
| SM-5d | Range label | This month on 2026-12-11 | "Dec 1 – 11" (end clamped to today); Last year → "Jan 1 – Dec 31, 2025"; All → first–last trip date, none when no trips | — |
| SM-5e | Rate check | Admin, `rateCheck.due`, current 7000 | One amber line "Is $0.70 still the IRS rate?" + Check → `/settings/mileage` | `current` null → use newest rate |
| SM-5f | Staff | Staff, rate check due | No rate check line | — |
| SM-5g | No rate | `rates` empty | "No mileage rate yet. Trips save; dollars show once it’s set." + "Set rate" (admin, `/settings/mileage`) or "Ask your admin" (staff) | — |
| SM-5h | No trips ever | `anyTrips` false | "Log your first trip. It'll show up here." + Log a trip | — |
| SM-5i | Empty period | Trips exist, none in period | "No trips in this period." + Log a trip | — |
| SM-5j | Report email | Email available, no report address | Report sheet's Email row reads "Add where reports go in Send reports to", linking `/settings/reports` | Email not available on the server → Email row hidden, as today |
| SM-6a | Repeat today | Tap Repeat today in edit sheet | POST copy of the stored trip (labels, coords, miles, round trip, purpose) dated today; sheet closes; list reloads | Non-2xx/network → `role="alert"` in sheet, sheet stays open |
| SM-6b | Delete | Delete trip → inline "Delete this trip?" → Delete | DELETE; sheet closes; list reloads | Failure → alert in sheet, trip still listed |
| SM-6c | Swipe Delete | Swipe row, Delete | Opens the edit sheet at the delete confirm step | As SM-6b |
| SM-6d | Swipe Repeat | Swipe row, Repeat today | Same POST as SM-6a | Failure → one `role="alert"` line above the list |
| Scope | No usual trips | New trip sheet, user with saved quick-fills and past trips | No "Your usual trips" chips, no "Save as a usual trip" link; `frequent_trips` rows still in the DB and in `GET /api/mileage` | — |

</frozen-after-approval>

## Code Map

- `src/components/MileageManager.tsx` -- the whole tab body; rebuild. Keep: `load`, `OPEN_TRIP_EVENT` listener, `startWithNewTrip`, `exportUrl`, `/api/settings` read of `emailAvailable` + `settings.reportEmails` (read only), `emailReport`, `rates` passed to `TripSheet`. Remove: top "+ Log a trip" button (l.101), long rate alert + `confirmRate` (l.107–118), period chips (l.120–125), report toggle (l.140–163), floating "Remove this trip" (l.198–200), `window.confirm` in `remove`, `frequent` state + `Freq` import, and the `frequent`/`history` props to `TripSheet`. `loadHistory`/`history` lose their only consumer: remove them, unless Open Question 1 keeps `history`. `dateParts` date box stays.
- `src/components/TripSheet.tsx` -- edit mode (`trip` set): add Repeat today + Delete trip under Save changes in the footer, with inline delete confirm and errors in the existing `err` alert. New props `onRepeat?: () => Promise<string | null>`, `onDelete?: () => Promise<string | null>`, `confirmDelete?: boolean`. Remove props `frequent`, `history`; remove `usual`, `fill`, `chosen`/`setChosen` (and its calls in `setEnd`/`swap`), the "Your usual trips" block (l.262–274), `naming`/`usualName`/`usualMsg`/`saveUsual` and the footer block (l.334–348), the `Freq` export, the `usualTrips`/`UsualTrip` import. Keep `pill` (One way/Round trip, date), `endFrom`, `num`, route card, suggestions, place search, miles guard, save.
- Story 1 behaviour re-check: `history` also feeds `recentPlaces(history)` (Recent section of place search, SM-8) and `lastStopToday(history, today())` (the "last stop today" suggestion, SM-7). Without `history`, both are empty. See Open Question 1. Nothing else in the sheet reads `frequent` or the usual-trip state: the route request, swap, suggestions, Here, centre and save do not depend on them.
- `src/lib/usual-trips.ts` -- `usualTrips`, `UsualTrip`, `QuickFill` become dead: remove them. Export `short` and `routeLabel` (already "A → B" by short names, else purpose) for the row title. Keep `PastTrip`, `Ends`, `recentPlaces`, `lastStopToday`.
- `tests/usual-trips.test.ts` -- delete the `usualTrips` describe block and the `quick`/`QuickFill` helpers; keep the `recentPlaces`/`lastStopToday` tests.
- Left in place on purpose (table and API kept): `frequent_trips` schema, `listFrequent`/`saveFrequent`/`removeFrequent` in `src/lib/mileage.ts`, `POST /api/mileage/frequent`, `DELETE /api/mileage/frequent/[id]`, and `frequent` in `GET /api/mileage`. They have no UI caller after this change.
- `src/app/api/mileage/route.ts` GET -- add `anyTrips` (true if `trips.length` or the user has any trip). `rateCheck` (admin-only, `{due, current, …}`), `rates`, `isAdmin` already there: reuse, don't reshape.
- `src/lib/mileage.ts` -- add `hasTrips(userId)` (one `select id … where userId limit 1`); move `formatRate` into the new view module and re-export it here so `mileage-report.ts` is untouched.
- `src/lib/mileage-view.ts` (new, client-safe, no DB) -- `formatRate`, `rowMeta(trip)`, `rowCents(trip)` = `Math.round(totalMilesX100 * rateX10000 / 10000)` or null, `rangeLabel(from, to, today, trips)`. Row title is `routeLabel(trip, "Trip")` from `usual-trips.ts`.
- `src/lib/money.ts` -- `formatCents` reused, unchanged.
- `src/components/MileageRates.tsx` -- read only: already has "My rate is current" (confirm), so dropping the tab's confirm button loses nothing.
- `/settings/mileage` (exists) -- Check and Set rate; `/settings/reports` (story 2) -- Send reports to.

## Tasks & Acceptance

**Execution:**
- [ ] `src/lib/mileage-view.ts`, `src/lib/mileage.ts`, `src/lib/usual-trips.ts` -- pure row/range/rate helpers; `formatRate` moved and re-exported; `hasTrips`; export `short`/`routeLabel`; remove `usualTrips`/`UsualTrip`/`QuickFill` -- client needs the helpers without the DB; scope decision.
- [ ] `src/app/api/mileage/route.ts` -- `anyTrips` in GET -- SM-5 no-trips-ever.
- [ ] `src/components/MileageManager.tsx` -- rate/no-rate line; summary card (period `<select>`: This month, Last month, This year, Last year, All, Custom dates; Make report; total; "miles · trips · range"; existing unrated note); custom-dates bottom sheet; report bottom sheet (PDF, Excel, CSV, Email, `/settings/reports` link); route-first rows with dollars; cold-load skeleton (card + 4 rows); both empty states with Log a trip and the decided first-trip text; stale-response guard on `load`; repeat/remove returning an error string; swipe wiring per SM-6c/d; stop passing `frequent`/`history` -- SM-5, SM-6, scope decision.
- [ ] `src/components/TripSheet.tsx` -- edit-mode actions and inline delete confirm; remove usual-trip chips and Save as a usual trip -- SM-6, scope decision.
- [ ] `tests/usual-trips.test.ts` -- drop `usualTrips` tests -- the chips are gone.
- [ ] `tests/mileage-tab.test.ts` (new) -- matrix rows SM-5a–e via helpers; GET `/api/mileage` `anyTrips`, `rateCheck` null for staff / present for admin, and `frequent` still returned with saved rows intact (mock `@/lib/api` `currentUserId` + `currentUser`, as `tests/trip-places-routes.test.ts` does).

**Acceptance Criteria:**
- SM-5: WHILE the person has trips, the tab shall show no Log a trip button (the + button remains).
- SM-5: WHEN the period changes, total, miles, count, range and rows shall reflect only the new period, and a late response for an old period shall be ignored.
- SM-5: WHEN Make report is tapped, a bottom sheet shall offer PDF, Excel, CSV and Email for the shown period, using today's export URLs.
- SM-5: WHILE the first response is pending, the tab shall show the summary card and 4 skeleton rows.
- SM-6: WHEN a row is tapped, the trip sheet shall open in edit mode with that trip's values and show Repeat today and Delete trip; no floating link appears.
- Scope: WHEN any trip sheet opens, it shall show no usual-trip chips and no Save as a usual trip control, and From/To, suggestions, place search, distance and Save shall work as story 1 built them.
- INV-4: At 390px no text on the tab, report sheet, custom-dates sheet or trip sheet is under 12px and every control is ≥44px.

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Design Notes

- **Dropdown:** a native `<select>` styled as the mockup's pill (≥44px, 16px text) — accessible and no popover code. Choosing "Custom dates" opens a bottom sheet with From/To and "Show trips"; cancelling it with no earlier custom range returns to the previous period. While Custom is active, the range in the total line is a button that reopens the sheet (a `<select>` doesn't re-fire on the same value).
- **Bottom sheets** follow `StatusSheet.tsx`: backdrop, `role="dialog"`, body scroll lock, Escape closes, focus into panel and back to the opener.
- **Make report** shows only when the period has trips (as today). Email row: address set → "Email" button + "Sends to …, with a copy to you."; result in a `role="status"` line in the sheet.
- **Row dollars** are display-only per-trip rounding; the card total stays `summary.cents` (rounded once), so rows may differ from the total by a cent, as the report already allows.
- **Repeat today** copies the stored trip, not unsaved edits in the sheet — "a copy of the trip". Body is today's `repeat()` body; it now checks `res.ok`.
- **Delete confirm** is inline in the sheet (Delete trip → "Delete this trip?" with Delete / Keep, both ≥44px), replacing `window.confirm`. Swipe Delete opens the sheet at that step so errors have one home.
- **Edit sheet header** stays story 1's full-screen sheet titled "Edit trip"; EXPERIENCE.md ("full-screen views for typing") wins over the mockup's half-sheet framing.
- **Rate line copy** is one line regardless of `newYear`/`daysSince`; the IRS link and confirm live on the Mileage rate page.
- **Dead code:** removed — `usualTrips`/`UsualTrip`/`QuickFill`, their tests, the sheet's usual-trip state and `Freq`. Left — the `frequent_trips` lib functions and API routes (user kept the table and API), and `TripSheet`'s own `tripCents` (works from typed miles).

## Open Questions

1. **Keep passing `history` to the trip sheet?** The scope change says stop passing `frequent` and `history`, but `history` also feeds story 1's Recent places in place search (SM-8) and the "last stop today" suggestion (SM-7, Flow 3 chained trips). Dropping it empties both.
   - A — Keep `history` and drop only `frequent`. Recent places and last stop today keep working, and usual trips are still gone.
   - B — Drop `history` as stated. The trip sheet loses Recent places and the last-stop suggestion. `recentPlaces`/`lastStopToday` and the tab's year-of-trips fetch become dead and are removed. This takes back part of story 1's SM-7/SM-8.
   - C — Drop the prop, and `TripSheet` fetches its own last year of trips. Behaviour is the same as A, at the cost of one extra request each time the sheet opens.

## Verification

**Commands:**
- `npx vitest run tests/mileage-tab.test.ts tests/mileage.test.ts tests/usual-trips.test.ts` -- expected: pass
- `npm test && npm run typecheck && npm run lint` -- expected: pass
- `npm run db:generate` -- expected: no schema changes

**Manual checks:**
- Playwright at 390px (dev server, `/api/mileage` real or stubbed): the ticket's Verification table — layout, Last month, Make report → PDF, rate check admin vs staff (two sessions), new-user empty state with the decided text, Repeat today, Delete, Delete with a stubbed 500 (error in sheet, trip still listed), and the INV-4 measurement script over the tab, both bottom sheets and the edit sheet.
- New trip sheet: no usual-trip chips or Save as a usual trip; Church/Home/Here suggestions, place search, distance and Save still work.
