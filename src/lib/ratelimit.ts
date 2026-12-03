import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { loginAttempts } from "@/db/schema";

export const MAX_ATTEMPTS = 5;
export const WINDOW_MS = 15 * 60 * 1000;

/** Failed attempts are stored in SQLite so the limit survives restarts. */
export function isLimited(db: DB, ip: string, now = Date.now()): boolean {
  const row = db
    .select({ n: sql<number>`count(*)` })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.ip, ip), gt(loginAttempts.at, now - WINDOW_MS)))
    .get();
  return (row?.n ?? 0) >= MAX_ATTEMPTS;
}

export function recordFailure(db: DB, ip: string, now = Date.now()) {
  db.insert(loginAttempts).values({ ip, at: now }).run();
  db.delete(loginAttempts).where(lt(loginAttempts.at, now - WINDOW_MS)).run();
}

export function clearFailures(db: DB, ip: string) {
  db.delete(loginAttempts).where(eq(loginAttempts.ip, ip)).run();
}
