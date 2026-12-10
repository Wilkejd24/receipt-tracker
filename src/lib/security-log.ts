const MAX_VALUE = 100;
// Built from a string so the line-separator characters are escapes, not raw characters in the source.
const CONTROL = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]", "g");

function clean(v: unknown): string {
  // Whitespace becomes "_" so a caller-supplied value (an email) can't add fields like a second ip=.
  return String(v ?? "").replace(CONTROL, "").replace(/\s+/g, "_").slice(0, MAX_VALUE);
}

/**
 * Writes one `[security] event k=v ...` line for Railway's logs. Control characters are stripped and values
 * capped, because some fields (an email) come from the caller. Never pass passwords, codes, tokens or share keys.
 */
export function securityLog(event: string, fields: Record<string, unknown> = {}) {
  const parts = Object.entries(fields).map(([k, v]) => `${clean(k)}=${clean(v)}`);
  console.warn(["[security]", clean(event), ...parts].join(" "));
}
