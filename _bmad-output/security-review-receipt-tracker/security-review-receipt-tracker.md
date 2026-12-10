---
title: "Security review: receipt-tracker"
template: security-review
version: 1.3.0
status: final
created: "2026-12-10"
updated: "2026-12-10"
sources:
  - src/lib/session.ts
  - src/lib/auth.ts
  - src/lib/api.ts
  - src/middleware.ts
  - src/app/api/auth/login/route.ts
  - src/app/api/auth/recover/route.ts
  - src/app/api/auth/setup/route.ts
  - src/app/api/share/route.ts
  - src/lib/share-key.ts
  - src/app/api/files/[id]/route.ts
  - src/lib/files.ts
  - src/lib/tabular.ts
  - src/app/api/backup/route.ts
  - src/app/api/export/[kind]/route.ts
  - src/app/api/org/members/[id]/route.ts
  - src/lib/password.ts
  - src/lib/geo.ts
  - src/lib/email.ts
  - next.config.mjs
  - npm audit --omit=dev (run in this session, 2026-12-10)
---

# Security review: receipt-tracker

## Table of Contents

- [Scope and system](#scope-and-system): what is in and out, the standard used
- [Architecture and data flows](#architecture-and-data-flows): trust boundaries
- [Key request flows](#key-request-flows): login, owner recovery, Shortcut upload
- [Findings](#findings): one row per OWASP Top 10 category
- [Risk decisions](#risk-decisions): what is accepted as-is
- [Remediation plan](#remediation-plan): ordered fixes
- [Open questions](#open-questions)

## Scope and system

**In scope:** the Next.js app as it stands at this branch: auth (login, sessions, invites, password reset, first-run setup, owner recovery via `APP_PASSWORD`), roles (admin/user in one organization), expenses, trips, accounts, file upload and serving, the signed-out Shortcut upload endpoint `/api/share`, CSV/XLSX/PDF exports, the admin backup zip, and outbound calls (Anthropic, Resend, OpenStreetMap Nominatim/OSRM).

**Out of scope:** Railway's platform and proxy configuration (not visible from the repo), the Anthropic/Resend accounts, people's phones. No penetration test was run; findings come from reading code plus one `npm audit` run.

**Standard:** OWASP Top 10:2025 categories, walked one at a time. [ASSUMPTION: the 2025 category list is quoted from memory; the rows map cleanly onto the 2021 list if you prefer that.]

**The system:** a phone-first app Christ Community Church staff use to photograph receipts (mostly church credit card charges), assign them to accounts, log mileage, and produce PDF packets. It holds receipt images, amounts, merchants, account numbers, trip addresses, staff names and emails, and password hashes. One organization; a handful of users; admins can see member lists and download a backup of everyone's data.

## Architecture and data flows

```mermaid
flowchart LR
  phone[Staff phone browser] -- HTTPS, session cookie --> rail[Railway edge proxy]
  shortcut[iOS Shortcut] -- HTTPS, upload key --> rail
  rail --> app[Next.js app<br/>middleware + API routes]
  app --> db[(SQLite on /data volume)]
  app --> files[(Receipt files on /data)]
  app -- receipt image --> claude[Anthropic API]
  app -- invite / reset / report email --> resend[Resend]
  app -- trip addresses --> osm[OSM Nominatim / OSRM]
  admin[Admin] -- backup zip download --> app
```

Trust boundaries: the internet to Railway's edge; the app to the volume (fully trusted); the app to three outside services, which receive receipt images, email addresses and trip addresses respectively.

## Key request flows

```mermaid
sequenceDiagram
  participant C as Client
  participant P as Railway proxy
  participant A as App
  participant D as SQLite
  Note over C,A: Login
  C->>P: POST /api/auth/login (email, password)
  P->>A: adds X-Forwarded-For
  A->>D: isLimited(ip:<first XFF>), isLimited(email:)
  A->>D: bcrypt compare (cost 11)
  A-->>C: Set-Cookie session JWT (365 d, httpOnly, lax)
  Note over C,A: Owner recovery
  C->>A: POST /api/auth/recover (APP_PASSWORD, new password)
  A->>D: isLimited(recover:<first XFF>) — only limit
  A-->>C: admin password reset + session
  Note over C,A: Shortcut upload (signed out)
  C->>A: POST /api/share (upload key header, file)
  A->>A: global in-memory failure counter (20 / 15 min)
  A->>D: sha256(key) lookup, magic-byte type check, save
```

## Findings

### A01 Broken access control — pass

Every non-public route calls `currentUserId()`, `currentUser()` or `denyUnlessAdmin()`; the routes that don't are exactly the `PUBLIC` list in `src/middleware.ts`. Queries are scoped by `userId` (expenses, trips, files — `/api/files/[id]` checks ownership) and by `orgIdOf()` (accounts). Backup and member management are admin-only. One related low-severity gap is listed under A06 (state change on GET).

### A02 Security misconfiguration — gap, medium

- **SEC-3 No security headers.** `next.config.mjs` sets headers only for `sw.js`: no `Content-Security-Policy`, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy` or `Strict-Transport-Security`. Clickjacking of the signed-in app is possible, and there is no second line of defence if an XSS ever lands. File responses do send `nosniff`. **Medium.**
- **SEC-7 Secure cookie is opt-in.** The session cookie gets `Secure` only when `COOKIE_SECURE=true`. Railway serves HTTPS, so the risk is a misconfigured deploy, not today's one. [ASSUMPTION: production has `COOKIE_SECURE=true` set — not visible from the repo.] **Low.**

### A03 Software supply chain failures — gap, high

**SEC-2 Known advisories in production dependencies.** `npm audit --omit=dev`, run in this session, reports 14 (3 high, 11 moderate). High: `exceljs` (through `unzipper`, Zip Slip on extraction), `unzipper`, `postcss` (through `next`). Moderate includes `next` itself and `archiver`. The app only *writes* XLSX (`src/lib/tabular.ts`, `src/lib/mileage-report.ts`) and zips (`src/lib/backup.ts`); account import takes pasted text, and nothing in `src/` reads an archive, so the Zip Slip path is not reachable today. `npm audit fix --force` would downgrade `exceljs` to 1.7.0, so the fix is a targeted upgrade or `overrides`, not the forced fix. No CI means nothing catches new advisories (production readiness PR-2). **High** by advisory count; **medium** in practice, since the worst advisory is not reachable.

### A04 Cryptographic failures — pass

bcrypt cost 11 for passwords; invite (7-day) and reset (24-hour) tokens are 32 random bytes stored as sha256; the upload key (`rt_` + 24 bytes) is stored hashed; sessions are HS256 JWTs signed with `SESSION_SECRET`. HTTPS is terminated by Railway. Data at rest on the volume is not encrypted by the app (accepted — see Risk decisions).

### A05 Injection — pass

Drizzle with parameterized `sql` templates throughout (including the new `noaccount` filter). Exports guard spreadsheet formulas: CSV prefixes cells matching `^[=+\-@\t\r]`, XLSX prefixes strings starting with `=+-@`. React escapes output. PDF tools (`pdftoppm` etc.) are called with argument arrays and server-generated paths [ASSUMPTION: no shell string interpolation — spot-checked, not exhaustive].

**LLM extraction:** a receipt image could carry text meant to steer Claude. Output is a structured tool call (amount, date, merchant, suggested account) that a person reviews before saving, and the model has no tools that act. Worst case is a wrong pre-filled field. **Pass.**

### A06 Insecure design — gap, low

- **SEC-4 Shortcut upload lock-out.** `/api/share` counts bad keys in one global in-memory bucket (20 per 15 minutes). Anyone can send 20 junk requests and block every staff member's Shortcut uploads for 15 minutes, repeatedly. Key guessing itself is infeasible (24 random bytes). Fix: key the counter by client IP (see SEC-1 for which IP) and keep a high global ceiling. **Low.**
- **SEC-5 GET that changes data.** `GET /api/export/packet?submit=1` marks expenses submitted. With a `lax` cookie, a link on another site opened by a signed-in user would mark their expenses submitted. No data is exposed and it is reversible. Fix: move "mark submitted" to a POST. **Low.**

### A07 Authentication failures — gap, high (unverified)

**SEC-1 Rate limits trust a client-supplied IP.** Every auth route (`login`, `recover`, `setup`, `reset`, `invite`) keys its limit on the *first* `X-Forwarded-For` value. Proxies normally *append* the real client IP, so the first value is whatever the client sent. If Railway behaves that way, an attacker rotates that header and the per-IP limit never fires.

- On **login** the per-email limit still holds, so guessing one person's password stays slow. Impact: low.
- On **recover** the per-IP key is the *only* limit. `/api/auth/recover` accepts `APP_PASSWORD` and resets the owner's password, so an unlimited guess rate against `APP_PASSWORD` means admin takeover and every receipt. How bad depends on how strong `APP_PASSWORD` is.

Severity **high**, status **unverified**: it turns on how Railway's proxy builds `X-Forwarded-For`, which I have not tested. Fix regardless: use the right-most (proxy-added) value or Railway's own client-IP header, and add a global limit on `recover` (for example 10 failures per hour across all clients), since it is used about never.

- **SEC-6 Year-long sessions.** Session JWTs last 365 days. They are revocable: the `sv` session-version claim is bumped on password change, and every request re-checks `sv` and refuses disabled members (`src/lib/auth.ts:60–62`). A lost phone is handled by changing the password or an admin disabling the member. **Low, accepted.**

### A08 Software or data integrity failures — pass

Uploads are typed by magic bytes (PDF/JPEG/PNG/HEIC), not by name or MIME header, and capped at 25 MB. No deserialization of untrusted data; no auto-update from outside sources. The update banner only *tells* the admin a new version exists. Deploy integrity relies on GitHub + Railway (out of scope).

### A09 Security logging and alerting failures — gap, low

**SEC-8 No security event log.** The only server log line is extraction failure (`src/lib/expenses.ts:62`). Failed logins, recovery attempts, rate-limit trips, role changes and backup downloads leave no trace beyond rate-limit rows, so a recovery-guessing attack (SEC-1) would go unnoticed. Fix: one `console.warn` line per such event (Railway keeps logs). **Low.**

### A10 Mishandling of exceptional conditions — pass

Routes return 400/429 JSON on bad input and limits; extraction failure leaves the expense saved for manual entry; image conversion failures are caught. No stack traces were seen in responses [ASSUMPTION: Next.js production mode hides them; not tested against the live app].

### Outside the Top 10: third-party data sharing — note

Trip addresses go to the public OpenStreetMap Nominatim/OSRM servers by default (`src/lib/geo.ts`), and receipt images go to Anthropic. Both are expected for the features; worth one line in whatever staff are told about the app. `NOMINATIM_URL`/`OSRM_URL` allow self-hosting if that ever matters.

## Risk decisions

| Risk | Decision | Why |
|---|---|---|
| SEC-6 365-day sessions | Accept | Phone-first app used weekly; sessions are revocable via `sv`. |
| Data at rest not encrypted by the app | Accept | Railway volume, single tenant, admin-only backups; disk encryption is the platform's job. |
| Addresses to OSM, images to Anthropic | Accept | Needed for the features; self-host switch exists. |
| LLM prompt injection via receipt text | Accept | Output is reviewed by a person and the model cannot act. |

[ASSUMPTION: these acceptances are Winston's recommendation; the owner has not yet signed off.]

## Remediation plan

| # | Action | Owner | Priority | Target |
|---|---|---|---|---|
| SEC-1 | Take client IP from the right-most `X-Forwarded-For` value (one helper in `src/lib/`), add a global failure ceiling on `/api/auth/recover`, test both | Amelia (bmad-build) | P1 | Next build, before PR-1 |
| SEC-2 | Triage `npm audit`: upgrade `next` within 15.x, pin `exceljs`/`unzipper`/`postcss` via `overrides`; re-run audit and the test suite | Amelia | P1 | Same week |
| SEC-3 | Add headers in `next.config.mjs`: `frame-ancestors 'none'`/`X-Frame-Options: DENY`, `Referrer-Policy`, HSTS, a starter CSP in report-only first | Amelia | P2 | With the next deploy |
| SEC-5 | Move "mark submitted" from GET `?submit=1` to POST | Amelia | P3 | Backlog |
| SEC-4 | Per-IP share-key failure counter with a high global ceiling | Amelia | P3 | Backlog |
| SEC-8 | One log line per auth failure, recovery attempt, role change, backup download | Amelia | P3 | Backlog |
| SEC-7 | Confirm `COOKIE_SECURE=true` in Railway; consider defaulting it on when `NODE_ENV=production` | Justin | P3 | Next time in Railway settings |

## Open questions

1. ~~How does Railway's proxy set `X-Forwarded-For`?~~ **Answered 2026-12-10 against the live app** after SEC-1 deployed. Five failed sign-ins carried the forged header `203.0.113.77`, and a sixth carried a new forged value `203.0.113.78`; it was still refused (429). The app limits by an address the client can't set, so SEC-1 holds in production. One check remains: that address must be each caller's own and not a proxy address shared by everyone. **Who:** Justin, by trying a sign-in from another device within 15 minutes of a probe.
2. Is `COOKIE_SECURE=true` set in production, and how long/random is `APP_PASSWORD`? **Who:** Justin (Railway variables).
