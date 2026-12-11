---
title: 'UX revamp: capture button, hand-in screen, visible row actions, simpler review, usual trips, offline queue'
type: feature
ticket: ''
created: '2026-12-11'
status: built
baseline_revision: 'd2a53132f79b561427ff5210475863e758cfc31e'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/ux-revamp-proposal/ux-revamp-proposal.md
  - _bmad-output/ux-revamp-proposal/mockups/index.html
  - src/app/globals.css
  - tailwind.config.ts
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** R1, R2, R3, R4, R5, R6, R7, R8 (ux-revamp-proposal.md)

**Problem:** The app is laid out by screen, not by job. Capture is a button on Home only. Handing in is buried in "Make a report". Status changes are swipe-only. The review form shows every field at once. Text is small mono caps. A failed upload loses the photo.

**Approach:** Build all eight revamp items in one change, matching the seven mockups. Reuse the existing APIs (export, mark-submitted, suggestions, frequent trips). Add one filter parameter (`ids`) and a browser-side upload queue. Make no schema change.

**Success signal:** On a 390px phone, a person can add a receipt from any tab in one tap, hand in only the expenses they tick, and change a status without swiping.

## Boundaries & Constraints

**Always:** Keep the existing palette and tokens. Money stays in integer cents through `src/lib/money.ts`. Every query stays scoped by `userId`. Every touch target is at least 44px and every text size at least 12px. Swipe actions keep working. Expenses created by PDF hand-in are marked submitted by default, as today (audit Q2). "Not reimbursable" stays the default. Settings stays reachable for everyone.

**Decisions:** D1 (owner, 2026-12-11): Hand in covers receipts only; mileage keeps its own report on the Mileage tab. The mockup's trips row is dropped.

**Never:** No schema change or migration. No service-worker caching of API responses or pages; the offline queue lives in IndexedDB in the page. No monthly wizard: staff hand in at random times. Do not remove the Spending tab. Do not delete the CSV/XLSX/email exports or bulk mark actions; relocate them.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| R3 | Tick-and-hand-in | 5 unsubmitted, user ticks 3 | PDF holds exactly those 3; those 3 become submitted, the other 2 stay unsubmitted | Mark-submitted failure shows an alert; the PDF is still open |
| R3 | No account | An unsubmitted expense with no account | Starts unticked, with "Choose account" inline; once an account is picked it can be ticked | Ticking it without an account is allowed, with a warning |
| R3 | `ids` scoping | `ids` include another user's expense id | That id is ignored (`userId` scope) | n/a |
| R4 | Status sheet | Tap the status chip | Sheet: Not handed in / Handed in / Paid back; Paid with: Church card / My own money; Open; Delete (with confirm) | Failed PATCH shows an inline error |
| R8 | Offline capture | Upload fetch throws, or the browser is offline | Files stored in IndexedDB; Home shows "Queued"; sent automatically on `online` or the next app load; the row then becomes a draft | A queued item that fails with a 4xx is kept and shows "Couldn't upload — tap to retry or remove" |
| R6 | Usual trips | User has past trips | Chips show the last trip first (marked ↻), then saved quick-fills, then up to 3 most frequent from→to pairs, de-duplicated | No trips: no chips |

</frozen-after-approval>

## Code Map

- `src/components/BottomNav.tsx` -- 5 slots: Home, Expenses, center **+**, Spending, Mileage. Sentence case, ≥12px. Remove the Settings item.
- `src/components/QuickCapture.tsx` -- becomes the + capture sheet (camera / log a trip → `/mileage?add=1` / choose file). Reuse its `upload()`, now through the queue.
- `src/components/AddReceiptButtons.tsx`, `src/app/(app)/add/page.tsx` -- keep the route working (deep links, Shortcut); route its upload through the shared helper.
- `src/app/(app)/page.tsx` -- Home: title row with a gear link to `/settings`; dark "Ready to hand in" card (unsubmitted count and total, no-account warning, "Hand in now" → `/expenses/hand-in`); "Waiting for you" = drafts plus queued uploads; Recent. Remove the two big buttons and the old tiles.
- `src/lib/dates.ts` `homeTiles` -- delete if unused; update its tests.
- `src/components/DraftList.tsx` -- retitle "Waiting for you"; render a client `QueuedUploads` list above the drafts.
- `src/app/(app)/expenses/page.tsx` -- segmented tabs map to `status` (unsubmitted default / submitted / reimbursed); the sticky "Hand in" bar shows when unsubmitted > 0. Drop the "+ Add" button (the + is now in the nav).
- `src/components/ExpensesToolbar.tsx` -- keep search, filters, saved filters and bulk mark. Move the PDF/CSV/XLSX/email export out to the hand-in screen.
- `src/components/ExpenseRow.tsx` -- add a tappable status chip opening a new `StatusSheet`; show "Needs account" and "Pay me back" badges. Swipe stays. Add `hasAccount` to `ExpenseRowData`.
- `src/components/StatusSheet.tsx` (new) -- bottom sheet with `role="dialog"`; uses the existing PATCH `/api/expenses/[id]` and DELETE.
- `src/app/(app)/expenses/hand-in/page.tsx` + `src/components/HandIn.tsx` (new) -- list unsubmitted expenses with checkboxes (no-account ones unticked, with an inline `AccountSelect` that saves via PUT/PATCH allocations); church card / pay-me-back subtotals; "Create PDF · N items · $X". Collapsible "More options": summary page, order, email PDF, CSV, XLSX. Reuse the `download()` and `markSubmittedAfterPdf()` logic from ExpensesToolbar, passing `ids=<comma list>`.
- `src/lib/filters.ts` -- `ExpenseFilter.ids?: string[]`: parse `ids` (comma-separated, ≤500, `[A-Za-z0-9-]`), add `inArray(expenses.id, ids)` in `buildWhere`, include in `filterToParams`, describe as "N selected expenses". The export route and mark-submitted then work unchanged.
- `src/components/ExpenseForm.tsx` -- R5 layout: photo; read-status alert; Where (vendor), Date, Total, Account (AccountPicker, showing the top suggestion's reason). Name, purpose, Paid with (replaces the Reimbursable checkbox), status, line items, re-read and discard go in `<details>` "More details". Add a "Later" link to Home in review mode.
- `src/components/TripSheet.tsx` + `src/components/MileageManager.tsx` -- "Your usual trips" chips built from `trips` (passed in) plus `frequent`; round trip becomes a One way / Round trip pill pair; the Save button shows the amount when the rate is known.
- `src/lib/upload-queue.ts` (new, client) -- IndexedDB store `rt-uploads` {id, files: Blob[], names, createdAt, error?}; `enqueue`, `list`, `remove`, `flush()` (POST `/api/expenses` per item; delete on 2xx); `uploadOrQueue(files)` returns `{id}` or `{queued:true}`. Listens for `online`.
- `public/sw.js` -- fix the header comment only (the queue lives in the page). Do not bump VERSION.
- `src/app/globals.css`, `src/components/*` -- R7: `.btn` and `.pill` sentence case (drop `uppercase`); `.eyebrow` and other `text-[10px]`/`text-[11px]` → at least `text-xs`; replace `text-xs` helper text with `text-sm` where it is body copy.
- `src/components/Walkthrough.tsx` -- update the step copy and targets that mention the old Home buttons, the Settings tab and "Make a report".

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/filters.ts` + `tests/lib.test.ts` -- `ids` filter with tests (parse, cap, other user's id ignored).
- [x] `src/lib/upload-queue.ts` -- queue plus `uploadOrQueue`; use it in QuickCapture and AddReceiptButtons.
- [x] `src/components/BottomNav.tsx`, `QuickCapture.tsx` -- nav and capture sheet (R1).
- [x] `src/app/(app)/page.tsx`, `DraftList.tsx`, new `QueuedUploads.tsx` -- Home (R2, R8).
- [x] `ExpenseRow.tsx`, new `StatusSheet.tsx`, `expenses/page.tsx` -- tabs, chips, sheet, hand-in bar (R3, R4).
- [x] new `expenses/hand-in/page.tsx`, `HandIn.tsx`; slim `ExpensesToolbar.tsx` -- hand-in (R3).
- [x] `ExpenseForm.tsx` -- review layout (R5).
- [x] `TripSheet.tsx`, `MileageManager.tsx` -- usual trips (R6).
- [x] `globals.css` and small-text sweep; `Walkthrough.tsx` copy (R7).
- [x] Screenshot every changed screen at 390px with `EXTRACT_MOCK=1` and compare with the mockups.

**Acceptance Criteria:**
- R1: WHEN the + is tapped on any tab, the system shall show Take a photo / Log a trip / Choose a file, each one tap from there.
- R2: WHILE unsubmitted expenses exist, Home shall show their total and count and a no-account warning, and "Hand in now" shall open the hand-in screen.
- R7: The system shall render no text smaller than 12px and no all-caps button or nav labels.
- The app shall pass `npm test && npm run typecheck && npm run lint`.

## Design Notes

The `ids` filter is the only server change. Hand-in builds its query as `status=unsubmitted&ids=a,b,c`, so the existing export, email and mark-submitted endpoints need no edits and stay scoped by user. Long id lists stay well under the 4000-character `query` limit at about 100 ids (36 characters each). Above 100 ticked, fall back to `status=unsubmitted` with no ids when every unsubmitted expense is ticked; otherwise show "Hand in up to 100 at a time".

## Verification

**Commands:**
- `npm test && npm run typecheck && npm run lint` -- expected: all green.
- `npm run db:generate` -- expected: no new migration.

**Manual checks:**
- Playwright at 390×844 with `EXTRACT_MOCK=1`: Home, + sheet, Expenses, status sheet, Hand in, Review, Trip sheet. Offline: `context.setOffline(true)`, capture, see Queued; back online, it becomes a draft.

## Review Triage Log

Pass 1 (quick lens): 8 findings, high 2, medium 3, low 3, false 0, maybe-false 0. All routed to patch.

| Finding | Verdict | Route | Evidence / action |
|---|---|---|---|
| + sheet stays open and locked over the review page after an online upload | high | patch | `useReceiptUpload.upload` returns after `router.push` without resetting busy; `close()` returns early while busy; the sheet now lives in the persistent layout. Fix: release busy and close on success. |
| Offline queue has no owner; another user's sign-in uploads the queued receipts | high | patch | `QueuedUpload` has no user field; nothing clears `rt-uploads` on logout; flush runs for whoever is signed in. Fix: store and match the owner id. |
| A 5xx blocks the queue forever with the wrong message | medium | patch | Non-4xx responses `break` without setting `error`, so Retry/Remove never show. Fix: only network failures wait; HTTP failures set error and continue. |
| PDF/email for arbitrary filtered lists removed | medium | patch | The toolbar keeps only CSV/XLSX; Hand in is unsubmitted-only. The plan said relocate. Fix: restore the PDF and email for the current list in the toolbar. |
| Saved filters with no status now hide handed-in and paid-back | medium | patch | `if (!sp.status) filter.status = "unsubmitted"` applies to saved queries too. Fix: default the tab only when there are no other params. |
| Drafts and queue show on Handed in / Paid back tabs and hide empty states | low | patch | `filtered` leaves out the status tab. Fix: render DraftList only on the unfiltered To hand in view. |
| Undo and "Back to the tabs" under 44px | low | patch | Inline controls with no min height; the plan's Always rule. Fix: `min-h-[44px]`. |
| Hand in account pick PUTs stale page data | low | patch | Concurrent edits elsewhere would be overwritten. Fix: GET fresh before the PUT. |
