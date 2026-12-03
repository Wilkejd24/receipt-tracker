import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";

export function getSettings(userId: string) {
  return getDb().select().from(settings).where(eq(settings.userId, userId)).get() ?? { userId, displayName: "", defaultReimbursable: true, roleTitle: "", tourDoneAt: null as string | null };
}

export function updateSettings(userId: string, patch: { displayName?: string; roleTitle?: string; defaultReimbursable?: boolean; tourDoneAt?: string | null }) {
  getDb().insert(settings).values({ userId }).onConflictDoNothing().run();
  getDb().update(settings).set(patch).where(eq(settings.userId, userId)).run();
}
