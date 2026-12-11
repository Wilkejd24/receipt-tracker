---
title: "Location search for the mileage trip sheet"
template: tech-evaluation
version: 1.0.0
status: final
created: "2026-12-11"
location_center: "Christ Community Church, 13400 Bell Road, Lemont, IL (41.6445, -87.9328)"
updated: "2026-12-11"
sources:
  - src/lib/geo.ts
  - src/components/PlaceField.tsx
  - src/components/TripSheet.tsx
  - src/components/SearchNear.tsx
  - src/db/schema.ts (mileage_trips, frequent_trips)
  - Web research, 2026-12-11 (sources listed under Candidates)
  - Photon and Nominatim test queries run in this session, 2026-12-11 (Peoria stand-in, then Lemont)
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

**Pick: Photon**, the free OpenStreetMap-based search, called from our server. Limit it to a region around the person, the church and their home, sort results nearest first, and show the app's own recent and saved places above the results. **Runner-up: Google Places (New)**, if real use shows Photon missing places staff need.

- **Today's setup has to change anyway.** The trip sheet sends a search to OpenStreetMap's public Nominatim server 700 ms after typing stops. Nominatim's usage policy forbids autocomplete on its public server. [13]
- **Why Photon:** it was tested around the church at 13400 Bell Road, Lemont, IL.
  - It found the intended local place for **12 of 12** searches (one on a retry), including the misspellings "starbuks", "marianos" and "chik fil a", in about 0.5 s each.
  - Today's search found none of the misspellings, and for most chains it listed Chicago stores, not ones near Lemont.
  - Photon is free, needs no account, card or key, and its OpenStreetMap data may be kept with attribution.
- **Accepted downsides:**
  - The public server has no SLA, and 2 of about 30 test requests failed until retried. The build retries once and falls back to typing the address by hand.
  - Business coverage is OpenStreetMap's, which was complete for this test but not guaranteed.
- **Cost:** $0. Google would also be about $0, but needs a billing account and carries terms restrictions.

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

**Hands-on tests** (run in this session from our server's network, 2026-12-11):

*Around the church*, 13400 Bell Road, Lemont, IL (41.6445, −87.9328). Photon itself returned the church as "Christ Community Church, 13400 Bell Road, Lemont". Results were limited to a box about 30 miles around the church.

| Typed | Photon (top 3, about 0.5 s) | Today's search (one bounded query) |
|---|---|---|
| panera | Panera Bread, La Grange Rd, Orland Park (2nd, after a watch shop "Panerai"); Panera Bread, Lockport | Three Panera Breads in downtown Chicago |
| starbuks (typo) | Starbucks, Bell Rd, Homer Glen; Starbucks, State St, Lemont | Nothing |
| jewel osco | Jewel-Osco, Bell Rd, Homer Glen; Jewel-Osco, State St, Lemont | Three Chicago Jewel-Oscos |
| walgreens | Walgreens, Orland Park; Walgreens, 127th St, Lemont | Three Chicago Walgreens |
| costco | Costco, Orland Park; Bolingbrook; Plainfield | Two Chicago Costcos |
| home depot | The Home Depot, Bell Rd, Homer Glen; Orland Park; Darien | Three Chicago Home Depots |
| advocate christ | Advocate Christ Medical Center, Oak Lawn | Same |
| marianos (no apostrophe) | Mariano's, Oak Lawn | Nothing |
| chik fil a (typo) | Failed once; on retry: Chick-fil-A, La Grange Rd, Orland Park; Willowbrook; Tinley Park | Failed (HTTP error) |
| lemont high | Lemont High School, Porter St, Lemont | Failed (HTTP error) |
| orland square | Orland Square Mall, Orland Park | Failed (HTTP error) |
| 13400 bell | Christ Community Church, 13400 Bell Road, Lemont | Same |

- The app's real search fetches 40 results and sorts them by distance [`src/lib/geo.ts`], so it does somewhat better than this single query.
- The "today" column breaks Nominatim's no-autocomplete policy only as much as the app already does. Its HTTP errors suggest the public server limits rapid callers.

*Earlier test, centered on Peoria, IL, before the church's address was known:*
- Without a region limit, "panera" listed a place in Rajasthan first, and "starbuks" matched only places literally named "Starbuks" abroad.
- The region box fixes both: **Photon must always be called with a bounding box.**

## Evaluation matrix

| Criterion (weight) | Google | Photon | Apple | Mapbox | LocationIQ |
|---|---|---|---|---|---|
| Quality (30) | 5: widely regarded as best for US POIs [ASSUMPTION: no independent benchmark found] | 4: 12/12 local places around the church, typos included, with a region box (test above) | 4 [ASSUMPTION] | 4 [ASSUMPTION] | 3: OSM data, same as Photon |
| Type-ahead (20) | 5: per-keystroke sessions billed as one [2] | 4: about 0.6 s per query in the test | 5 [11] | 5: 10/s [7] | 4: 2/s [14] |
| Terms (20) | 2: 30-day coordinate cap; label storage unclear; credit required [4][5] | 5: ODbL, store with attribution | 2: delete after use [12] | 1: temporary use only [7] | 2: 48 h cache on free [14] |
| Cost and setup (15) | 3: $0 expected, but billing account needed [1][3] | 5: free, no key | 2: developer program | 3: $0–1, account needed [6] | 4: free, attribution link |
| Reliability (15) | 5 | 3: no SLA [9]; 2 of about 30 requests failed until retried | 5 | 5 | 4 |
| **Weighted (out of 5)** | 4.10 | **4.20** | 3.65 | 3.60 | 3.30 |

**What separates the top two:**
- On local results, Photon matched Google's expected strength in this test.
- Photon wins on terms (OpenStreetMap data, storable with attribution) and on setup (no account).
- Google's remaining edge is reliability and broader business coverage, and neither was needed in the test.

*The scores were first set before the Lemont test (Photon 3.75). The test was the pre-committed spike in [Spike and verification](#spike-and-verification), and its result moved Photon's quality and reliability scores. The weights did not change.*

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

**Run 2026-12-11.** The pre-committed rule was: choose Photon if it finds the intended place in its top 3 for at least 90% of local queries. It found **12 of 12**, so the Google trial and key are no longer needed.

**Still to verify during the build:**
1. **Real labels:** the build runs 20 real From/To labels from `mileage_trips` through the new search. If fewer than 18 find the intended place, stop and revisit Google.
2. **Reliability:** each request gets a 4 s timeout and one retry. When both fail, the field says "Search isn't responding. Type the address and enter the miles." Watch the logs for a month.
3. **Miles:** OSRM distances for 5 known trips match today's figures (the routing doesn't change).

**What would flip the pick to Google:**
- Staff report missing places more than occasionally.
- The public Photon server starts throttling us.
- komoot changes its fair-use terms. [9]

## Recommendation

**Adopt Photon (photon.komoot.io) for place search, behind the existing `src/lib/geo.ts` boundary, and keep OSRM for driving miles.**

- **Search area:** call Photon with a bounding box of about 30 miles around the person's location, else their saved home area, else the church (13400 Bell Road, Lemont). Sort results nearest first, as `searchPlaces` already does.
- **Saved places first:** show the person's recent places, the church and "usual trips" above Photon's results.
- **Speed and politeness:** search as you type about 300 ms after typing stops, from at least 3 letters. Cache results for an hour (already in place). Send a descriptive User-Agent.
- **Failures:** a 4 s timeout, one retry, then manual entry.
- **Attribution:** show "© OpenStreetMap contributors" under the suggestions.
- **Retire Nominatim per keystroke.** Keep it, if anything, only for the one-off "where am I" label (`reversePlace`), within its 1-request-per-second policy. [13]

**Why over Google:** in a test around the church it found every local place, typos included, at $0, with no account, card or terms restrictions on keeping trip labels.

**Accepted downside:** a best-effort public server.

**Revisit (switch to Google Places) if:** staff report missing places, the server throttles us, or komoot's terms change. The Google option stays documented above: about $0 a month with a billing account, session tokens, the "Google Maps" credit, and the Routes API for miles.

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
