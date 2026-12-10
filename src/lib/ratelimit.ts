import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { loginAttempts } from "@/db/schema";

export const MAX_ATTEMPTS = 5;
export const WINDOW_MS = 15 * 60 * 1000;

/** Failed attempts are stored in SQLite so the limit survives restarts. */
export function isLimited(db: DB, ip: string, now = Date.now(), max = MAX_ATTEMPTS): boolean {
  const row = db
    .select({ n: sql<number>`count(*)` })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.ip, ip), gt(loginAttempts.at, now - WINDOW_MS)))
    .get();
  return (row?.n ?? 0) >= max;
}

export function recordFailure(db: DB, ip: string, now = Date.now()) {
  db.insert(loginAttempts).values({ ip, at: now }).run();
  db.delete(loginAttempts).where(lt(loginAttempts.at, now - WINDOW_MS)).run();
}

export function clearFailures(db: DB, ip: string) {
  db.delete(loginAttempts).where(eq(loginAttempts.ip, ip)).run();
}

/**
 * The caller's address for rate limiting: the right-most X-Forwarded-For value. A proxy that appends the
 * address it saw makes that value trustworthy, and anything before it can be forged by the client. This
 * relies on the hosting proxy appending (or replacing) the header; Next.js itself does not add it.
 */
export function clientIp(headers: Headers): string {
  const parts = (headers.get("x-forwarded-for") ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  return parts[parts.length - 1] || "local";
}

/**
 * Checks every key and, if all are under the limit, records one attempt for each, in one synchronous step.
 * Requests sent in parallel can't all pass the check before any failure is recorded. Returns false when
 * limited. A success clears the reservation with clearFailures.
 */
export function takeAttempts(db: DB, keys: string[], now = Date.now(), max = MAX_ATTEMPTS): boolean {
  if (keys.some((k) => isLimited(db, k, now, max))) return false;
  keys.forEach((k) => recordFailure(db, k, now));
  return true;
}

/** Bad share-upload keys are counted per caller address, with a high ceiling across all callers. */
export const SHARE_IP_MAX = 20;
export const SHARE_GLOBAL_MAX = 200;
export const SHARE_ALL = "share:*";

export function isShareLimited(db: DB, ip: string, now = Date.now()): boolean {
  return isLimited(db, `share:${ip}`, now, SHARE_IP_MAX) || isLimited(db, SHARE_ALL, now, SHARE_GLOBAL_MAX);
}

export function recordShareFailure(db: DB, ip: string, now = Date.now()) {
  recordFailure(db, `share:${ip}`, now);
  recordFailure(db, SHARE_ALL, now);
}

/** Owner recovery accepts APP_PASSWORD, so besides the per-address limit it has a ceiling across all callers. */
export const RECOVER_GLOBAL_MAX = 10;
const RECOVER_ALL = "recover:*";

export function isRecoverLimited(db: DB, ip: string, now = Date.now()): boolean {
  return isLimited(db, `recover:${ip}`, now) || isLimited(db, RECOVER_ALL, now, RECOVER_GLOBAL_MAX);
}

/**
 * Checks the limits and reserves an attempt in one synchronous step, so requests sent in parallel can't all
 * pass the check before any failure is recorded. Returns false when limited. A success clears the reservation.
 */
export function takeRecoverAttempt(db: DB, ip: string, now = Date.now()): boolean {
  if (isRecoverLimited(db, ip, now)) return false;
  recordRecoverFailure(db, ip, now);
  return true;
}

export function recordRecoverFailure(db: DB, ip: string, now = Date.now()) {
  recordFailure(db, `recover:${ip}`, now);
  recordFailure(db, RECOVER_ALL, now);
}

export function clearRecoverFailures(db: DB, ip: string) {
  clearFailures(db, `recover:${ip}`);
  clearFailures(db, RECOVER_ALL);
}
