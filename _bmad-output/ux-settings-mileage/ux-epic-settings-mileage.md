---
title: "Settings and Mileage UX — Receipts & Mileage"
template: ux-epic
companions: [EXPERIENCE.md]
status: final
created: "2026-12-11"
sources:
  - "_bmad-output/ux-audit-receipt-tracker/ux-audit-receipt-tracker.md"
  - "_bmad-output/ux-revamp-proposal/ux-revamp-proposal.md"
  - "_bmad-output/plan-ux-revamp.md"
  - "src/app/(app)/settings/**, src/app/(app)/mileage/page.tsx"
  - "src/components/{MileageManager,TripSheet,PlaceField,SearchNear,MileageRates,ProfileForm,PasswordCard,ShareKeyCard,BackupCard,StatusCard,OrgManager,AccountsManager}.tsx, src/lib/geo.ts, src/lib/usual-trips.ts"
updated: "2026-12-11"
---

# Settings and Mileage UX

## Table of Contents

- [Context and inherited system](#context-and-inherited-system): what's settled, the problems, SM-1 to SM-10
- [Screens and IA](#screens-and-ia): new and changed surfaces
- [Flows and journeys](#flows-and-journeys): log after the drive, repeat, chained trips, rate check, places setup
- [States and edge cases](#states-and-edge-cases): location off, search down, no match, no rate
- [Component and visual deltas](#component-and-visual-deltas): settings row, route card, place search
- [Microcopy and accessibility](#microcopy-and-accessibility)
- [Mockups and visual references](#mockups-and-visual-references): 9 screens
- [System impact and deferred](#system-impact-and-deferred): schema, Photon, OSRM
- [Technical review](#technical-review): TD-1 to TD-8, Winston's decisions for the build
- [Open questions](#open-questions)

## Context and inherited system

Follows the [UX audit](../ux-audit-receipt-tracker/ux-audit-receipt-tracker.md) (all slices shipped) and the [UX revamp proposal](../ux-revamp-proposal/ux-revamp-proposal.md) (built in PR #14). Inherited and not reopened: the Christ Community Church palette and tokens in `src/app/globals.css`; Settings is reached from the Home gear (revamp D2); the + button holds "Log a trip" (R1); mileage keeps its own report (D1); usual-trip chips (R6); no swipe-only actions (R4); text at least 12px in sentence case (R7). There is no `DESIGN.md`, and this work adds no tokens, so none is written. The behaviour contract is [EXPERIENCE.md](EXPERIENCE.md).

**Decisions from the owner (2026-12-11):**
- **SD-1 — Styled mockups:** the look is settled, so the mockups use the revamp palette directly.
- **SD-2 — Saved places:** an admin sets the church address once for everyone; each person may save a private Home address.
- **SD-3 — Logged now or later:** staff sometimes log on the spot and sometimes hours later ("just depends"). So the trip sheet guesses no place; each end offers one-tap suggestions, with Here named so a wrong location is visible.
- **SD-4 — Photon for place search:** chosen by the owner. Driving distance stays on OSRM. Findings from live checks are in [Chosen provider: Photon](EXPERIENCE.md#chosen-provider-photon).

**Problems in the shipped screens:** Settings is one long scroll that mixes profile, an always-open password form, 7 Shortcut steps, admin links, backup and diagnostics. Mileage repeats the + button as a big "Log a trip" slab, shows a paragraph-long IRS reminder to everyone, and hides repeat, edit and delete behind swipes, with "Remove this trip" floating over the sheet. Place search waits 700 ms and 4 letters, shows a status line about where it is searching, names OpenStreetMap, and gives one flat line per result.

| ID | Handle | Requirement |
|---|---|---|
| SM-1 | **Grouped settings** | The Settings hub shall show every setting as a row with its current value, grouped by job. |
| SM-2 | **One job per page** | Each form (profile, password, report email, Share menu key) shall live on its own sub-page. |
| SM-3 | **Attention first** | WHILE a setting needs action, the hub shall show an amber dot and a plain value on its row. |
| SM-4 | **Saved places** | The app shall offer Church (set by an admin) and Home (private to each person) as one-tap places. Reports shall print "Home", never the home street. |
| SM-5 | **Calmer Mileage tab** | The Mileage tab shall show the period total, a report action and the trip list, with no duplicate Log a trip button. |
| SM-6 | **No hidden trip actions** | Tapping a trip shall open a sheet with Save, Repeat today and Delete. |
| SM-7 | **Suggest, don't guess** | WHEN a new trip opens, the app shall offer Here, Church, Home and the last stop today as one-tap choices for each end. See [Trip sheet defaults](EXPERIENCE.md#trip-sheet-defaults). |
| SM-8 | **Search like a maps app** | Place search shall open full screen with Here, saved and recent places ready, and type-ahead results. |
| SM-9 | **Search never blocks** | IF search fails or finds nothing, THEN the person shall still finish the trip with a typed place and typed miles. |
| SM-10 | **Provider behind the server** | The UI shall not name or call the search provider directly. Photon (SD-4) sits behind `/api/geo/*` and must meet the [provider contract](EXPERIENCE.md#provider-contract). |

## Screens and IA

The full surface table is in [EXPERIENCE.md › Information Architecture](EXPERIENCE.md#information-architecture). In short:

- **Settings hub** (SM-1, SM-3): identity card, then **Church admin** (admins only: Backup, People & invites, Chart of accounts, Mileage rate, Church address, App status), **Mileage and reports** (Home address, Send reports to, and for staff a read-only Mileage rate line), **This phone** (Send from the Share menu, Take the tour), **Your login** (Change password, Sign out).
- **New sub-pages** (SM-2, SM-4): Profile, Change password, Home address, Send reports to, Send from the Share menu, Church address, Backup, App status.
- **Changed:** Mileage rate page (current rate first, one-tap IRS confirm, history, Add a rate in a sheet); Mileage tab (SM-5); trip sheet (SM-6, SM-7); Place search, a new full-screen view used by the trip sheet and both address settings (SM-8 to SM-10).
- **Unchanged:** People & invites and Chart of accounts pages keep their content; only their entry rows change.

## Flows and journeys

Six flows are in [EXPERIENCE.md › Key Flows](EXPERIENCE.md#key-flows): log a trip on the spot and later (SM-7, SM-8), repeat a usual trip, chained trips in one day (SM-7), an admin keeping the rate current (SM-3, SM-5), and first-time setup of places (SM-4). The main one is shown below.

```mermaid
flowchart LR
  A[+ › Log a trip] --> B{Usual trip?}
  B -- tap chip --> G
  B -- no --> C[From: tap Church / Home / last stop<br/>or search]
  C --> D[To: tap Here · named place<br/>or search]
  D --> G[Distance strip: 6.2 mi by road]
  G --> H[Date: Today / Yesterday / pick]
  H --> I[Save trip · $]
  G -. route error .-> J[Type the miles] --> H
```

## States and edge cases

The full matrix is in [EXPERIENCE.md › State Patterns](EXPERIENCE.md#state-patterns). The ones that drove the design:

- **Location off or slow:** the Here suggestion is left out. The search view shows Here as unavailable, with a one-line "How to turn it on". This replaces the current warning box. The search centre falls back to Home, then Church.
- **Search down or offline:** saved and recent places keep working while the map service is down, because their coordinates are stored (TD-3). With the phone fully offline the app itself can't load, so "offline" here means the map service, not the phone. "Use as typed" always works.
- **No match:** a hint plus "Use “…” as typed". Results never jump silently from nearby to nationwide; farther results get a "Farther away" heading.
- **Route error:** the distance strip asks for typed miles and focuses the miles input.
- **No rate / rate check due:** one line each. The IRS check shows to admins only.

## Component and visual deltas

No new tokens. New behaviour patterns, all built from existing tokens and the revamp mockups' parts: **Settings row** (value plus amber attention dot), **Route card** (From/To with swap and place tokens), **Distance strip** (sage tint, as in the revamp's success tints), **Period dropdown** (replaces the period chips; settles audit RC-1 for Mileage), **Trip row** (route-first, with dollars), **Place search** view. Rules: [EXPERIENCE.md › Component Patterns](EXPERIENCE.md#component-patterns) and [Place search](EXPERIENCE.md#place-search).

## Microcopy and accessibility

Do and Don't examples are in [EXPERIENCE.md › Voice and Tone](EXPERIENCE.md#voice-and-tone). Key lines: "Here", "6.2 mi by road, one way", "Use “…” as typed", "Is $0.70 still the IRS rate?", "Home address · private", and "our map service" instead of a provider name. Accessibility follows the revamp floor (44px targets, 12px minimum text) and adds combobox and listbox roles, a polite results-count announcement, and focus returning to the route line ([Accessibility Floor](EXPERIENCE.md#accessibility-floor)). Formal WCAG stays out of scope (audit assumption).

## Mockups and visual references

All nine are in [mockups/index.html](mockups/index.html), one PNG per screen. EXPERIENCE.md wins on any conflict.

| # | Screen | Shows | Spec section |
|---|---|---|---|
| [01](mockups/01.png) | Settings, admin | Grouped rows, values, amber Backup row | [Information Architecture](EXPERIENCE.md#information-architecture) |
| [02](mockups/02.png) | Settings, staff | No admin group, read-only rate, private Home | [Information Architecture](EXPERIENCE.md#information-architecture) |
| [03](mockups/03.png) | Mileage rate, admin | Current rate, one-tap IRS check, history | [Key Flows](EXPERIENCE.md#key-flows) (Flow 4) |
| [04](mockups/04.png) | Mileage tab | Period dropdown, report link, route-first rows | [Component Patterns](EXPERIENCE.md#component-patterns) |
| [05](mockups/05.png) | Log a trip | One-tap suggestions under each end, date choices | [Trip sheet defaults](EXPERIENCE.md#trip-sheet-defaults) |
| [06](mockups/06.png) | Place search, before typing | Here, saved, recent | [Place search](EXPERIENCE.md#place-search) |
| [07](mockups/07.png) | Place search, typing | Bold match, address, distance, Use as typed | [Place search](EXPERIENCE.md#place-search) |
| [08](mockups/08.png) | Place search, failures | No match, search down, location off | [State Patterns](EXPERIENCE.md#state-patterns) |
| [09](mockups/09.png) | Tap a trip | Repeat today and Delete in the sheet | [Component Patterns](EXPERIENCE.md#component-patterns) |

## System impact and deferred

- **Schema (additive), for Winston or `bmad-build`:** Church address with coordinates on the organization; Home address with coordinates per user (the existing home-area fields can hold it); start and end coordinates on trips, so recent places work offline and re-searching is unnecessary. The migration must stay additive (AGENTS.md).
- **Search provider (Photon, SD-4), for the build:** swap the Nominatim calls in `src/lib/geo.ts` for Photon behind the same `/api/geo/search` and `/api/geo/where` routes; keep OSRM for `/api/geo/route`. Filter to `GEO_COUNTRIES` and sort by distance on the server, because Photon's location bias alone let results from India and Italy outrank the local match. Make the base URL configurable for a later self-hosted Photon. Rules: [Chosen provider: Photon](EXPERIENCE.md#chosen-provider-photon).
- **Public Photon is best effort:** 2 of 5 quick test requests got no answer. If staff hit the search-down state often, self-host Photon (it is a single Java service with a large data download); that is a decision for Winston.
- **Revamp follow-through:** the trip sheet's `window.prompt` and `window.alert` are replaced, per the revamp's no-hidden-actions principle.
- **Deferred:** offline trip saving (the receipt upload queue doesn't cover trips); a map preview of the route; desktop layouts.

## Technical review

Winston, 2026-12-11. Read against `src/db/schema.ts`, `src/lib/geo.ts`, `src/lib/settings.ts`, `src/app/api/geo/*`, `src/app/api/settings/route.ts` and `tests/geo.test.ts`. The data change and the Photon switch are sound. These decisions fix only what two builders could do differently.

| ID | Handle | Decision |
|---|---|---|
| TD-1 | **One additive migration** | One migration adds nullable columns only: `organizations.church_label`, `church_lat`, `church_lon`; `settings.home_precision`; `mileage_trips.start_lat`, `start_lon`, `end_lat`, `end_lon`; the same four on `frequent_trips`. No backfill, no rename, no drop. Startup migration against live data is safe. |
| TD-2 | **Church place on the org** | Church lives on `organizations`, read via `orgIdOf(userId)`. Every member can read it (as `church` on `GET /api/settings`); only admins write it, through a new `PUT /api/org/church` that calls `denyUnlessAdmin()`. |
| TD-3 | **Coordinates on trips** | Trips and usual trips store the coordinates of each picked end, rounded to 5 decimals. A typed place stores null coordinates. Recent places come from the trips the Mileage page already loads (the last year), newest first, distinct by label. Older trips with no coordinates fall back to a search when tapped, as today. |
| TD-4 | **Home reuses settings** | Home stays in `settings.home_label`, `home_lat`, `home_lon`. `home_precision` is `"address"` or `"area"`; null means `"area"` (every existing row is a city or ZIP). Only `"address"` is offered as the saved place Home; both centre searches. The settings API accepts a picked place `{label, lat, lon, precision}` instead of geocoding a typed `homeArea` itself. |
| TD-5 | **Home stays private** | A trip end picked as Home stores the label "Home", so reports and CSVs print "Home". The street address is returned only to its owner. The admin backup already holds `settings`, so trip coordinates add no new exposure. |
| TD-6 | **Photon behind `geo.ts`** | `searchPlaces` and `reversePlace` call Photon (`PHOTON_URL`, default `https://photon.komoot.io`) with `q`, `lat`, `lon`, `limit=15` and `lang=en`: one request per search, replacing the three-ring Nominatim loop. The server keeps results whose `countrycode` is in `GEO_COUNTRIES`, adds `away`, sorts nearest first, and marks results beyond 45 miles as `far`. Labels come from Photon's `name`, `housenumber`, `street`, `city` and `state`. Remove `NOMINATIM_URL` and the 1.1 s global queue; keep the User-Agent, the 1-hour cache and `OSRM_URL` for `/api/geo/route`. |
| TD-7 | **Timeout, no fallback** | Photon calls time out after 4 s. On a timeout or a non-2xx response the route returns the existing 502 search-down error. There is no retry and no second provider: the next keystroke pause retries naturally. A per-user cap of 60 searches a minute (in memory) protects the public server from a runaway client. |
| TD-8 | **Here label on the server** | `GET /api/geo/where?near=…&mode=here` returns the Here label. The server applies the rule in [Chosen provider: Photon](EXPERIENCE.md#chosen-provider-photon) (saved place within 0.1 mi, else street address, business name only within 30 m), because only the server knows the saved places. |

**Public Photon, for now.** Photon's public server is offered for fair use with no availability promise (from memory of komoot's page; check it before launch). For about a dozen staff that is enough. Self-hosting is a separate Java service with a large data download, which is more than this one-service Railway deployment needs today. **Revisit** if staff report "Search isn't working" more than occasionally; `PHOTON_URL` makes the switch a config change.

**Tests:** rewrite the Nominatim fixtures in `tests/geo.test.ts` as Photon GeoJSON. Cover the country filter (the India/Italy "Panera" case), the far marker, the label build, the Here rule and the 4 s timeout. Update `README.md`'s geo row.

**Slicing order for Sofia:** TD-1 first (every later slice reads its columns). Then TD-6 to TD-8, which are independent of the UI. The UI slices follow: Settings hub, Mileage tab, trip sheet with place search.

## Open questions

None blocking. The return-trip guess and the default start were dropped once SD-3 changed; the sheet suggests instead of guessing.
