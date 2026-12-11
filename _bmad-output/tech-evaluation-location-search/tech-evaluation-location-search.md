---
title: "Location search for the mileage trip sheet"
template: tech-evaluation
version: 1.0.0
status: final
created: "2026-12-11"
updated: "2026-12-11"
sources:
  - src/lib/geo.ts
  - src/components/PlaceField.tsx
  - src/components/TripSheet.tsx
  - src/components/SearchNear.tsx
  - src/db/schema.ts (mileage_trips, frequent_trips)
  - Web research, 2026-12-11 (sources listed under Candidates)
  - Photon test queries run in this session, 2026-12-11
---

# Location search for the mileage trip sheet

## Table of Contents

- [Executive summary](#executive-summary): the pick and why
- [Decision scope and disqualifiers](#decision-scope-and-disqualifiers): criteria, locked before scoring
- [Candidates](#candidates): verified facts per provider
- [Evaluation matrix](#evaluation-matrix): weighted scores
- [TCO and lock-in](#tco-and-lock-in): cost and how easily we could switch
- [Spike and verification](#spike-and-verification): what to prove before committing
- [Recommendation](#recommendation)

## Executive summary

**Pick: Google Places (New) for search-as-you-type, with Google's Routes API for the driving miles.** Add the app's own recent and saved places above the results. The **runner-up is Photon**, the free OpenStreetMap-based search, if a Google Cloud billing account or Google's storage terms are unacceptable.

- **Today's setup has to change anyway.** The trip sheet sends a search to OpenStreetMap's public Nominatim server 700 ms after typing stops. Nominatim's usage policy forbids autocomplete on its public server. [13]
- **Google wins on what staff notice:** finding businesses by name, tolerating typos, and speed. At this volume (300–1,000 searches a month) it should cost **$0**, inside its free monthly allowances. [1][2]
- **Accepted downsides:**
  - A Google Cloud project with billing turned on.
  - A "Google Maps" credit shown under the suggestions.
  - The app may not keep Google's coordinates beyond 30 days, which it doesn't need to: trips store only the place name and the miles.
  - One unsettled point remains: whether keeping the chosen business name as a trip's From/To text fits Google's terms. See the Recommendation.
- **Next step:** a one-hour spike with a real API key, testing 7 local queries plus 20 past trip labels against Google and Photon. That confirms the result quality and the $0 cost before building.

## Decision scope and disqualifiers

**Problem:** on the trip sheet, staff type where they drove from and to. Search should find local businesses by name ("Panera", "Hy-Vee"), cope with typos, keep up with typing, and give coordinates so the app can compute driving miles. The same search sets the "search near" home area (`SearchNear.tsx`). One person runs it: the owner, with no ops team.

**Disqualifiers (pass/fail):**
- **D1.** The provider's terms must allow search-as-you-type from our server.
- **D2.** It must allow a server-side proxy, so staff browsers never call the provider and no key is exposed.
- **D3.** Expected cost must be at most about $10 a month at a few hundred to 1,000 searches a month.
- **D4.** It must have no minimum contract.

**Weighted criteria (locked before scoring):**

| Criterion | Weight | 1 means | 5 means |
|---|---|---|---|
| US business/address quality | 30% | Misses common local businesses; no typo tolerance | Finds local businesses by partial name and with typos |
| Type-ahead fit | 20% | Slow or rate-limited below typing speed | Under 300 ms, allowed per keystroke |
| Terms fit | 20% | Can't keep labels, needs their map, routing restricted | No restrictions on our use |
| Cost and setup | 15% | Paid plan or card plus a developer program | Free, no account or card |
| Reliability | 15% | Best effort, failures seen | Commercial SLA-grade |

## Candidates

| Candidate | Verified facts | Status |
|---|---|---|
| **Keep Nominatim** (status quo) | 1 request/s maximum; autocomplete on the public server is explicitly forbidden. [13] | **Out (D1).** It could survive only as search-on-submit, which is a worse experience than today's. |
| **Google Places API (New)** | Autocomplete 10,000 requests/month free, then $2.83 per 1,000; session usage free; Place Details Essentials 10,000/month free. [1][2] Needs an API key and billing on a Cloud project. [3] `place_id` may be stored indefinitely; lat/lon may be cached for at most 30 days. [4] No map required, but "Google Maps" attribution must be shown without one. [4] Must not be used "with or near a non-Google Map", and no copying or saving of business names or addresses outside the service. [5] | Shortlisted |
| **Mapbox Search Box** | 500 sessions/month free, then $3 per 1,000; 10 requests/s. [6][7] Results are "only available for temporary use"; storing them needs a sales contract. [7] | Shortlisted |
| **Photon** (komoot public server) | Free, fair use: "extensive usage will be throttled", no SLA. [9] Typeahead support. [9] OpenStreetMap data (ODbL: storage allowed with attribution). Self-hosting needs about 95 GB of SSD and about 64 GB of RAM for the planet [10], which is not realistic on Railway. | Shortlisted |
| **Apple MapKit JS / Maps Server API** | 25,000 calls a day, server-side `searchAutocomplete`. [11] Needs an Apple Developer account; the $99/yr program is unverified. Cached data must be deleted after use (forum quote of the license, not the official text). [12] | Shortlisted |
| **LocationIQ** | 5,000 requests a day at 2/s on the free plan, commercial use allowed with a "Search by LocationIQ.com" link; free accounts may cache for at most 48 h. [14] | Shortlisted |
| Geoapify, HERE, Radar | Geoapify: 3,000 credits a day free, attribution required, credit cost per autocomplete unverified. [15] HERE: 30k/month free, card required, details not verified (the official page refused fetching). [16] Radar: no free tier. [17] | Not scored: unverified or no free tier |

**Hands-on Photon test** (run in this session against `photon.komoot.io`, centered on Peoria, IL [ASSUMPTION: a stand-in for the church's area, which the repo doesn't record]):
- "panera", "walgreens" and "costco" returned the local stores, once results were limited to a regional box. Without the box, "panera" listed a place in Rajasthan first.
- "osf saint francis" found OSF Saint Francis Medical Center.
- The typo "starbuks" returned only places literally named "Starbuks" in Seoul and Cebu: **no typo tolerance**.
- **4 of 11 requests failed after about 5 s with no response.** The cause is unclear; it may be this environment's network proxy rather than Photon.

## Evaluation matrix

| Criterion (weight) | Google | Photon | Apple | Mapbox | LocationIQ |
|---|---|---|---|---|---|
| Quality (30) | 5: widely regarded as best for US POIs [ASSUMPTION: no independent benchmark found] | 3: finds chains near you; no typos (test above) | 4 [ASSUMPTION] | 4 [ASSUMPTION] | 3: OSM data, same as Photon |
| Type-ahead (20) | 5: per-keystroke sessions billed as one [2] | 4: about 0.6 s per query in the test | 5 [11] | 5: 10/s [7] | 4: 2/s [14] |
| Terms (20) | 2: 30-day coordinate cap; label storage unclear; credit required [4][5] | 5: ODbL, store with attribution | 2: delete after use [12] | 1: temporary use only [7] | 2: 48 h cache on free [14] |
| Cost and setup (15) | 3: $0 expected, but billing account needed [1][3] | 5: free, no key | 2: developer program | 3: $0–1, account needed [6] | 4: free, attribution link |
| Reliability (15) | 5 | 2: no SLA [9]; failures in test | 5 | 5 | 4 |
| **Weighted (out of 5)** | **4.10** | **3.75** | 3.65 | 3.60 | 3.30 |

**What separates the top two:** Google is far better at what staff will notice: business names and typos. Photon is better on terms and cost. Photon's reliability is the deciding weakness for an app staff use from the car.

## TCO and lock-in

| | Google | Photon |
|---|---|---|
| Usage cost | $0/month expected (10k free autocompletes and 10k free details) [1]. At 10× the volume, still about $0–$15/month. | $0 |
| Setup | About 30 min: Cloud project, billing, key restricted to Places and Routes. Owner task. | None |
| Build | About one `bmad-build` story: swap the provider in `src/lib/geo.ts` (one module), add session tokens, attribution line and recents. | Same module change, slightly smaller |
| Ongoing | Watch the billing dashboard; set a budget alert at $5. | None, but no recourse when the public server is slow |
| Cost cliffs | Sessions without a token are billed per request [2], so the build must use session tokens. Pro or Enterprise fields cost more: request Essentials fields only. | Being throttled if usage grows |
| Exit cost | Low. All provider calls live in `src/lib/geo.ts`, and stored trips keep only labels and miles, so switching later means changing that one module. | Low (same) |

**Routing:** to stay clearly within Google's terms, compute miles for Google-picked places with Google's Routes API rather than OSRM. Google's terms don't expressly forbid OSRM, but they restrict creating content from Google data (clause 3.2.3(c)). [5] [ASSUMPTION: Routes API "Compute Routes" Essentials has a free monthly allowance like Places; verify in the spike.] Keep OSRM for manually typed addresses only if the spike shows a need.

## Spike and verification

About one hour, owner plus build agent:

1. **Owner:** create a Google Cloud project with billing, an API key restricted to Places API (New) and Routes API, and a $5 budget alert.
2. **Quality:** run 7 local queries ("panera", "hy-vee", "starbuks", "walgreens", "osf saint francis", "costco", a street address) plus 20 real From/To labels from `mileage_trips` through Google and Photon. **Pass:** Google finds the intended place in its top 3 for at least 90% of them. If Photon also passes 90%, choose Photon (free, cleaner terms).
3. **Speed:** a median under 400 ms for a server-proxied autocomplete.
4. **Cost:** a day of normal use shows $0 on the billing report, with session tokens closing in a Place Details Essentials call.
5. **Miles:** Routes API distances are within 2% of today's OSRM miles on 5 known trips.

**What would flip the pick to Photon:**
- Photon passes the quality bar.
- The owner won't put a card on a Google Cloud account.
- A legal read says trip labels can't hold Google business names.

## Recommendation

**Adopt Google Places (New) Autocomplete with session tokens, Place Details Essentials, and the Routes API for miles, behind the existing `src/lib/geo.ts` boundary.** Show the app's own recent and saved places (church addresses, "usual trips") before any provider results. Show "Google Maps" under the suggestions. Keep no Google coordinates: trips keep the label and the miles only.

- **Why over Photon:** staff need it to find "that Panera" with a misspelled, half-typed name and get an answer every time. Google does that at $0. Photon is free but not typo-tolerant and has no SLA.
- **Accepted downsides:** a billing account; Google attribution; Google terms over the search results.
- **Open risk:** storing the chosen place's name and address as the trip's From/To text. Google's terms restrict saving business names and addresses [5], but this is a person's own mileage record, editable as free text [ASSUMPTION: acceptable for an internal mileage log; not a legal opinion]. If the owner wants certainty, store the user-confirmed short label (for example, "Panera, Peoria") rather than Google's formatted address, and keep the `place_id`, which may be stored indefinitely. [4]
- **Revisit if:** the bill exceeds $5/month, Google changes free allowances, or the spike's quality check fails.
- **Also:** however this is decided, stop calling Nominatim per keystroke, because it breaks Nominatim's policy today. [13]

### Sources

1. https://developers.google.com/maps/billing-and-pricing/pricing
2. https://developers.google.com/maps/documentation/places/web-service/session-pricing
3. https://developers.google.com/maps/get-started
4. https://developers.google.com/maps/documentation/places/web-service/policies
5. https://cloud.google.com/maps-platform/terms
6. https://www.mapbox.com/pricing
7. https://docs.mapbox.com/api/search/search-box/
8. https://docs.mapbox.com/api/search/geocoding/
9. https://photon.komoot.io/
10. https://github.com/komoot/photon
11. https://developer.apple.com/documentation/applemapsserverapi
12. https://developer.apple.com/forums/thread/807656 (forum, not official terms)
13. https://operations.osmfoundation.org/policies/nominatim/
14. https://locationiq.com/pricing
15. https://www.geoapify.com/pricing/
16. https://www.here.com/pricing (seen via search summary only)
17. https://radar.com/pricing
