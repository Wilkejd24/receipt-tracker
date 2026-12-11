- source_plan: `_bmad-output/plan-sec-1-client-ip-rate-limit.md`
  summary: Verify that Railway's proxy appends to (or replaces) X-Forwarded-For, so that clientIp's right-most value is the real client address.
  evidence: Unverified. If Railway passes the client's header through unchanged, the per-IP limits can still be dodged; the recover ceiling still holds either way. To prove it, send a forged X-Forwarded-For to the deployed app and log what arrives.
- source_plan: `_bmad-output/plan-sec-1-client-ip-rate-limit.md`
  summary: Login, setup, reset and invite still check the limit before awaiting and record the failure after it, so parallel bursts can go over the per-key limits.
  evidence: This existed before this change (the same pattern the review found on recover). The impact is lower: login also has a per-email limit, and the tokens are 32 random bytes. The fix is the same reserve-as-you-check pattern as takeRecoverAttempt.

- source_plan: `_bmad-output/initiative-review-fixes/tickets/story-receipts-waiting-for-review-show-everywhere-plan.md`
  summary: `listDrafts` shows at most 10 drafts, so with 11 or more the oldest, nearest expiry, never show their hide notice.
  evidence: `.limit(10)` in `src/lib/expenses.ts`; Expenses now presents the list as the full waiting set.
- source_plan: `_bmad-output/initiative-review-fixes/tickets/story-receipts-waiting-for-review-show-everywhere-plan.md`
  summary: `/api/files/[id]` returns 500 when the thumbnail file is missing on disk, which shows a broken image in the draft list.
  evidence: `fs.readFile` is unguarded in `src/app/api/files/[id]/route.ts`.

- source_plan: `_bmad-output/initiative-review-fixes/tickets/story-6-staff-see-a-tidier-clearer-app-plan.md`
  summary: The admin-only gate for the Home setup checklist is an inline role check with no test.
  evidence: `src/app/(app)/page.tsx` checks `me.role === "admin"`; the repo has no component test harness, so the non-admin case is unverified by tests.

- source_plan: `_bmad-output/plan-photon-place-search.md`
  summary: Place-search cache entries carry the first searcher's `away` miles and nearest-first order to anyone else in the same 0.1° (~7 mi) cell for an hour.
  evidence: `searchPlaces` keys the cache on `near` rounded to 0.1° but stores results already annotated with `away` from the exact point; pre-existing (the Nominatim version did the same). Fix: cache raw places and compute `away`/sort per request.

- source_plan: `_bmad-output/epic-settings-mileage/tickets/story-staff-see-a-calmer-mileage-tab-with-visible-trip-actions-plan.md`
  summary: Swipe "Repeat today" on a Mileage row has no in-flight guard, so two quick swipes (or a swipe during a sheet Repeat) save two copies dated today.
  evidence: `MileageManager.tsx` calls `repeat(t)` from the swipe action with no busy flag; the trip sheet's Repeat today is guarded by `busy`. Pre-existing behaviour, left as is by story 3.

- source_plan: `_bmad-output/epic-settings-mileage/tickets/story-staff-see-and-change-settings-in-one-grouped-list-plan.md`
  summary: `GET /api/mileage` reports `rateCheck.current` as the first rate with no end date, so a future-dated open-ended rate (for example one starting next month) is shown as the "rate on file".
  evidence: Found while checking story 2 at 390px: with a rate starting tomorrow, `rateCheck.current` returned the future rate. It feeds the Mileage tab's "Is $X still the IRS rate?" line (story 3) and the old "Rate on file" text. Pre-existing in `src/app/api/mileage/route.ts`; fix is to pick the rate covering today with `rateForDate`.
