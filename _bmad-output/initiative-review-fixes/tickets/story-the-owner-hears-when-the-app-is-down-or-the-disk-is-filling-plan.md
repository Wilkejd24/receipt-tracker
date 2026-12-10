---
title: 'The owner hears when the app is down or the disk is filling'
type: feature
ticket: '3'
created: '2026-12-10'
status: built
baseline_revision: 'a265de566247dfab947ad3723fd897a4c27b20cf'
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

**Traces:** CAP-3

**Problem:** Nothing tells the owner when the app is down or the data volume is filling (PR-5, PR-6). No `railway.json` sets a healthcheck path, so Railway may not check `/api/health` at all, and Settings shows storage used but not free space.

**Approach:** Add `railway.json` setting the healthcheck path to `/api/health`; document a free outside uptime monitor that emails the owner when `/api/health` fails (the owner creates the account); show the data folder's free space in the Settings status card and warn admins when less than 20% is free.

</frozen-after-approval>

## Implementation Notes

Oneshot: one small config file, a pure disk-space helper with a test, one status field, one status-card row and a README section — about 75 lines, all following existing patterns.

- `railway.json` (new) -- `{"$schema": "https://railway.com/railway.schema.json", "build": {"builder": "DOCKERFILE"}, "deploy": {"healthcheckPath": "/api/health", "healthcheckTimeout": 120}}`. Railway's healthcheck only gates a deploy going live; it does not watch a running app, which is why the outside monitor is still needed. `/api/health` is already in `PUBLIC` (`src/middleware.ts:6`), so no auth change.
- `src/lib/storage.ts` -- add `diskSpace(dir = resolveDataDir())` using `fs.statfsSync` → `{ freeBytes, totalBytes } | null` (null on error or zero blocks), and pure `diskWarning(d)` returning a message when `freeBytes / totalBytes < 0.2`, else null. Reuse `resolveDataDir`; don't change `storageStatus`.
- `src/lib/status.ts` -- add `disk: { freeBytes; totalBytes } | null` to `AppStatus`, filled by `diskSpace()`. Reuse `formatBytes`.
- `src/components/StatusCard.tsx` -- add a "Free space" row (`X free of Y (N%)`, `bad` when warning) and an `alert alert-warn` paragraph with the warning. The card is admin-only already (`settings/page.tsx`), so non-admins never see it.
- `tests/storage.test.ts` -- cover `diskWarning` at 19%/20%/null and `diskSpace` on a real temp dir returning positive numbers.
- `README.md` -- new "Monitoring" section after Updating: the healthcheck comes from `railway.json`; set up a free uptime monitor (e.g. UptimeRobot or Better Stack) on `https://<your app>/api/health`, every 5 minutes, alerting your email; test it by pausing the service. Mention the Settings free-space warning.
- Never: change the health route's response, add new alert-sending code in the app, or touch backups (story 2).

## Verification

**Commands:**
- `npm test && npm run typecheck && npm run lint` -- expected: all pass

**Manual checks (if no CLI):**
- The owner sets up the uptime monitor and confirms an email arrives within minutes of stopping the app (hitl).

## Review Triage Log

- medium/patched: rounded percent said "20%" while the warning fired below 20% (19.6% free) — switched both places to `Math.floor`.
- low/patched: `getStatus` ignored its `env` argument for disk space — now `diskSpace(resolveDataDir(env))`.
- low/rejected: README says health "can read its database" (`select 1` does) and the pause-the-service test wording is acceptable.
- low/rejected: test asserts `freeBytes >= 0` rather than `> 0`; harmless.
