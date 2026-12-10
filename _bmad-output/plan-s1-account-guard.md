---
title: 'S1 Account guard: warn before saving or printing expenses with no account'
type: feature
ticket: ''
created: '2026-12-10'
status: built
baseline_revision: 'eecb034253b20e99f19247d43e90c031e24869b2'
route: oneshot
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/ux-audit-receipt-tracker/ux-audit-receipt-tracker.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An expense can be saved and printed with no account. Its packet page is then headed "No account", and nothing warns the person at either step (UX audit finding UX-1, fix slice S1).

**Approach:** Keep saving and exporting allowed, but warn at both points. The review form shows an inline amber note whenever no account is picked. The Make a report panel shows how many of the chosen expenses have no account, with a link that filters the list to exactly those. A new `noaccount=1` list filter makes that link work.

**Success signal:** saving a receipt with no account shows the note; Make a report says "1 expense has no account" with a working "Show them" link; `npm test && npm run typecheck && npm run lint` pass.

</frozen-after-approval>

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/filters.ts` -- add `noAccount?: boolean` (`noaccount=1`) to parse, serialize, `buildWhere` (no allocation with a non-null account) and `describeFilter` -- the filter behind the "Show them" link
- [x] `src/app/(app)/expenses/page.tsx` -- count expenses with no account in the list and in the unsubmitted subset; pass both to the toolbar -- the server already has the allocations
- [x] `src/components/ExpensesToolbar.tsx` -- add `noaccount` to the filter fields; above Create PDF, show an amber note for the chosen scope with a "Show them" link -- warn before export
- [x] `src/components/ExpenseForm.tsx` -- above Save, show an amber note when no allocation has an account -- warn before saving
- [x] `tests/phase4.test.ts` -- cover `noaccount=1` parsing, round-trip and query results

**Acceptance Criteria:**
- WHEN the review form has no account picked, the form shall show a note saying the packet page will read "No account".
- WHEN the chosen report scope includes expenses with no account, the report panel shall show their count above Create PDF.
- WHEN the person follows "Show them", the list shall show only expenses with no account.

## Implementation Notes

Oneshot: about 60 lines across five files, one user goal, low risk (warnings only; no change to what is saved or exported).

- "No account" means no allocation with a non-null account, which matches when the packet prints "No account" (`saveExpense` drops empty allocations).
- The report panel's link uses client navigation and closes the panel; the list shows a "Showing only expenses with no account · Show all" notice while the filter is on.
- Checked in the running app on an iPhone-sized screen: the form note, the panel count, "Show it" and "Show all" all work.
- Files: `src/lib/filters.ts`, `src/app/(app)/expenses/page.tsx`, `src/components/ExpensesToolbar.tsx`, `src/components/ExpenseForm.tsx`, `tests/phase4.test.ts`.

## Review Triage Log

Quick review, pass 1: 4 findings: 2 medium, 2 low; all patched except one rejected part.

- medium, patched: the `noaccount` filter was invisible and could only be removed with Clear. Added a notice above the list with a "Show all" link that removes only that filter.
- medium, patched: the form note flashed while the receipt was being read and suggestions loaded. It now waits for both (`!pending && !suggLoading`).
- low, patched: "Show it" was offered when the list was already filtered to those expenses. It is now hidden while `noaccount` is on.
- low, patched in part: the new test now checks `saveExpense` succeeded. Rejected: a page-level test of the panel count. It would need a component-test setup the repo doesn't have, and the count is a one-line filter that matches the tested query rule.

## Verification

**Commands:**
- `npm test && npm run typecheck && npm run lint` -- expected: all pass
