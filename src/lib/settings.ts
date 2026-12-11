import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";

export function getSettings(userId: string) {
  return getDb().select().from(settings).where(eq(settings.userId, userId)).get() ?? { userId, displayName: "", defaultReimbursable: false, roleTitle: "", tourDoneAt: null as string | null, homeLabel: null as string | null, homeLat: null as number | null, homeLon: null as number | null, homePrecision: null as string | null, shareKeyHash: null as string | null, reportEmails: "" };
}

export function updateSettings(userId: string, patch: { displayName?: string; roleTitle?: string; defaultReimbursable?: boolean; tourDoneAt?: string | null; homeLabel?: string | null; homeLat?: number | null; homeLon?: number | null; homePrecision?: "address" | "area" | null; reportEmails?: string }) {
  getDb().insert(settings).values({ userId }).onConflictDoNothing().run();
  getDb().update(settings).set(patch).where(eq(settings.userId, userId)).run();
}
