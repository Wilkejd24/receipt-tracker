---
title: 'PR-1: safety copy of the database before automatic migrations'
type: feature
ticket: ''
created: '2026-12-10'
status: built
baseline_revision: 'f61cd11e42751c025799190279139a3ce1bc2667'
route: oneshot
route_source: pinned
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/production-readiness-receipt-tracker/production-readiness-receipt-tracker.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Migrations run automatically against the live database the first time it is opened after a deploy, and no copy is taken first, so a bad migration can damage receipts with nothing to restore (production readiness finding PR-1).

**Approach:** In `openDb` (`src/db/index.ts`), before `migrate()`, if the database already holds tables and at least one migration is pending, write a consistent copy to `<data dir>/backups/pre-migrate-<timestamp>.db` and keep only the newest 3. Skip in-memory and brand-new databases. Tests cover a pending migration, an up-to-date database and pruning.

</frozen-after-approval>

## Implementation Notes

Oneshot: one new module and a one-line hook in `openDb`.

- Pending check mirrors drizzle's own migrator: the newest `created_at` in `__drizzle_migrations` is compared with the newest `when` in `drizzle/meta/_journal.json`. A database with tables but no `__drizzle_migrations` table counts as pending.
- The copy uses `VACUUM INTO`, which is synchronous (`openDb` is synchronous) and gives a consistent, compacted copy even in WAL mode.
- If the copy fails (for example, a full disk), `openDb` throws and the migration does not run. Failing safe was chosen because the readiness review rates data loss high impact and downtime low.
- `backups/` sits beside `app.db`. The admin backup zip includes only `app.db` and `files/`, and the storage-used figure counts only `files/`, so the copies affect neither.

## Review Triage Log

Pass 1 (quick): 5 findings. Verdicts: 3 medium, 2 low. All patched.

- **medium, patched.** A failed `VACUUM INTO` could leave a half-written copy, and health-check retries would pile up more, which pruning by name could later keep in place of good copies. The copy is now written to `<name>.partial` and renamed once complete, and the temporary file is deleted on error. Covered by a test.
- **low, patched (trivial).** With the clock behind existing copies, the new copy sorted oldest and was pruned straight away. The copy just made is now excluded from pruning. Covered by a test.
- **medium, patched.** The hook in `openDb` was untested. A new test calls `openDb` and checks that the copy was taken before the last migration ran. It also checks that when the copy can't be written, `openDb` throws and the database is left unmigrated.
- **medium, patched.** The README didn't mention the copies or how to restore from one. Added to "Backups and restoring", and "Updating" now refers to it.
- **low, patched (trivial).** A database whose first-ever migration failed had only an empty `__drizzle_migrations` table and was still copied. Such databases now count as brand-new.

## Verification

**Commands:**
- `npx vitest run tests/migrate-snapshot.test.ts tests/org.test.ts` -- expected: pass
- `npm test && npm run typecheck && npm run lint` -- expected: green
