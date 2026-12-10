# Walkthrough: PR 9, Browsers enforce the app's protections

Target: [PR 9](https://github.com/Wilkejd24/receipt-tracker/pull/9), commit `f29a606` on `claude/browser-protections-179694377730496`. Current block: 2.

- [x] **1. Intent**
- [ ] **2. Broad strokes** (current, unvisited)
- [ ] **3. Browser protections: headers and cookie**
- [ ] **4. Marking submitted moves from GET to POST**
- [ ] **5. Periphery**

## 1. Intent

Source: the story's plan, [plan](../initiative-review-fixes/tickets/story-browsers-enforce-the-app-s-protections-plan.md), Intent section.

**Problem:** Responses carry no clickjacking, referrer, HSTS or CSP protections (SEC-3). The session cookie is `Secure` only if `COOKIE_SECURE=true` is set (SEC-7). `GET /api/export/packet?submit=1` changes data, so a link on another site opened by a signed-in user marks their expenses submitted (SEC-5).

**Approach:** Send security headers on every response from `next.config.mjs`, with the CSP in report-only mode. Make the cookie `Secure` whenever `NODE_ENV=production` unless `COOKIE_SECURE=false` is set. Remove `submit` from the GET export; Create PDF opens the PDF as before, then marks the unsubmitted expenses through a new authenticated POST.

## 2. Broad strokes

Three separate fixes: two small config-level changes, and one data-changing action moved from GET to POST. Open these in order:

1. [`next.config.mjs:30`](../../next.config.mjs): one `/:path*` entry adds the four security headers to every response.
2. [`src/lib/session.ts:35`](../../src/lib/session.ts): `cookieSecure()` decides whether the session cookie is `Secure`; on in production unless `COOKIE_SECURE` says otherwise.
3. [`src/app/api/export/[kind]/route.ts:54`](../../src/app/api/export/[kind]/route.ts): the GET export always passes `false` to `recordExport`, so a link can never mark anything submitted.
4. [`src/app/api/export/mark-submitted/route.ts:31`](../../src/app/api/export/mark-submitted/route.ts): the new signed-in POST that does the marking; [`ExpensesToolbar.tsx:120`](../../src/components/ExpensesToolbar.tsx) calls it 2.5 seconds after the PDF opens.

## 3. Browser protections: headers and cookie

(Written when block 3 is presented.)

## 4. Marking submitted moves from GET to POST

(Written when block 4 is presented.)

## 5. Periphery

(Written when block 5 is presented.)
