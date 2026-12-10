---
title: "Production Readiness — Receipts & Mileage"
template: production-readiness
status: final
created: "2026-12-10"
updated: "2026-12-10"
sources:
  - "Repository at commit 2b872b3: README.md, Dockerfile, docker-entrypoint.sh, docker-compose.yml, next.config.mjs"
  - "src/db/index.ts, src/lib/storage.ts, src/lib/backup.ts, src/lib/extract.ts, src/lib/email.ts, src/lib/geo.ts, src/lib/ratelimit.ts, src/lib/session.ts, src/app/api/health, src/app/api/version, src/app/api/auth/setup"
  - "tests/phase6.test.ts (backup and restore), AGENTS.md (no CI; migration snapshot pitfall)"
---

# Production Readiness — Receipts & Mileage

## Table of Contents

- [Summary](#summary) — verdict and the four things to fix
- [Service and criticality](#service-and-criticality) — what breaks and for whom
- [Dependency and failure modes](#dependency-and-failure-modes) — every dependency, checked
- [Capacity and scaling limits](#capacity-and-scaling-limits) — where it runs out first
- [Observability and alerting](#observability-and-alerting) — how you'd find out
- [Recovery and security hygiene](#recovery-and-security-hygiene) — backups, rollback, secrets
- [Launch blockers and verdict](#launch-blockers-and-verdict) — owned actions

## Summary

**Verdict: Conditional Go.** The app is already live. Keep running it, but close the four gaps below in the next few weeks.

The app is built well for its size. It runs as a single container with SQLite on one volume, outside calls have timeouts, the login limit survives restarts, the backup snapshot stays consistent while the app is in use, and a test proves a restore works. The risk is in **deploys and data recovery**, not in load.

**Service tier:** internal, low traffic. Expense records are financial records, so **losing data is serious; downtime is not**.

**Top risks:**
1. **No safety copy before automatic migrations** (PR-1). Every deploy changes the live database on its first request, with no snapshot taken first.
2. **Nothing checks code before it deploys** (PR-2). Railway redeploys on every push, and there is no CI. The known `db:generate` trap (PR-3) produces a migration that would stop the app starting.
3. **Backups depend on someone remembering** (PR-4). The only backup is an admin pressing Download. Up to 30 days of receipts can be lost before the app even nudges.

**Sign-off owner:** you, as the app owner and admin. [ASSUMPTION: there is no separate on-call person.]

## Service and criticality

- **Boundary:** one Next.js server (standalone output) in a Docker container on Railway, serving the phone app, its API, PDF and spreadsheet exports, and backups. All state lives in `app.db` (SQLite, WAL mode) and `files/` on one volume mounted at `/data`. Docker Compose on a home machine is the documented alternative.
- **Who depends on it:** church staff logging church-card receipts and mileage, and whoever reconciles the card statements.
- **Blast radius:**
  - **Downtime** delays logging. Receipts can still be photographed and added later, and the app shows an offline page. Low impact.
  - **Data loss** means lost receipt images and lost account coding for card statements, which have to be recreated by hand. High impact.
- **Reliability targets:** [ASSUMPTION: no formal targets exist; proposed for an internal tool]
  - Availability: best effort, with an outage noticed within one working day.
  - Data loss on server failure (RPO): ≤ 24 hours.
  - Time to restore from backup (RTO): ≤ 4 hours.
- **On-call:** none. You find out about problems from people telling you.

## Dependency and failure modes

```mermaid
flowchart LR
  phone[Phone / browser] -->|HTTPS| app[Next.js container]
  app --> db[(SQLite app.db<br/>/data volume)]
  app --> files[(files/<br/>/data volume)]
  app -. 60s timeout, retries .-> claude[Claude API<br/>optional]
  app -. 30s timeout .-> resend[Resend email<br/>optional]
  app -. 8–10s timeout, throttled .-> osm[OpenStreetMap<br/>Nominatim / OSRM]
  app -.->|local process| poppler[pdftoppm]
```

The solid lines are hard dependencies. The dotted lines are optional: if one fails, a feature degrades and the rest of the app keeps working.

| Mode | Status | Evidence / behavior | Action |
|---|---|---|---|
| Claude API down, slow or rate-limited | pass | 60s timeout, retries with backoff (`src/lib/extract.ts:5`, `:147`). On failure the receipt is kept, the person sees why and types the fields by hand. Failures are logged (`src/lib/expenses.ts:62`). | — |
| Resend down | pass | 30s timeout (`src/lib/email.ts:34`). Email is optional, and the PDF download still works. | — |
| OpenStreetMap down or rate-limited | pass | 8–10s timeouts with a request throttle (`src/lib/geo.ts:44`, `:63`). Miles can be typed by hand. | — |
| Migration fails or corrupts data on deploy | **gap** | Migrations run on the first database use after start (`src/db/index.ts:21`), against live data, with no snapshot first. A failed migration leaves the app returning 500s. | PR-1 |
| Bad migration generated by tooling | **gap** | `npm run db:generate` re-adds two columns because snapshots 0009/0010 are missing (AGENTS.md). The next start would fail with "duplicate column". | PR-3 |
| Broken code deployed | **gap** | No CI. Railway redeploys on every push to the deploy branch. [ASSUMPTION: auto-deploy from `main` as the README describes.] | PR-2 |
| Rolling back a deploy | unverified | Railway can redeploy an earlier build (from memory). Old code against a newer schema works only while migrations stay additive (AGENTS.md rule). | Covered by PR-1 |
| Volume missing or detached | pass | The app follows Railway's volume path and shows a red warning on every screen when no volume is attached (`src/lib/storage.ts`). | — |
| Disk full on the volume | unverified | Uploads are capped at 25 MB each (`src/lib/files.ts:11`), and Settings shows storage used. Nothing warns before the volume fills, and the volume size is unknown. | PR-6 |
| Memory spike from image or PDF processing | unverified | sharp, HEIC conversion and pdftoppm run in the web process. One 25 MB HEIC or a many-page PDF could spike memory; untested at Railway's limit. | Accept for now |
| Two writes at once | pass | WAL mode with a 5s busy timeout (`src/db/index.ts:17–19`). Fine for a handful of people. | — |
| Secret missing or too short | pass | The app refuses to sign sessions when `SESSION_SECRET` is under 32 characters (`src/lib/session.ts:8`). Setup refuses to run on Railway without `APP_PASSWORD` (`src/app/api/auth/setup/route.ts:27`). | — |
| Brute-force login | pass | 5 tries per 15 minutes per IP, stored in SQLite so the limit survives restarts (`src/lib/ratelimit.ts`). | Deeper check in the security review |
| Server clock wrong | n/a | Single server; dates come from receipts. | — |

## Capacity and scaling limits

- **Load:** a handful of staff and probably fewer than a few hundred receipts a month. [ASSUMPTION: no usage numbers were supplied.] There are no load tests, and none are needed at this size.
- **First thing to run out under 10× load:** disk, not CPU. Every receipt keeps its untouched original plus a processed copy. The second is memory during image or PDF conversion when several people upload at once.
- **Protection in place:** the 25 MB upload cap, the login rate limit, and the throttle on calls to OpenStreetMap.
- **Not a concern:** SQLite throughput or connection limits. One process with one file is the right choice at this scale; don't add a database server.

## Observability and alerting

- **Health:** `GET /api/health` runs `select 1` against the database (`src/app/api/health/route.ts`), and the Dockerfile has a `HEALTHCHECK`. Railway ignores Docker health checks and uses its own healthcheck path setting [from memory; unverified]. No `railway.json` sets one, so Railway may not be checking health at all. **Gap**, PR-5.
- **Version:** `GET /api/version` returns the build ID, and an update banner tells open phones to reload after a deploy. Good.
- **Logs:** only 1 `console.error` in the whole of `src/` (receipt reading failures). Server errors elsewhere reach Railway's logs only through Next.js defaults. Acceptable for an internal tool.
- **Alerts:** none. Nothing tells you when the app is down, a deploy fails, a backup is overdue or the disk is filling. The in-app Settings status card is the only dashboard. **Gap**, PR-5 and PR-6.

## Recovery and security hygiene

| Check | Status | Evidence |
|---|---|---|
| Backup content and consistency | pass | Uses SQLite's online backup API plus every receipt file, streamed as a zip (`src/lib/backup.ts`). |
| Restore works | pass in tests; unverified in production | `tests/phase6.test.ts:44–53` restores a backup and opens it. No restore has been done on Railway, and the README's restore needs `railway ssh`. |
| How often backups happen (RPO) | **gap** | Manual download only, nudged after 30 days. Real RPO is "since you last remembered". |
| Off-site copy | unverified | Depends on where the admin saves the zip. Railway volume backups may exist as a platform feature [from memory; unverified]. |
| Pre-deploy snapshot | **gap** | None (PR-1). |
| Rollback | unverified | Railway redeploy (from memory); safe only while migrations stay additive. |
| Secret rotation | pass (manual) | Changing `SESSION_SECRET` signs everyone out, which is acceptable. `APP_PASSWORD` is used only at setup and for owner recovery. |
| Kill switches | n/a | Optional features already switch off when their key is missing: no `ANTHROPIC_API_KEY` means typing by hand, no `RESEND_API_KEY` means no email button. |

## Launch blockers and verdict

| Finding | Severity | Launch blocker? | Owner | Mitigation / acceptance |
|---|---|---|---|---|
| **PR-1 — No snapshot before migrations** | High | Fix within weeks | You (build: `bmad-build`) | In `openDb`, when migrations are pending, copy `app.db` to `backups/pre-migrate-<timestamp>.db` with SQLite's backup API and keep the last 3. Test that a pending migration creates a snapshot. |
| **PR-2 — No CI before deploy** | High | Fix within weeks | You | Add a GitHub Actions workflow running `npm ci`, test, typecheck and lint, with poppler-utils installed, on pull requests and pushes. In Railway, enable "Wait for CI" so a red build doesn't deploy [Railway setting name from memory; verify]. |
| **PR-3 — Missing migration snapshots** | Medium | Fix before the next schema change | You (build) | Regenerate a snapshot for 0010 so `npm run db:generate` comes out clean. Then remove the pitfall line from AGENTS.md. |
| **PR-4 — Manual-only backups** | High | Fix within weeks | You | Short term: turn on Railway volume backups if the plan offers them [verify]. Lasting fix: a scheduled off-site copy, such as a weekly emailed or uploaded backup zip. Decide the target RPO (proposed ≤ 24h). |
| **PR-5 — No outside uptime check** | Medium | No | You | Set Railway's healthcheck path to `/api/health` and add a free uptime monitor that emails you. |
| **PR-6 — No disk-space warning** | Low | No | You (build) | Show volume free space in the Settings status card and warn admins below 20%. |
| Memory spikes during image conversion | Low | No | — | Accepted at current scale. Revisit if uploads fail on large HEIC or PDF files. |
| Restore never rehearsed on Railway | Medium | No | You | Do one restore drill into a scratch Railway service, time it and record the RTO. |

**Verdict: Conditional Go.** Keep the app in service. PR-1, PR-2 and PR-4 should close in the next few weeks, because together they decide whether one bad deploy or one lost volume costs you church records. The rest can be done as time allows.
