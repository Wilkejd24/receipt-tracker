---
title: 'Receipts waiting for review show everywhere'
type: feature
ticket: '6'
created: '2026-12-10'
status: built
baseline_revision: '3db5d706e4c2408954b0568b1661870c422894d4'
route: oneshot
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** CAP-5, INV-2, INV-4

**Problem:** Unsaved receipts show only on Home, as a bare vendor name, and vanish after 30 days with no warning. Expenses says "No expenses yet" at the same time.

**Approach:** Extend `listDrafts` with date, total, thumbnail and days left, and render one shared "Waiting for review" list on Home and Expenses.

</frozen-after-approval>

## Implementation Notes

Oneshot: about 80 lines across `listDrafts`, one new component and two pages. Drafts are scoped by `userId` (INV-2); totals are integer cents formatted with `formatCents` (INV-4). The 30-day window is unchanged. The notice shows from 25 days old: "will be hidden in N days".

## Verification

- `npm test && npm run typecheck && npm run lint` -- all pass

## Review Triage Log

- medium, patched: empty "No expenses yet" card sat under the drafts; it is now hidden when drafts exist.
- medium, patched: drafts ignored active filters; they now show only on the unfiltered list.
- low, deferred: `listDrafts` caps at 10, so the oldest drafts near expiry can go unwarned (pre-existing cap).
- low, deferred: a missing thumbnail file makes `/api/files` return 500 (pre-existing route behaviour).
- low, rejected: "hidden in 1 day" is imprecise in the last day; per-draft thumbnail query (at most 10); extra test cases for day 25 and no-file drafts.
