---
title: 'Abuse limits hold and leave a trail'
type: feature
ticket: '5'
created: '2026-12-10'
status: built
baseline_revision: '13e7354bfd6c6b763ed3164b794b3bb7c7b941fc'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/security-review-receipt-tracker/security-review-receipt-tracker.md
  - _bmad-output/plan-sec-1-client-ip-rate-limit.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** CAP-4, INV-3

**Problem:** Login, setup, reset and invite check their attempt limit, then await a password or token check, and only then record the failure, so parallel bursts all pass the check and exceed the limit (only recover reserves as it checks). `/api/share` counts bad keys in one global in-memory bucket, so 20 junk requests from anyone lock every staff member's Shortcut out for 15 minutes. Failed sign-ins, recovery attempts, role changes and backup downloads leave no log line, and nobody has confirmed Railway passes the real client address in `X-Forwarded-For`.

**Approach:** Add one synchronous reserve-as-you-check helper beside `takeRecoverAttempt` and use it in login, setup, reset and invite (success clears the reservation). Key the share-key failure counter by caller address in the existing `login_attempts` table, with a high all-callers ceiling. Add a one-line `[security]` logger and call it for the four event kinds. The forged-header check on the live app is a manual step for the owner, made easy by the sign-in log line carrying the address the app used.

## Boundaries & Constraints

**Always:** INV-3 (no new route; existing `currentUserId()`/`denyUnlessAdmin()` calls stay, and `PUBLIC` in `src/middleware.ts` is unchanged). Reuse `login_attempts`; no schema change. Log lines never contain passwords, codes, tokens or share keys, and attacker-supplied values (email) have control characters stripped and length capped.

**Never:** Change `clientIp`'s right-most-value rule before the live check shows what Railway does. Add rate limiting beyond the routes named. Log successful sign-ins or rate-limit 429s (not in this story). Touch browser-protection work (story 4) or UX stories (6–11).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| CAP-4a | Parallel burst | 20 simultaneous bad logins/setup/reset/invite from one key, limit 5 | At most 5 reach the password/token check; the rest get 429 | 429 JSON "Too many attempts. Try again in 15 minutes." |
| CAP-4b | Success clears | Valid login after 2 reserved attempts | Reservations for that ip and email keys are cleared | n/a |
| CAP-4c | Junk upload keys | 20 bad Bearer keys from IP A, then a valid key from IP B | A gets 429 on the 21st request; B's upload succeeds | 429 for A, 401 for bad keys |
| CAP-4d | Global ceiling | Bad keys across many IPs reach the all-callers ceiling | Further bad keys get 429 from any address | 429 JSON |
| CAP-4e | Failed sign-in logged | Wrong password for `a@b.c` from ip X | One `[security] login_failed ip=X email=a@b.c` line | Email sanitized and capped |
| CAP-4f | Recovery attempt logged | Recover request, wrong or right code | One `recover_failed` or `recover_ok` line with ip | No code value logged |
| CAP-4g | Role change logged | Admin changes a member's role to admin | One `role_changed` line with actor id, target id, old and new role | No line when the role is unchanged or the change is refused |
| CAP-4h | Backup download logged | Admin GETs `/api/backup` | One `backup_download` line with the user id | No line on 403 |

</frozen-after-approval>

## Code Map

- `src/lib/ratelimit.ts` -- `isLimited(db, key, now, max)`, `recordFailure`, `clearFailures`, `clientIp`, and `takeRecoverAttempt` (the reserve-as-you-check model to copy). Add `takeAttempts(db, keys, now)` (all keys under limit, else false; else record one row per key) and share constants/helper.
- `src/app/api/auth/login/route.ts` -- keys `ip:`/`email:`; swap check+post-failure record for `takeAttempts`; keep `clearFailures` on success; add login_failed log.
- `src/app/api/auth/setup/route.ts` -- key `setup:${ip}`; reserve before checking the code; clear on success.
- `src/app/api/auth/reset/route.ts`, `src/app/api/auth/invite/route.ts` -- key `link:${ip}` (shared by both); reserve before `applyReset`/`acceptInvite`; clear on success.
- `src/app/api/auth/recover/route.ts` -- already reserves; add recover_failed (wrong code or `recoverAdmin` error) and recover_ok logs.
- `src/app/api/share/route.ts` -- module-level `failures` array to replace with DB-backed per-IP key plus global ceiling; failures only count bad keys (check and record are synchronous, no race).
- `src/lib/auth.ts:202` `updateMember` -- log role_changed when `set.role` is applied and differs from `t.role`.
- `src/app/api/backup/route.ts` -- log after `denyUnlessAdmin` passes and the zip stream is created.
- `src/lib/security-log.ts` -- new: `securityLog(event, fields)` writing one `console.warn` line.
- `tests/auth.test.ts` -- existing rate-limit tests using in-memory `memDb()`; add new tests here and a small `tests/security-log.test.ts`.
- `README.md` -- add a short "Check the client address on Railway" section.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/security-log.ts` -- `securityLog(event, fields)` formats `[security] event k=v ...` via `console.warn`, strips control characters, caps values at 100 chars -- single place for all four events
- [x] `src/lib/ratelimit.ts` -- add `takeAttempts(db, keys, now, max)` and share limits (`SHARE_IP_MAX = 20`, `SHARE_GLOBAL_MAX = 200`, keys `share:${ip}`, `share:*`) -- reserve-as-you-check for all routes
- [x] `src/app/api/auth/{login,setup,reset,invite}/route.ts` -- use `takeAttempts` before the await; clear on success; log failed sign-ins with ip and email -- CAP-4a, 4b, 4e
- [x] `src/app/api/auth/recover/route.ts` -- log each attempt's outcome -- CAP-4f
- [x] `src/app/api/share/route.ts` -- replace in-memory bucket with per-IP and global DB limits on bad keys -- CAP-4c, 4d
- [x] `src/lib/auth.ts`, `src/app/api/backup/route.ts` -- log role changes and backup downloads -- CAP-4g, 4h
- [x] `tests/auth.test.ts`, `tests/security-log.test.ts` -- cover the matrix rows (burst can't exceed limit, clear on success, per-IP share isolation, global ceiling, log format and sanitizing, no secrets in lines)
- [x] `README.md` -- document the live check: `curl -i -X POST https://<app>/api/auth/login -H 'X-Forwarded-For: 9.9.9.9' -H 'content-type: application/json' -d '{"email":"nobody@example.com","password":"x"}'`, then read `ip=` in the Railway log; if it shows `9.9.9.9`, Railway passes the header through and `clientIp` must change

**Acceptance Criteria:**
- CAP-4: WHEN more than the per-key maximum of concurrent attempts arrive for one login, setup, reset or invite key, the system shall let at most the maximum reach the credential check.
- CAP-4: WHEN 20 bad share keys come from one address, the system shall keep accepting valid keys from other addresses.
- CAP-4: WHEN a failed sign-in, recovery attempt, role change or backup download happens, the system shall write exactly one `[security]` line for it and none containing a secret.
- INV-3: WHEN the change is done, the system shall have the same `PUBLIC` list and no unauthenticated new route.

## Implementation Notes

Built by one implementer, then reviewed with the Quick lens. Files: `src/lib/security-log.ts` (new), `src/lib/ratelimit.ts` (`takeAttempts`, share limits), the login/setup/reset/invite/recover/share/backup routes, `updateMember`, README section, tests in `tests/auth.test.ts`, `tests/org.test.ts`, `tests/security-log.test.ts` and `tests/abuse-routes.test.ts`.

Live forged-header check: NOT yet run (needs the deployed Railway app; owner). Record the result here after following the README section. Change `clientIp` only if the log shows the forged address.

Share ceiling: the all-callers ceiling is checked before the key is verified (as the old counter was), so after 200 bad keys in 15 minutes valid keys are also refused until the window passes.

## Plan Change Log

## Review Triage Log

Pass 1 (quick): 0 high, 1 medium, 2 low patched, 4 low rejected/noted.

| Verdict | Route | Finding and evidence |
|---|---|---|
| medium | patch | Setup: validation failures (weak password) after a right code kept the reservation, so 5 typos locked setup for 15 minutes. Verified in the route. Fixed: clear `setup:${ip}` once the code gate passes; route test added. |
| low | patch | Security log: spaces and `=` in an email could add a fake `ip=` field that the README tells the owner to read. Fixed: whitespace becomes `_`; test added. |
| low | patch | Test gaps: `recover_ok` and setup route untested. Added route tests. |
| low | reject | `link:${ip}` cleared on success lets a valid-token holder interleave guesses. Plan specifies clear-on-success; tokens are 32 random bytes and single-use; a fix would add complexity. |
| low | reject | Backup line logged when the stream is created, not finished. Plan task says exactly this. |
| low | reject | Log email is raw-trimmed, not normalized. Matches the golden line; correlation is cosmetic. |
| n/a | noted | Live forged-header check not recorded: needs the owner, tracked in Implementation Notes. |

## Design Notes

`takeAttempts` runs synchronously (better-sqlite3), so no await sits between check and reserve, which is what makes bursts safe. Login reserves both `ip:` and `email:` keys together; a successful login clears both. The setup, reset and invite lines can only count rows they reserve, so a legitimate user failing twice and then succeeding is cleared by the success. Share limits count only bad keys, so staff with valid keys never consume the budget.

Golden log lines:
```
[security] login_failed ip=203.0.113.5 email=a@b.c
[security] recover_ok ip=203.0.113.5
[security] role_changed actor=u1 target=u2 from=user to=admin
[security] backup_download user=u1
```

The live forged-header check cannot run from this build session: record its result under Implementation Notes after the owner (hitl) runs the README steps against the deployed app.

## Verification

**Commands:**
- `npm test && npm run typecheck && npm run lint` -- expected: all pass

**Manual checks (if no CLI):**
- On the deployed app, send the forged `X-Forwarded-For` request from the README and confirm the Railway log's `ip=` is not the forged value; record the result here.
