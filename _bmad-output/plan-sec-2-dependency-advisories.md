---
title: 'SEC-2: clear production dependency advisories'
type: chore
ticket: ''
created: '2026-12-10'
status: built
baseline_revision: 'a8cb275b34295a7b3cc0641164a1ba58951f63b2'
route: oneshot
route_source: pinned
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/security-review-receipt-tracker/security-review-receipt-tracker.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `npm audit --omit=dev` reported 14 advisories in production dependencies (3 high: `exceljs` via `unzipper`, `unzipper`, `postcss` via `next`; 11 moderate). See security review finding SEC-2. `npm audit fix --force` would downgrade `exceljs` to 1.7.0.

**Approach:** Keep `next` on the newest 15.x and fix the vulnerable transitive packages with targeted `overrides` in `package.json`. Do not use `--force`. Done when there are no high advisories, any remaining moderate ones are explained, and tests, typecheck, lint, build, XLSX export and the backup zip all still work.

</frozen-after-approval>

## Implementation Notes

Oneshot: dependency pins only, plus one build-config line.

- `next` was already the newest 15.x (15.5.29); its advisory came only from its bundled `postcss` 8.4.31.
- Overrides added:
  - `postcss` → `$postcss` (8.5.34)
  - inside `exceljs`: `unzipper` ^0.12.5, `uuid` ^11.1.1, `archiver` ^7.0.1 (same CommonJS `archiver('zip')` API as the 5.x it shipped with)
  - `archiver-utils` → `glob` ^15.0.3. The audit flags `glob` ≤14.0.5, so no 10.x patch clears it. Version 15 still exposes `glob.sync`, the only call, and needs Node ≥20; the Dockerfile uses 22.
  - `readdir-glob@3` (under our `archiver` 8) → ^4.0.0. Its exports are unchanged, and it officially depends on `minimatch` ^11.0.1. The audit flags `minimatch` 7.0.0–11.0.7, so every 10.x is affected.
  - `standardwebhooks` → ^1.4.2 (pulled in by `@anthropic-ai/sdk`)
- Result: `npm audit --omit=dev` reports **0 vulnerabilities**.
- Surprise: `unzipper` 0.12 has an optional `require('@aws-sdk/client-s3')` that webpack can't resolve, which broke `npm run build`. Fixed by adding `exceljs` to `serverExternalPackages` in `next.config.mjs`, so it loads from `node_modules` at runtime. Confirmed that the standalone output contains `exceljs` and its nested dependencies.
- `npm ls --omit=dev` exits 0 (every override is valid), and a clean `npm ci` from the lockfile succeeds, matching the Docker `deps` stage.
- The build's one remaining warning comes from `libheif-js` (HEIC decoding), which this change does not touch.
- Checked on the built standalone server: sign-in, expense XLSX export, mileage XLSX export and the backup zip all return 200 and open as valid archives. The backup's `files/` folder holds all 3 receipt images (original, processed, thumb).

## Review Triage Log

Pass 1 (quick): 4 findings. Verdicts: 1 medium, 2 false, 1 low.

- **medium, patched.** Overriding `minimatch` to ^11 under `readdir-glob@3` made `npm ls` report the tree as invalid (it declares ^10.2.2). It now overrides `readdir-glob@3` to ^4.0.0, which officially depends on `minimatch` ^11. `npm ls` exits 0 and `npm ci` succeeds. The reviewer's point that 10.2.6 was safe is false: the audit's range is 7.0.0–11.0.7.
- **false.** "The `glob` 15 jump isn't needed." The audit flags `glob` ≤14.0.5, which includes every 10.x. Now explained in the notes.
- **false.** "The backup might silently skip files." The backup zip from the built server lists `files/me/…/original.jpg`, `processed.jpg` and `thumb.jpg`, and `tests/phase6.test.ts` checks the backup's contents.
- **low, patched.** The audit result wasn't recorded and the plan was still `in-progress`. Both are now in this plan. A safeguard against new advisories is CI's job (PR-2), out of scope here.

## Verification

**Commands:**
- `npm audit --omit=dev` -- expected: 0 vulnerabilities
- `npm ls --omit=dev` and `npm ci` -- expected: exit 0
- `npm test && npm run typecheck && npm run lint && npm run build` -- expected: green
