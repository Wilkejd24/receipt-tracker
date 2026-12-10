---
type: initiative
title: "The receipt app is safe to change, hard to lose, and easy for staff to use"
okrs: []
sources:
  - _bmad-output/ux-audit-receipt-tracker/ux-audit-receipt-tracker.md
  - _bmad-output/production-readiness-receipt-tracker/production-readiness-receipt-tracker.md
  - _bmad-output/security-review-receipt-tracker/security-review-receipt-tracker.md
  - _bmad-output/deferred-work.md
companions: []
after: []
risk: medium
---

# The receipt app is safe to change, hard to lose, and easy for staff to use

## Description

This initiative works through the findings the UX audit, the production readiness review and the security review left open, in one ordered backlog. Items already built on `claude/modest-babbage-htpt2x` are excluded: S1, PR-1, SEC-1 and SEC-2. Data and deploy safety come first, then security, then everyday usability.

## Outcome

Christ Community Church staff keep logging card receipts without interruption, and the owner can ship changes knowing a broken build won't deploy, data is copied off the server on a schedule, and outages and full disks are noticed.

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | Deploy safety: code and migrations are checked before Railway deploys them (PR-2, PR-3) | 1 | — |
| CAP-2 | Data recovery: backups leave the server on a schedule without anyone remembering (PR-4) | 2 | — |
| CAP-3 | Operational visibility: the owner hears about downtime and a filling disk (PR-5, PR-6) | 3 | — |
| CAP-4 | Security hardening: browser protections, abuse limits and a security log (SEC-3..SEC-8, deferred SEC-1 items) | 4, 5 | — |
| CAP-5 | Everyday usability: drafts, setup, Home, dates and polish (UX S2..S7) | 6 | — |

## Invariants

- **INV-1 — Additive migrations:** Every schema change shall be additive, because migrations run automatically against live data on startup.
- **INV-2 — Owner scoping:** Every query shall scope expenses and trips by `userId` and accounts by `orgIdOf(userId)`; receipts are never shared between people.
- **INV-3 — Authenticated routes:** Every non-public API route shall call `currentUserId()`, `currentUser()` or `denyUnlessAdmin()`; signed-out routes appear in `PUBLIC` in `src/middleware.ts`.
- **INV-4 — Money in cents:** Every amount shall be stored and computed as integer cents through `src/lib/money.ts`.

## Done when

- A pull request with a failing test, typecheck, lint or migration check is marked red on GitHub, and Railway does not deploy it.
- A backup containing the database and receipt files leaves the server at least weekly with no one pressing a button, and one has been restored as a test.
- The owner gets an email within minutes when `/api/health` fails, and admins see a warning in Settings when the volume passes 80% full.
- Security review gaps SEC-3 to SEC-8 are closed or accepted in writing.
- UX slices S2 to S7 are built, and the staff tasks from the audit (add a receipt, log a trip, make a packet, first-run setup) pass at phone size.

## Boundaries

- Non-goal: multi-church support. The app is only for Christ Community Church (UX audit Q3).
- Non-goal: changing the defaults confirmed in the UX audit (not reimbursable by default, Q1; creating a packet PDF marks expenses submitted, Q2).
- Non-goal: new features beyond the review findings.
- Touch point: Railway service settings (healthcheck path, Wait for CI, variables, volume backups); owner: the owner (hitl steps in stories 1–4).
- Touch point: GitHub Actions; owner: story 1.

## References

- ux-audit — _bmad-output/ux-audit-receipt-tracker/ux-audit-receipt-tracker.md, section Remediation backlog
- production-readiness — _bmad-output/production-readiness-receipt-tracker/production-readiness-receipt-tracker.md, section Launch blockers and verdict
- security-review — _bmad-output/security-review-receipt-tracker/security-review-receipt-tracker.md, section Remediation plan
- deferred — _bmad-output/deferred-work.md

## Notes

- Decision (2026-12-10): one initiative holding stories directly rather than epics. Each capability here is one or two stories, so separate epics would add folders without adding clarity.
- Decision (2026-12-10): the owner approved the 11-story list and its order as drafted.
- Decision (2026-12-10): order is data and deploy safety, then security, then UX, as the owner asked.
- Decision (2026-12-10): small findings that share code are merged into one story each (for example, SEC-3, SEC-5 and SEC-7 into story 4; UX-5, UX-6, UX-7, VC-3, VC-4, AX-1, RC-1 and RC-2 into the S6 polish bundle).
- Decision (2026-12-10): the owner asked to build all UX changes as one story. Story 6 now covers UX slices S2–S7, built in the order S4, S3, S2, S5, S7, S6.
- Dropped: stories 7, 8, 9, 10 and 11 were merged into story 6 on 2026-12-10, at the owner's request.
- Open question: Where should automatic backups go: a weekly email to the owner, or a cloud storage account the owner controls? Owner: Justin. Blocks story 2.
- Assumption: Railway deploys from `main` and offers a "Wait for CI" setting and volume backups (from memory in the readiness review; to verify in stories 1–2).
