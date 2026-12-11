---
title: 'Fix batch: drafts list, missing thumbnails, swipe Repeat today'
type: bugfix
ticket: ''
created: '2026-12-11'
status: built
baseline_revision: '32ff24f665ecb3433f0012c6642bdc71d3fc3d69'
route: oneshot
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Three entries in `_bmad-output/deferred-work.md`: `listDrafts` caps at 10 so the oldest drafts never show their hide notice; `/api/files/[id]` returns 500 for a missing file (broken image in the draft list); swipe "Repeat today" has no in-flight guard, so two quick swipes save two trips.

**Approach:** Drop the limit; return 404 when the file read fails and show a grey placeholder when a thumbnail fails to load; guard `repeat` with a shared single-flight wrapper. One test each; remove the three entries.

</frozen-after-approval>

## Implementation Notes

- `src/lib/expenses.ts`: removed `.limit(10)`; order stays newest first.
- `src/app/api/files/[id]/route.ts`: `readFile` and the PDF `readdir` failures now give 404.
- `src/components/DraftThumb.tsx` (new, client): placeholder on `onError`, plus a post-mount `complete && naturalWidth === 0` check because server-rendered images can fail before hydration.
- `src/lib/single-flight.ts` (new) used by `MileageManager.tsx`; covers the swipe and the sheet Repeat. A repeat ignored while one is saving returns `null`. The wrapper is kept in a ref and calls the latest `repeatNow` so `reload` is never stale.
- Tests: `tests/phase6.test.ts` (12 drafts), `tests/repeat-guard.test.ts` (single-flight, 404 route).
- Checked at 390px with 12 drafts and a missing thumb file: all rows show, grey tiles, no overflow; two quick Repeat taps sent one POST.
- Quick review lens not run in this session (no separate reviewer launched).
