<!-- bmad:context -->
<!-- Verified 2026-12-10 against 7feb3fe. Managed by bmad-project-context; edits inside this block are replaced on refresh. Keep anything you want preserved outside the markers. -->

## receipt-tracker

Phone-first web app for ministry receipts and mileage reimbursement, deployed on Railway with SQLite on a volume. Next.js 15 App Router, TypeScript, Tailwind, Drizzle + better-sqlite3, Claude for receipt reading. Setup and operations are in `README.md`; BMad planning output goes in `_bmad-output/`.

## Where things are

- API routes: `src/app/api/`; business logic lives in `src/lib/`, not in the routes.
- Auth helpers for routes: `src/lib/api.ts`; signed-out access list: `PUBLIC` in `src/middleware.ts`.
- Schema: `src/db/schema.ts`; migrations: `drizzle/`.

## Running and verifying

- No CI runs here — before finishing, run `npm test && npm run typecheck && npm run lint` yourself (the full suite takes ~12s).
- Tests shell out to poppler (`pdftoppm`, `pdftotext`, `pdfinfo`); install `poppler-utils` if PDF tests fail with ENOENT.
- Set `EXTRACT_MOCK=1` to exercise receipt extraction without `ANTHROPIC_API_KEY`.
- Node 22 (from `Dockerfile`).

## Conventions that differ from defaults

- Money is integer cents (`*Cents` columns), never floats — parse and format with `src/lib/money.ts`.
- Scope every query by owner: expenses/trips by `userId`, accounts by `orgIdOf(userId)`. Only account numbers are shared between people, never receipts.
- Every non-public API route calls `currentUserId()`, `currentUser()` or `denyUnlessAdmin()`; a route meant to work signed out must also be added to `PUBLIC` in `src/middleware.ts`.
- Migrations run automatically on startup against live data — keep schema changes additive.

## Known pitfalls

- `npm run db:generate` re-emits the `share_key_hash` and `report_emails` columns, because migrations 0009/0010 have no snapshots; delete those two statements from the generated SQL, or the next startup fails on a duplicate column.

<!-- /bmad:context -->
