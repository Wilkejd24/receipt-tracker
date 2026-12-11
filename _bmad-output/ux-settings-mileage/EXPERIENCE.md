---
name: Receipts & Mileage — Settings and Mileage
status: final
updated: "2026-12-11"
sources:
  - "ux-epic-settings-mileage.md"
  - "../ux-revamp-proposal/ux-revamp-proposal.md"
  - "../ux-audit-receipt-tracker/ux-audit-receipt-tracker.md"
---

# Settings and Mileage — Experience Spec

Covers the Settings hub and its sub-pages, the Mileage tab, the trip sheet, and place search. No `DESIGN.md` exists. The visual baseline is the Christ Community Church tokens in `src/app/globals.css` and `tailwind.config.ts`, as drawn in [the revamp mockups](../ux-revamp-proposal/mockups/index.html). Mockups: [mockups/index.html](mockups/index.html). If a mockup and this spec disagree, this spec wins.

## Information Architecture

| Surface | Reached from | Purpose | Covers |
|---|---|---|---|
| Settings hub | Home gear | One grouped list of every setting with its current value | SM-1, SM-3 |
| Profile | Identity card on hub | Name and role title | SM-2 |
| Change password | Hub › Your login | Current and new password | SM-2 |
| Home address | Hub › Mileage and reports | Private saved place "Home" | SM-4 |
| Send reports to | Hub › Mileage and reports | Report email addresses | SM-2 |
| Send from the Share menu | Hub › This phone | Upload key and the Shortcut steps | SM-2 |
| People & invites | Hub › Church admin (admin) | Unchanged page (`OrgManager`) | — |
| Chart of accounts | Hub › Church admin (admin) | Unchanged page (`AccountsManager`) | — |
| Mileage rate | Hub › Church admin (admin) | Current rate, IRS check, history, add rate | SM-3 |
| Church address | Hub › Church admin (admin) | Shared saved place "Church" | SM-4 |
| Backup | Hub › Church admin (admin) | Download backup, last-backup date | SM-3 |
| App status | Hub › Church admin (admin) | The current `StatusCard` content | SM-3 |
| Mileage tab | Bottom nav | Period total, report, trip list | SM-5 |
| Report sheet | Mileage › Make report | PDF, Excel, CSV, Email for the period | SM-5 |
| Trip sheet (new) | + › Log a trip; usual-trip chip | Log one trip, see [Trip sheet defaults](#trip-sheet-defaults) | SM-7 |
| Trip sheet (edit) | Tap a trip row | Edit, repeat today, delete | SM-6 |
| Place search | Trip sheet From/To; Home address; Church address | Find a place | SM-8, SM-9, SM-10 |

Hub group order, admin: identity card, Church admin, Mileage and reports, This phone, Your login (Change password, Take the tour, Sign out). Staff see the same order without Church admin. Mileage rate for staff is a plain row under Mileage and reports with no chevron and no page.

Existing routes `/settings/mileage`, `/settings/accounts` and `/settings/organization` keep their paths. New sub-pages are children of `/settings/`.

## Voice and Tone

| Do | Don't |
|---|---|
| "41 days ago" (next to Backup) | "Backup overdue!" |
| "Here" | "Current location (GPS)" |
| "6.2 mi by road, one way" | "Route calculated successfully" |
| "Use “Pnaera Peoria” as typed" | "No results found" |
| "Search isn’t working right now. Your saved and recent places still work." | "Geocoding service error 503" |
| "Is $0.70 still the IRS rate?" | A paragraph about December announcements on the Mileage tab |
| "Home address · private" | "Home area" |
| Name the map service generically: "our map service" | Name a provider in UI copy |

## Component Patterns

| Component | Behavioral rules |
|---|---|
| **Settings row** | One label, one current value, one chevron. Tap opens the sub-page. A row needing action shows an amber dot and the value in amber text. A read-only row has no chevron. |
| **Attention order** | Inside Church admin, rows needing action move to the top of the group. Outside that group the order is fixed. |
| **Sub-page** | One job per page. The page has a back link "‹ Settings" and its own Save button, where it has fields. After Save succeeds, the page returns to the hub, and the hub row shows the new value. |
| **Route card** | Two stacked lines, From and To, joined by a dotted line, with a swap button. Each line opens Place search. A picked saved place shows as a token ("Church", "Home", "Here"). |
| **Distance strip** | Appears when both ends have coordinates. It shows "N mi by road, one way" and an Edit link. Edit focuses the miles input. |
| **Period dropdown** | One control in the summary card: This month, Last month, This year, Last year, All, Custom dates. It replaces the period chips. |
| **Trip row** | Date box, route ("Church → St. Mary’s Hospital", else the purpose), purpose and round trip as meta, miles and dollars on the right. Tap opens the trip sheet in edit mode. Swipe actions stay as shortcuts. |
| **Place search** | Full-screen view, see [Place search](#place-search). |

## Trip sheet defaults

Staff log some trips on the spot and some hours later, so the trip sheet does not guess a place (mockup 5).

- A new trip sheet opens with From and To empty, One way selected, and the date set to Today.
- Under each empty end, the sheet shows up to 4 one-tap suggestions in this order: Here, Church, Home, and the person's last stop today.
- The Here suggestion always names the place ("Here · St. Mary’s Hospital"), so a wrong location is visible before the tap.
- IF the location takes more than 5 s or is off, THEN the sheet shall leave out the Here suggestion.
- A suggestion that equals the other end is not shown for that end.
- WHEN a usual-trip chip is tapped, the app shall replace From, To, miles and round trip with the chip's values.
- WHEN both ends have coordinates, the app shall request the driving distance and fill the miles input.
- The miles input stays editable. The app shall not overwrite a typed miles value until From or To changes.
- The date has three choices: Today, Yesterday, Pick a date.
- Save stays disabled until the trip has miles. When a rate covers the date, Save shows the amount: "Save trip · $8.68".
- "Save as a usual trip" is a text button under Save. It opens an inline name field, not a browser prompt.

## Place search

The provider is not chosen yet. These rules describe what the person feels. [Provider contract](#provider-contract) lists what any provider must supply.

**Before typing** (mockup 6): the view shows, in order: Here, then saved places (Church, Home), then up to 5 recent places with their distance from the person. Each row is one tap, and no row needs a network request.

**While typing** (mockup 7):
- WHEN the query has 2 or more characters and typing pauses for 250 ms, the app shall request results.
- WHILE a request is in progress, the app shall keep the previous results on screen.
- IF a request takes more than 300 ms, THEN the app shall show a thin progress bar under the field.
- WHEN a newer request starts, the app shall discard the response of every older request.
- Each result shows the place name (matched letters in bold), its street address and city, and its distance from the search centre.
- Saved and recent places that match the query appear above provider results.
- The last row is always "Use “<query>” as typed".
- Results within about 45 miles come first, sorted nearest first. Farther results appear under a "Farther away" heading. Results never switch silently from local to national.
- One footer line names the search centre: "Searching near Peoria, IL · Change".

**Search centre:** the phone's location, else the Home address, else the Church address. Change opens a city or ZIP field that applies to this trip only.

**Picking** returns to the trip sheet with focus on the next empty field. The picked label is the short name ("Panera Bread"), with the address kept for the report.

### Provider contract

Any provider must supply:
1. Type-ahead suggestions for partial text, biased to a point, at the rate the rules above produce (about 1 request per typing pause per person).
2. A place name separate from the street address.
3. Coordinates for each result, or a place ID that resolves to coordinates.
4. Driving distance between two coordinates.
5. US coverage that includes businesses and churches by name.

WHERE the chosen provider has no type-ahead (for example, the public Nominatim server's usage policy forbids autocomplete), the app shall search only when the person taps Search on the keyboard. The app shall show the hint "Tap Search to look it up" in that case.

The privacy line in the search view reads: "Places you search are sent to our map service to find them and the driving distance." The admin's App status page names the actual provider.

## State Patterns

| State | Surface | Treatment |
|---|---|---|
| Cold load | Settings hub | Rows render at once with values from the server page. No skeleton. |
| Cold load | Mileage tab | Summary card and 4 skeleton rows until the first response. |
| Empty | Mileage tab, period with no trips | "No trips in this period." with a "Log a trip" button. |
| Empty | Mileage tab, no trips ever | "Log your first trip. Your usual routes will show up here." with a "Log a trip" button. |
| Empty | Trip sheet, no history | No usual-trip chips. Route card starts at From. |
| Empty | Place search, no saved places | Here and Recent only. One row: "Save Home and Church in Settings" (to Settings). |
| No rate | Mileage tab | One line: "No mileage rate yet. Trips save; dollars show once it’s set." Admin: "Set rate" link. Staff: "Ask your admin". |
| Rate check due | Mileage tab | Admin only: one amber line "Is $0.70 still the IRS rate? Check", which opens Mileage rate. Staff see nothing. |
| Location off | Place search, trip sheet | The Here row in search shows "Location is off for this app · How to turn it on". The how-to opens a small sheet. The trip sheet shows no Here suggestion. |
| Location slow | Trip sheet | IF the location takes more than 5 s, THEN the trip sheet shall show no Here suggestion. The Here row in search keeps trying. |
| Search error / offline | Place search | Info line "Search isn’t working right now…". Saved and recent places still work. "Use as typed" still works. |
| No match | Place search | "No places match “…”" with a hint, and the "Use as typed" row. |
| Route error | Trip sheet | Distance strip reads "Couldn’t get the distance. Type the miles." The miles input gets focus. |
| Typed place | Trip sheet | A place used as typed has no coordinates. The distance strip does not appear. The miles input shows. |
| Save error | Any sub-page, trip sheet | Inline `role="alert"` above the Save button. Entered values stay. |
| Offline save | Trip sheet | Out of scope here: same as today (error). See the ux-epic deferred list. |
| Permission | Admin sub-pages | Staff who open an admin URL go to the hub (as today). |
| Attention | Settings hub | Backup 30 or more days old (the existing `backupNudge` rule), rate check due, an app status problem, low disk: amber dot and plain value. |

## Interaction Primitives

- Tap to act. Swipe on trip rows is a shortcut only. Every swipe action is also a button in the trip sheet.
- Bottom sheets for short choices (report, period custom dates, Add a rate). Full-screen views for typing (Place search, sub-pages).
- Back link at top left on every sub-page. Sub-pages are one level deep.
- **Banned:** a duplicate "Log a trip" button on the Mileage tab, `window.prompt` and `window.alert` (replace "Save this as a quick-fill trip" prompt with an inline name field), floating links over sheets, provider names in staff-facing copy.

## Accessibility Floor

- Touch targets at least 44px. Text at least 12px; body helper text 14px (revamp R7).
- Place search: the field is a combobox. The results list is a listbox. Arrow keys move through results; Enter picks.
- WHEN results change, the app shall announce the count in an `aria-live="polite"` region ("4 places").
- WHEN Place search closes, the app shall return focus to the route line that opened it.
- The distance strip is a `role="status"` region.
- Amber attention dots always come with text. Colour is never the only signal.

## Key Flows

### Flow 1 — Log a trip on the spot (David, in the hospital car park)

1. David parks at St. Mary’s and taps + › Log a trip.
2. Under From he taps the suggestion Church.
3. Under To he taps "Here · St. Mary’s Hospital".
4. The distance strip shows "6.2 mi by road, one way". He taps Round trip; the pill shows 12.4 mi.
5. He types "Hospital visit" and taps Save trip · $8.68.
6. **Climax:** a few taps and two words, and the trip is at the top of Mileage with its dollars.

Failure: location off → no Here suggestion; he taps To, types "St Mar", and picks the first result. Route error → he types 6.2 in the miles input.

### Flow 1b — Log it later (David, at home that evening)

1. + › Log a trip. The Here suggestion reads "Here · Home", so he ignores it.
2. He taps the usual-trip chip "Church → Hospital" (or Church under From, then searches the hospital).
3. He taps Yesterday if the drive was yesterday.
4. **Climax:** Save. Nothing was filled in from where he is now.

### Flow 2 — Repeat a usual trip (David, back at his desk)

1. + › Log a trip.
2. He taps the chip "Home → Church".
3. From, To, miles and round trip fill in. Date is today.
4. **Climax:** Save trip · $4.27, two taps after the +.

### Flow 3 — Chained trips in one day (Maria: Church → Costco → Rescue Mission)

1. At Costco she logs Church → Here (Costco).
2. Later she opens Log a trip. Under From, "Costco" is offered as her last stop today.
3. **Climax:** each leg takes a few taps, whether she logs it on the spot or that evening.

### Flow 4 — Admin keeps the rate current (Maria, in December)

1. The Mileage tab shows "Is $0.70 still the IRS rate? Check".
2. She taps Check. The Mileage rate page opens.
3. She taps See IRS rate ↗, compares, and taps Still correct; or taps Add a new rate, enters 0.72 starting Jan 1, and saves.
4. **Climax:** the amber line disappears for every admin, and the Settings hub shows "$0.70 a mile" with no dot.

### Flow 5 — First-time setup of places (David, after the tour)

1. Settings hub shows Home address · Add with an amber dot.
2. He taps it. Place search opens with the title "Your home address".
3. He types his street and picks the result. The row now reads "Set · private".
4. **Climax:** "Home" appears as a saved place in every trip search.
