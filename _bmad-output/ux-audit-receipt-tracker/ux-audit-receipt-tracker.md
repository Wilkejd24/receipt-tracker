---
title: "UX Audit — Receipts & Mileage"
template: ux-audit
status: final
created: "2026-12-10"
updated: "2026-12-10"
sources:
  - "Live app run locally at 7feb3fe (iPhone 13 viewport and 1280px desktop, EXTRACT_MOCK=1, fresh data folder)"
  - "src/components/, src/app/(app)/, src/lib/expenses.ts, src/app/globals.css"
  - "design/ (Christ Community Church renders and logo); README.md"
---

# UX Audit — Receipts & Mileage

## Table of Contents

- [Executive scorecard](#executive-scorecard) — verdict, scores, top blockers
- [Audit scope and baseline](#audit-scope-and-baseline) — what was run and how
- [Usability and task clarity](#usability-and-task-clarity) — the four tasks, friction found
- [Visual hierarchy and craft](#visual-hierarchy-and-craft) — brand, focal points, drift
- [State and edge coverage](#state-and-edge-coverage) — empty, loading, error matrix
- [Accessibility and keyboard](#accessibility-and-keyboard) — focus, landmarks, text size
- [Responsive and consistency](#responsive-and-consistency) — desktop, chips, branding
- [Remediation backlog](#remediation-backlog) — build-ready fix slices
- [Open questions](#open-questions)

## Executive scorecard

**Verdict:** a well-crafted, plain-spoken phone app. Its brand application is the strongest part, and every task completes. The real risk is a quiet one. It is easy to produce a reimbursement packet that is wrong: no account and "Reimbursable: No". Nothing in the flow stops or warns the person.

| Dimension | Score |
|---|---|
| Usability and task clarity | **Friction** |
| Visual hierarchy and craft | **Strong** |
| State and edge coverage | **Adequate** |
| Accessibility and keyboard | **Adequate** |
| Responsive and consistency | **Adequate** |
| Overall | **Adequate, with two High fixes** |

**Top three user blockers**

1. **No account guard** (UX-1): a receipt saves and prints with no account. The packet page is headed "No account" ([packet page](imports/packet-page-2.png)).
2. **Reimbursable is off by default** (UX-2): a new receipt prints "Reimbursable: No" and doesn't count toward "Awaiting reimbursement" unless someone ticks the box ([home](imports/61-desktop-home.png)).
3. **No setup path for a new admin** (UX-3): after first-run setup, nothing tells the admin to import the chart of accounts or set a mileage rate. They find out from empty states partway through a task.

**First slice to build:** S1, the account guard on save and export.

## Audit scope and baseline

- **Build:** commit `7feb3fe`, run with `next dev`, fake receipt reading (`EXTRACT_MOCK=1`) and a fresh data folder. Screens were captured at iPhone 13 size (390×664) and at 1280×800 desktop.
- **Governing baseline:** no `DESIGN.md` or `EXPERIENCE.md`. The baseline is the Christ Community Church design system already applied in commit `23bd00a` (renders in `design/ccc-renders/`) and the tokens in `src/app/globals.css`.
- **Tasks walked end to end:**
  1. First-run setup (setup code, name, email, password, then the 7-step tour)
  2. Add a receipt (upload a photo, review the read fields, save)
  3. Log a mileage trip (Add trip, typed miles)
  4. Export a packet (Make a report, then the PDF)
- **Also covered:** admin setup (chart import, mileage rate, People & invites), Spending, Settings, keyboard traversal on desktop, page landmarks.
- **Not covered:** the real Claude extraction, iPhone Safari and Home Screen mode, the share-sheet Shortcut, email sending, and a wrong-setup-code error (the screenshot was taken while the form still said "Saving…", so the error text was never seen).
- **Accessibility scope:** informal checks only. [ASSUMPTION: formal WCAG compliance is out of scope for an internal church tool.]

## Usability and task clarity

**Score: Friction.** All four tasks complete in a few taps, and the wording is warm and plain throughout. The friction comes from defaults and missing guidance, not from the layout.

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| **UX-1 — No account guard** | High | The review form lets you save with no account. Without a chart it says "No accounts yet" with a link to import one, but Save still works. The packet then prints a page headed "No account", and nothing warns before export. | [review](imports/26-review-filled.png), [packet](imports/packet-page-2.png), `src/components/ExpenseForm.tsx` |
| **UX-2 — Reimbursable default off** | High | New receipts default to not reimbursable (commit `88ee93d`, intentional). In an app built for reimbursement, the "Awaiting reimbursement" tile shows $0.00 next to an unsubmitted $14.27 receipt, and the packet prints "Reimbursable: No". The checkbox sits mid-form with no explanation. | [home](imports/61-desktop-home.png), [review](imports/26-review-filled.png) |
| **UX-3 — No admin setup path** | Medium | The tour covers using the app, not setting it up. A new admin's first receipt hits "No accounts yet", and their first trip hits "No mileage rate is set yet". | [home after tour](imports/21-home-after-tour.png), [trip list](imports/51-mileage-one-trip.png) |
| **UX-4 — Drafts hidden on Expenses** | Medium | An uploaded receipt that hasn't been saved appears only on Home ("Waiting for review"). The Expenses tab says "0 expenses · No expenses yet" at the same moment. | [home waiting](imports/43-home-waiting.png), `src/lib/expenses.ts:211` |
| **UX-5 — Two steps to pick a file** | Low | On Home, "Choose a file or from your library" opens the Add page, which asks for the file again. | `src/app/(app)/page.tsx`, `src/components/AddReceiptButtons.tsx` |
| **UX-6 — Rate notice isn't a link** | Low | "Set it in Settings → Mileage rate" is plain text. Users who aren't admins can't set the rate anyway. | mileage page |
| **UX-7 — Sole admin can demote self** | Low | People & invites offers "Make user" on yourself when you're the only admin. The server refuses, but the button shouldn't be offered. | [org](imports/35-org.png), `src/components/OrgManager.tsx:109` |
| **UX-8 — Submit is on by default** | Low | In Make a report, "Mark these as submitted" is pre-ticked. Creating a PDF just to preview it marks the expenses submitted. | [report panel](imports/48-report-panel.png) |

**Works well:** the report panel's live count ("Create PDF (1 expense · $14.27)"), chart import with a preview before anything changes, the period chips on Mileage, the tour's "Tell us about you" step that feeds suggestions, and plain-English help in every hint.

## Visual hierarchy and craft

**Score: Strong.** The Christ Community Church system is applied with discipline: one terracotta primary per screen, a charcoal secondary, Porcelain cards, consistent 12px corners, and a mono eyebrow style used sparingly. Home has a clear focal order: Add receipt, then Add mileage, then status tiles, then Recent. The sign-in screen's shield graphic is a distinctive touch.

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| **VC-1 — Raw ISO dates** | Low | Expense rows show `2026-12-10`, while Mileage shows a "DEC 10" badge and the packet shows "Dec 10, 2026". | [expenses](imports/47-expenses-list.png), `src/components/ExpenseRow.tsx:36` |
| **VC-2 — Amount shown twice** | Low | The default name "Starbucks, $14.27" [ASSUMPTION: seen with fake reading; real Claude names may differ] repeats the total that already sits right next to it on every row. | [expenses](imports/47-expenses-list.png) |
| **VC-3 — Unstyled file input** | Low | The chart import uses the browser's native "Choose File · No file chosen" control, the only unstyled control in the app. | [chart](imports/41-chart-imported.png), `src/components/AccountsManager.tsx:137` |
| **VC-4 — Clipped select** | Low | The invite role select is cut off: "Use the app (own receipts and mileag". | [org](imports/35-org.png), `src/components/OrgManager.tsx` |

## State and edge coverage

**Score: Adequate.** Every list has a friendly empty state, loading uses skeletons, errors use `role="alert"`, and the README describes an offline page. The gaps are around receipts that haven't been saved yet, and location.

| Surface | Cold load | Empty | Error | Partial / stale | Permission |
|---|---|---|---|---|---|
| Home | ✓ | ✓ "No expenses yet" | — | ⚠ Draft rows show only the vendor (no date, amount or photo) | n/a |
| Review receipt | ✓ skeleton | ⚠ "No accounts yet" but Save still allowed (UX-1) | ✓ warn alerts | ⚠ Drafts drop off Home after 30 days with no notice (`src/lib/expenses.ts:239`) | n/a |
| Expenses | ✓ | ✓ with CTA | — | ⚠ Waiting drafts not shown (UX-4) | n/a |
| Mileage / Add trip | ✓ | ✓ | ✓ no-rate notice | — | ⚠ The "Location is turned off" box sits above From/To and pushes the fields down ([trip sheet](imports/32-trip-sheet.png)) |
| Spending | ✓ | ✓ "Try a different time frame" | — | — | n/a |
| Settings › Admin | ✓ | ✓ | ✓ | — | ⚠ Self-demote offered (UX-7) |
| Packet PDF | — | ⚠ prints "No account" page (UX-1) | — | — | — |

- **ST-1 — Drafts expire silently** (Low): drafts leave Home after 30 days with no notice, and draft rows show only the vendor. Fixed in S4.
- **ST-2 — Location notice pushes fields down** (Low): fixed in S7.

## Accessibility and keyboard

**Score: Adequate** (informal checks).

- **Good:** `lang="en"`, one `main`, one `nav`, one `h1` per page, labeled fields, a visible 2px focus outline on every tab stop, a logical tab order (content, then the bottom nav), touch targets of 44–56px, and `aria-live` on the tour's step counter.
- **AX-1 — Tiny nav labels** (Low): bottom-nav labels are 10px mono uppercase (`src/components/BottomNav.tsx:26`), and 4 other places use 10–11px text. That is hard for older staff to read. Use at least 12px.
- **AX-2 — No skip link** (Low): there's no skip link. This matters little, because the nav comes after the content.

## Responsive and consistency

**Score: Adequate.** On desktop the app is a centered single column with the bottom tab bar ([desktop](imports/61-desktop-home.png)). That works for occasional desktop use; no layout breaks or overflow were seen.

- **RC-1 — Period chips differ** (Low): Mileage period chips scroll sideways off-screen ("Last…" is cut off), while Spending's chips wrap onto two rows. Pick one pattern.
- **RC-2 — Church name hardcoded** (Low): "Christ Community Church" is hardcoded on the sign-in screens and the PDF header (2 places in `src/`), while the editable organization name defaults to "My organization". Either use the org name or drop the editable field. [ASSUMPTION: the app serves only this church.]

## Remediation backlog

Each slice is sized for one `bmad-build` run, highest impact first.

| Slice | Severity | Target surfaces / files | Fix | Verification check |
|---|---|---|---|---|
| **S1 — Account guard** | High | `ExpenseForm.tsx`, `ExpensesToolbar.tsx`, packet export | When saving with no account, show an inline amber note ("No account yet; the packet will say 'No account'") with Save still allowed. Before Create PDF, show "N expenses have no account" with a link to filter them. | Save a receipt with no account and see the note. Make a report and see the count. The test suite stays green. |
| **S2 — Reimbursable default** | High | `ExpenseForm.tsx`, `src/lib/expenses.ts`, settings | **Blocked on Q1.** Proposed: remember each person's last choice, and move the toggle next to Total with a one-line hint. | A new receipt follows the person's last choice, and the Home tile updates. |
| **S3 — Admin setup checklist** | Medium | `src/app/(app)/page.tsx`, new component | For admins, show a "Finish setting up" card on Home: import the chart, set the mileage rate, invite people, make the first backup. Each item ticks itself off from real data, and the card hides when all are done. | A fresh install shows 4 items; each ticks off after its action; the card disappears at 4/4. |
| **S4 — Drafts everywhere** | Medium | `src/app/(app)/expenses/page.tsx`, `page.tsx`, `listDrafts` | Show "Waiting for review" at the top of Expenses too. Draft rows show date, total and a thumbnail. Drafts older than 25 days show "will be hidden in N days". | Upload without saving; the draft appears on both Home and Expenses with its details. |
| **S5 — Dates and names** | Low | `ExpenseRow.tsx`, default name in extraction | Format row dates like Mileage ("Dec 10"). Default the name to the vendor alone, without the amount. | Rows read "Starbucks · Dec 10 · $14.27". |
| **S6 — Polish bundle** | Low | `AccountsManager.tsx`, `OrgManager.tsx`, `BottomNav.tsx`, mileage notice, Home file link, Mileage chips | Use a styled file button (VC-3); a role select that wraps (VC-4); nav labels ≥12px (AX-1); turn the rate notice into a link for admins and "ask your admin" for others (UX-6); hide self-demote for the sole admin (UX-7); open the file picker directly from Home (UX-5); make the period chips wrap (RC-1). | Screenshots at 390px show no clipped text, and every changed control works. |
| **S7 — Trip sheet location notice** | Low | `TripSheet.tsx`, `PlaceField.tsx` | Collapse the location-off help into one line ("Location off — how to turn it on") below the From/To fields. | With location denied, From/To sit at the top of the sheet. |

Deferred: UX-8 (submit pre-ticked) is on hold until Q2 is answered. RC-2 (branding) is on hold until Q3.

## Open questions

- **Q1 — Reimbursable default:** why were new receipts set to "not reimbursable" in `88ee93d`? Is that because most receipts are paid on a church card? Owner: you. Revisit before building S2.
- **Q2 — Submit on PDF:** should creating a packet PDF mark expenses submitted by default? Owner: you. Revisit with S1.
- **Q3 — Branding:** is this app only ever for Christ Community Church? Owner: you. Revisit before any multi-church plans.
