import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings, users } from "@/db/schema";

const hash = (k: string) => crypto.createHash("sha256").update(k).digest("hex");

/** Make (or replace) the person's upload key. Shown once; only its hash is stored. */
export function createShareKey(userId: string): string {
  const key = "rt_" + crypto.randomBytes(24).toString("base64url");
  getDb().insert(settings).values({ userId }).onConflictDoNothing().run();
  getDb().update(settings).set({ shareKeyHash: hash(key) }).where(eq(settings.userId, userId)).run();
  return key;
}
export function revokeShareKey(userId: string) {
  getDb().update(settings).set({ shareKeyHash: null }).where(eq(settings.userId, userId)).run();
}
export function hasShareKey(userId: string): boolean {
  return !!getDb().select({ h: settings.shareKeyHash }).from(settings).where(eq(settings.userId, userId)).get()?.h;
}
/** The active person who owns this key, or null. The key only ever allows uploading new receipts. */
export function userForShareKey(key: string): string | null {
  if (!key.startsWith("rt_") || key.length > 100) return null;
  const row = getDb().select({ id: users.id, disabledAt: users.disabledAt }).from(settings)
    .innerJoin(users, eq(users.id, settings.userId)).where(eq(settings.shareKeyHash, hash(key))).get();
  return row && !row.disabledAt ? row.id : null;
}
