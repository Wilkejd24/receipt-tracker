---
title: 'Browsers enforce the app''s protections'
type: feature
ticket: '4'
created: '2026-12-10'
status: built
baseline_revision: 'dd6b4b48ea5afa6fe002b9398f4d7ed5dcdd89df'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** CAP-4, INV-3

**Problem:** Responses carry no clickjacking, referrer, HSTS or CSP protections (SEC-3). The session cookie is `Secure` only if `COOKIE_SECURE=true` is set (SEC-7). `GET /api/export/packet?submit=1` changes data, so a link on another site opened by a signed-in user marks their expenses submitted (SEC-5).

**Approach:** Send security headers on every response from `next.config.mjs`, with the CSP in report-only mode. Make the cookie `Secure` whenever `NODE_ENV=production` unless `COOKIE_SECURE=false` is set. Remove `submit` from the GET export; Create PDF opens the PDF as before, then marks the unsubmitted expenses through a new authenticated POST.

## Boundaries & Constraints

**Always:** INV-3: the new POST route calls `currentUserId()`. Scope the expense query by `userId`. Keep the confirmed default that creating a packet PDF marks expenses submitted (UX audit Q2).

**Never:** Enforce a CSP (report-only only). Add `includeSubDomains` or `preload` to HSTS. Change `/api/export/email` (already POST). Touch rate limits or logging (story 5). Add a schema change.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| CAP-4 | Headers present | Any response | Has `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security`, and `Content-Security-Policy-Report-Only` incl. `frame-ancestors 'none'` | — |
| CAP-4 | Cookie default | `NODE_ENV=production`, `COOKIE_SECURE` unset | Cookie `secure: true` | — |
| CAP-4 | Cookie opt-out | `COOKIE_SECURE=false` | `secure: false` (plain-HTTP Docker Compose keeps working) | — |
| CAP-4 | Cookie in dev | `NODE_ENV` not production, unset | `secure: false` | — |
| INV-3 | Link-triggered submit | GET `/api/export/packet?submit=1` | PDF returned; nothing marked submitted | — |
| CAP-4 | Create PDF with Mark submitted | POST to new route with the filter query | Unsubmitted expenses in the filter become submitted; reimbursed/submitted untouched | 401 signed out; 400 bad body |
| INV-3 | Another user's expenses | POST with a filter matching only other users' rows | Updates 0 rows | — |

</frozen-after-approval>

## Code Map

- `next.config.mjs` -- `headers()` has only the `/sw.js` entry; add a `/:path*` entry. `/sw.js` keeps its own cache headers.
- `src/lib/session.ts:40` -- `secure: process.env.COOKIE_SECURE === "true"`; the only place cookies are built (`sessionCookie`, used by 5 auth routes).
- `src/app/api/export/[kind]/route.ts:54` -- `recordExport(..., kind === "packet" && q.get("submit") === "1")`; change to `false`, update the doc comment (lines 17–18).
- `src/lib/expense-query.ts:85` -- `recordExport(userId, kind, desc, ids, markSubmitted)` already marks only `status = 'unsubmitted'` rows; `queryExpenses(userId, filter)` is user-scoped. Reuse both; do not use `bulkSetStatus` (it would also reset reimbursed rows).
- `src/app/api/export/email/route.ts` -- POST with `{query}`; the pattern to copy (zod body, `currentUser`). Leave as is.
- `src/components/ExpensesToolbar.tsx:94,102–119` -- `exportUrl` sets `submit=1`; `download("packet")` opens the URL and refreshes 2.5s later. The email path also uses `exportUrl("packet")` for its query, so `submit=1` must still reach `/api/export/email`.
- `.env.example:6-7`, `README.md:39,51,69` -- describe `COOKIE_SECURE`.
- `middleware.ts` `PUBLIC` -- new route is signed-in only; do not add it.

## Tasks & Acceptance

**Execution:**
- [x] `next.config.mjs` -- add the four headers for `/:path*` (HSTS `max-age=15552000`; CSP report-only: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`) -- SEC-3
- [x] `src/lib/session.ts` -- export `cookieSecure(env)`: `COOKIE_SECURE` of `"true"`/`"false"` wins, else `NODE_ENV === "production"`; use in `sessionCookie` -- SEC-7
- [x] `src/app/api/export/[kind]/route.ts` -- stop honoring `submit`; fix comment -- SEC-5
- [x] `src/app/api/export/mark-submitted/route.ts` -- new POST `{query}` → `queryExpenses(userId, parseFilter)` → `recordExport(userId, "packet", description, ids, true)`; returns `{updated}` -- SEC-5
- [x] `src/components/ExpensesToolbar.tsx` -- in `download("packet")` with Mark submitted, after opening the PDF, POST the query without `submit`, then refresh and show the message; keep `submit=1` for the email request -- SEC-5
- [x] `tests/security.test.ts` -- test `cookieSecure` rows, the headers in the config (`await nextConfig.headers()`), and that the mark-submitted route marks only unsubmitted rows for the caller
- [x] `.env.example`, `README.md` -- `COOKIE_SECURE` defaults to on in production; set `false` for plain-HTTP Docker Compose

**Acceptance Criteria:**
- CAP-4: WHEN any page is requested, the response shall carry the four headers above.
- CAP-4: WHILE `NODE_ENV=production` and `COOKIE_SECURE` is unset, the session cookie shall be `Secure`.
- INV-3: WHEN `GET /api/export/packet?submit=1` is requested, the system shall return the PDF and mark nothing submitted.
- CAP-4: WHEN the user ticks Mark submitted and taps Create PDF, the PDF shall open and the unsubmitted expenses in the list shall become submitted.
- INV-3: WHEN the mark-submitted route is called signed out, it shall refuse.

## Implementation Notes

## Plan Change Log

## Review Triage Log

- medium/patched: PDF GET and mark POST fired together, so POST could win and the PDF's `status=unsubmitted` query would 400 — the POST now waits 2.5s (`ExpensesToolbar.tsx`).
- low/patched: README Compose section didn't mention the Secure-by-default cookie for plain-HTTP users — one line added.
- low/rejected: the POST adds a second `export_batches` row — nothing reads that table; a fix needs a new helper.
- false: empty `query` marks every unsubmitted expense — the client sends the same filter the PDF uses, so both cover the same list, as the spec says.
- low/rejected: tests mock `@/lib/api` — the live signed-out 401 was checked against a running build.

## Design Notes

- HSTS is ignored over plain HTTP, so sending it everywhere is harmless for Docker Compose users.
- `frame-ancestors` is ignored in a report-only CSP, so `X-Frame-Options: DENY` is what blocks framing today; it stays after the CSP is enforced.
- Default-on cookie applies only when `COOKIE_SECURE` is unset. `.env.example` already says `false`, so Compose users who copied it keep working; Railway (unset) becomes Secure.
- The mark request waits 2.5s after the PDF opens, so the PDF's own `status=unsubmitted` query has read the list first (found in review).
- The PDF opens before the mark request so Safari's popup rule (window opened synchronously) still holds. If the POST fails, the PDF is still open and the message says marking failed.

## Verification

**Commands:**
- `npm test && npm run typecheck && npm run lint` -- expected: all pass
- `npm run build && npm start`, then `curl -sI localhost:3000/login` -- expected: the four headers present

**Manual checks (if no CLI):**
- Owner confirms `COOKIE_SECURE` and `APP_PASSWORD` in Railway, and after deploy checks the headers with browser dev tools.
