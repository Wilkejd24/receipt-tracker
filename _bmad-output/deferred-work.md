- source_plan: `_bmad-output/plan-sec-1-client-ip-rate-limit.md`
  summary: Verify that Railway's proxy appends to (or replaces) X-Forwarded-For, so that clientIp's right-most value is the real client address.
  evidence: Unverified. If Railway passes the client's header through unchanged, the per-IP limits can still be dodged; the recover ceiling still holds either way. To prove it, send a forged X-Forwarded-For to the deployed app and log what arrives.
- source_plan: `_bmad-output/plan-sec-1-client-ip-rate-limit.md`
  summary: Login, setup, reset and invite still check the limit before awaiting and record the failure after it, so parallel bursts can go over the per-key limits.
  evidence: This existed before this change (the same pattern the review found on recover). The impact is lower: login also has a per-email limit, and the tokens are 32 random bytes. The fix is the same reserve-as-you-check pattern as takeRecoverAttempt.
