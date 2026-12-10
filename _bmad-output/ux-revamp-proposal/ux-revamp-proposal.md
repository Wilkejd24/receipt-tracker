---
title: "UX Revamp Proposal — Receipts & Mileage"
status: draft-for-discussion
created: "2026-12-10"
sources:
  - "_bmad-output/ux-audit-receipt-tracker (all slices S1–S7 now shipped, PR #13)"
  - "src/app/(app)/page.tsx, BottomNav, QuickCapture, ExpenseRow, SwipeRow, tailwind.config"
---

# UX Revamp Proposal

## Where we are
The audit's fixes are in. The brand (terracotta, charcoal, Porcelain) is strong and the copy is plain. What remains is structural: the app is organised around **screens** (Home, Expenses, Spending, Mileage, Settings) when staff think in **jobs**: "I just spent money", "I drove somewhere", "did I get paid back?", "I'm submitting this month".

## Principles
1. **Capture in one thumb-tap, finish later.** Capture is the 90% case; everything else is review.
2. **Show status, not data.** Staff want to know "am I done?", not to read a ledger.
3. **No hidden gestures.** Anything swipe-only must also be visible.
4. **Make the month the unit.** Reimbursement is submitted per period, so the app should be too.

## Proposed changes (highest value first)

| # | Change | Why (evidence) |
|---|---|---|
| R1 | **Center "+" capture button in the bottom bar** (camera) with a pop-up of Receipt / Trip / Choose file. Nav becomes Home · Expenses · [+] · Mileage · More. Spending moves into Expenses as a view toggle; Settings goes under "More". | Add receipt and Add mileage take two 72px slabs of Home today, so capture is only one tap on one screen. A persistent + makes it one tap everywhere, and frees the Home screen. Five tabs with 10–12px labels is also crowded. |
| R2 | **Home becomes a "this month" status card**: one headline ("3 receipts need an account · $214 not yet submitted") with one action button (Review / Make report). Recent list below. | Home leads with big buttons then tiles; the user's real question is "what do I need to do?". |
| R3 | **Month-end submit flow**: a "Submit December" wizard (check missing accounts → review totals → PDF → mark submitted). Surfaces the S1 account guard as a checklist, not a warning. | Packet creation lives inside the Expenses toolbar; the highest-stakes task has the least guidance. |
| R4 | **Visible row actions**: replace swipe-only status/delete with a status chip that opens a bottom sheet (Mark submitted / paid back / not reimbursable / delete). Keep swipe as a shortcut. | `ExpenseRow` hides every status change behind swipes: undiscoverable, inaccessible for keyboard and for older staff. |
| R5 | **Review screen as a split card**: receipt photo pinned at top (tap to zoom), 4 key fields (vendor, date, total, account) always visible, everything else under "More details". Account defaults from last use of that vendor. | Fewer fields to confirm; account is the field that goes wrong most. |
| R6 | **Mileage: "Repeat last trip" and saved routes** (Home ⇄ Church) as one-tap chips on the trip sheet. | Trips repeat; typing From/To each time is the slow part. |
| R7 | **Type and contrast pass**: minimum 12px (14px for body helper text), drop all-caps mono for nav and tile labels, use sentence case. Keep mono only for amounts/eyebrows. | 38 uses of `text-xs`; nav labels are small caps mono. Readability for older staff. |
| R8 | **Offline-aware capture**: queue photos taken offline with a "Waiting to upload" badge. | Receipts are often captured in parking lots; a failed upload today shows an error and the user has to take the photo again (camera captures usually are not saved to the library). |

## Out of scope / not recommended
- A desktop dashboard layout. The audit found the centered column works for occasional desktop use.
- Re-theming: the Christ Community Church system stays.

## Suggested sequencing (each is one `bmad-build` slice)
1. R4 + R7 (low risk, accessibility wins)
2. R1 (navigation restructure) with R2
3. R5, R6
4. R3 (month-end flow, depends on R1/R2)
5. R8 (needs service-worker/IndexedDB design, hand to Winston first)

## Questions for you
- Q1: Do staff submit **monthly**, or per receipt/ad hoc? (Decides whether R3 is a wizard or just a better button.)
- Q2: OK to move Spending under Expenses? Who uses it most, staff or admins?
- Q3: Should I mock R1 + R2 as an interactive phone prototype before any build?
