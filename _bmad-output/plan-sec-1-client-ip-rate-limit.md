---
title: 'SEC-1: rate limits use the proxy-added client IP; global ceiling on owner recovery'
type: bugfix
ticket: ''
created: '2026-12-10'
status: built
baseline_revision: '079fd990bf61cc11f6eeac2587e0fa36564dd37a'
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

**Problem:** Every auth route (login, recover, setup, reset, invite) keys its rate limit on the *first* `X-Forwarded-For` value, which a client can set to anything, so the per-IP limit can be dodged. On `/api/auth/recover` that per-IP key is the only limit, so `APP_PASSWORD` could be guessed without limit, leading to admin takeover (security review finding SEC-1).

**Approach:** One helper in `src/lib/ratelimit.ts` takes the client IP from the right-most `X-Forwarded-For` value (the one the proxy appends) and all five auth routes use it. `/api/auth/recover` also gets a ceiling across all clients (10 failures per 15-minute window) on top of the per-IP limit. Tests cover the helper and the ceiling.

</frozen-after-approval>

## Implementation Notes

Oneshot: a small, contained change: one helper, five one-line route swaps, one extra limit on recover.

- `clientIp()` takes the last non-empty comma-separated value. If the proxy *replaces* the header, that is the only value; if it *appends*, it is the address the proxy saw. Either way a forged leading value no longer changes the key. If another proxy (for example Cloudflare) is ever put in front of Railway, the right-most value becomes that proxy's address and the per-IP limits turn into shared ones; the per-email login limit is unaffected. No config knob was added for that case (YAGNI).
- The recover ceiling uses the existing 15-minute window, so `recordFailure`'s pruning stays correct. Its cost is that anyone can lock out recovery for 15 minutes with 10 bad codes. That is accepted: recovery is used almost never, and the alternative is unlimited guessing.
- `isLimited()` gained an optional `max` argument (default `MAX_ATTEMPTS`); existing callers are unchanged.
- After review: recovery now reserves an attempt as it checks (`takeRecoverAttempt`, synchronous), instead of recording the failure after the awaited body parse and bcrypt compare. A correct code whose new password is rejected (400) therefore still uses one attempt; a full success clears it.
- The `/api/share` route has no per-IP key (its counter is global and in memory, SEC-4), so it was not touched.

## Review Triage Log

Pass 1 (quick): 2 findings. Verdicts: 1 high, 1 maybe-false.

- **high, patched.** Parallel requests got past the recover ceiling: the check ran before two `await`s and the failure was recorded after them, so a burst of requests all passed the check. Fixed with `takeRecoverAttempt`, which checks and records in one synchronous step; a burst test confirms that exactly `RECOVER_GLOBAL_MAX` attempts get through.
- **maybe-false, comment patched and the rest deferred.** `clientIp` relies on Railway's proxy appending to (or replacing) `X-Forwarded-For`, and nobody has verified that. It would be high if Railway passes the client's header through unchanged. To settle it, send a forged `X-Forwarded-For` to the deployed app and check which value arrives. The comment now states this dependency instead of presenting it as fact. Logged in `deferred-work.md`.

## Verification

**Commands:**
- `npx vitest run tests/auth.test.ts` -- expected: all pass, including the new client-IP and recover-ceiling tests
- `npm test && npm run typecheck && npm run lint` -- expected: green
