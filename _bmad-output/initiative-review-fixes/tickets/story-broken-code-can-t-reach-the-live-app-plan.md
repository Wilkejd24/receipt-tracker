---
title: 'Broken code cannot reach the live app'
type: chore
ticket: '1'
created: '2026-12-10'
status: built
baseline_revision: '8a93b0891eb80b5355b4e4fa16ae5968364f5369'
route: oneshot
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

**Traces:** CAP-1, INV-1

**Problem:** Railway redeploys on every push to `main` and nothing checks the code first, so a failing test, type error or lint error can go live (PR-2). Separately, `drizzle/meta` has no snapshots for migrations 0009 and 0010, so `npm run db:generate` re-emits `share_key_hash` and `report_emails` as a new migration that would stop the app on startup with "duplicate column" (PR-3).

**Approach:** Add a GitHub Actions workflow that runs `npm ci`, tests (with poppler-utils), typecheck, lint, and a migration check that fails when `npm run db:generate` produces anything on a clean tree. Add the missing 0009 and 0010 snapshots so that check passes, remove the now-obsolete AGENTS.md pitfall, and document in the README the Railway "Wait for CI" setting the owner turns on.

</frozen-after-approval>

## Tasks & Acceptance

**Execution:**
- [ ] `drizzle/meta/0009_snapshot.json`, `drizzle/meta/0010_snapshot.json` -- add snapshots matching the schema after each migration (0009 = 0008 plus `settings.share_key_hash`; 0010 = 0009 plus `settings.report_emails`), chained by `prevId`; do not touch any `.sql` file or `_journal.json` -- makes `db:generate` clean without changing what runs against live data (INV-1)
- [ ] `.github/workflows/ci.yml` -- one job on `ubuntu-latest`, Node 22: checkout, setup-node with npm cache, apt-install poppler-utils, `npm ci`, `npm test`, `npm run typecheck`, `npm run lint`, then `npm run db:generate` followed by a check that `drizzle/` has no changes or new files -- the check Railway waits for
- [ ] `AGENTS.md` -- delete the `db:generate` pitfall (and the Known pitfalls heading if it is left empty); add a line under Running and verifying that CI runs the same checks -- the pitfall no longer applies
- [ ] `README.md` -- under Railway setup / Updating, tell the owner to turn on Railway's "Wait for CI" for the service so a red check blocks the deploy -- the hitl step of this story

**Acceptance Criteria:**
- CAP-1: WHEN `npm run db:generate` runs on a clean checkout, the tool shall report no schema changes and leave `drizzle/` unchanged.
- CAP-1: WHEN a pull request is opened or a commit is pushed to `main`, GitHub shall run the CI check, and the check shall fail if any of tests, typecheck, lint or the migration check fails.
- INV-1: The change shall add no migration SQL and shall not modify existing migration files or the journal.
- CAP-1 (owner, after merge): WHEN "Wait for CI" is on and a pull request with a deliberately failing test is opened, GitHub shall show a red check, and Railway shall not deploy that commit.

## Implementation Notes

Oneshot: about 60 hand-written lines (workflow, README, AGENTS.md); the snapshots are generated JSON. Snapshot content comes from `drizzle-kit generate` against the current schema, re-identified as 0009/0010 instead of keeping a new 0011 migration. Triggers are `pull_request` plus `push` to `main` rather than every branch push, so PR branches are not checked twice; Railway only deploys `main`.

- Snapshots: built from `drizzle-kit generate` output; checked that 0009 minus `share_key_hash` is byte-identical to 0008 (apart from id/prevId), and 0010 = 0009 plus `report_emails`. Chain: 0008 → 0009 → 0010 by `prevId`. No `.sql` or `_journal.json` change.
- CI concurrency cancels only superseded pull request runs; pushes to `main` are grouped by commit so none is cancelled (fixed in review).
- AGENTS.md: the "No CI runs here" line was also untrue after this change, so it now names the workflow; added a line on committing SQL and snapshot together. Known pitfalls heading removed (it had only this entry).
- README: "Wait for CI" paragraph added under Updating. The exact Railway menu location is from memory; the owner confirms when turning it on.
- Verification: `db:generate` reports no schema changes; 172 tests, typecheck and lint pass.

## Verification

**Commands:**
- `npm run db:generate && test -z "$(git status --porcelain drizzle)"` -- expected: "No schema changes", no diff
- `npm test && npm run typecheck && npm run lint` -- expected: all pass (172 tests at baseline)
- `npx --yes yaml-lint .github/workflows/ci.yml` or a YAML parse -- expected: valid YAML

**Manual checks (if no CLI):**
- Owner: turn on Railway "Wait for CI", open a PR with a failing test, confirm the red check and no deploy.

## Review Triage Log

Pass 1 (quick): 4 findings, 0 high, 1 medium, 3 low, 0 false, 0 maybe-false. All patched.

- medium, patch: `ci.yml` concurrency grouped all `main` pushes under one ref, so GitHub would cancel a pending middle run and leave that commit unchecked. Now grouped by `github.sha` on push.
- low, patch: AGENTS.md said Railway waits for CI as fact; now says it waits only once "Wait for CI" is on. This is this change's own new line, so it was fixed here rather than deferred.
- low, patch: README's "red check means not deployed" was limited to `main` commits with the setting on.
- low, patch: a drizzle-kit rename prompt would hang the migration step until the job timeout; stdin closed and a 3-minute step timeout added.
