import { count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { expenseFiles, expenses, mileageTrips } from "@/db/schema";
import { dataSizeBytes, getLastBackup } from "./backup";
import { diskSpace, diskWarning, resolveDataDir, storageStatus, type DiskSpace } from "./storage";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

export interface AppStatus {
  claude: { configured: boolean; model: string; mock: boolean };
  email: { configured: boolean; from: string };
  storage: { onVolume: boolean; risk: boolean; message: string };
  counts: { expenses: number; receipts: number; trips: number };
  dataBytes: number;
  disk: DiskSpace | null;
  lastBackupAt: string | null;
}

/** Facts for the Settings status card. Never includes the API key itself. */
export function getStatus(userId: string, env: Record<string, string | undefined> = process.env): AppStatus {
  const db = getDb();
  const n = (q: { c: number } | undefined) => q?.c ?? 0;
  const st = storageStatus(env);
  return {
    claude: { configured: !!env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL || DEFAULT_MODEL, mock: env.EXTRACT_MOCK === "1" },
    email: { configured: !!env.RESEND_API_KEY && !!env.EMAIL_FROM, from: env.EMAIL_FROM ?? "" },
    storage: { onVolume: !!env.RAILWAY_VOLUME_MOUNT_PATH, risk: st.risk, message: st.message },
    counts: {
      expenses: n(db.select({ c: count() }).from(expenses).where(eq(expenses.userId, userId)).get()),
      receipts: n(db.select({ c: count() }).from(expenseFiles).get()),
      trips: n(db.select({ c: count() }).from(mileageTrips).where(eq(mileageTrips.userId, userId)).get()),
    },
    dataBytes: dataSizeBytes(),
    disk: diskSpace(resolveDataDir(env)),
    lastBackupAt: getLastBackup(userId),
  };
}

export function formatBytes(b: number): string {
  if (b === 0) return "0 KB";
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

/** Nudge when there is data worth protecting and no backup in the last 30 days. */
export function backupNudge(lastBackupAt: string | null, hasData: boolean, now = new Date()): string | null {
  if (!hasData) return null;
  if (!lastBackupAt) return "You haven't downloaded a backup yet.";
  const days = Math.floor((now.getTime() - Date.parse(lastBackupAt)) / 86_400_000);
  return days >= 30 ? `Your last backup was ${days} days ago.` : null;
}

/** Whole days since the last backup, or null when there has never been one. */
export function backupAgeDays(lastBackupAt: string | null, now = new Date()): number | null {
  if (!lastBackupAt) return null;
  return Math.max(0, Math.floor((now.getTime() - Date.parse(lastBackupAt)) / 86_400_000));
}

/**
 * Problems that put an amber dot on the hub's App status row (owner decision, 2026-12-11): receipt reading
 * not set up (and not in test mode), storage not kept between updates, and low disk. Email not set up is
 * shown on the status page but is not a problem here, and the backup has its own row.
 */
export function statusProblems(s: AppStatus): string[] {
  const out: string[] = [];
  if (!s.claude.configured && !s.claude.mock) out.push("Receipt reading isn’t set up");
  if (s.storage.risk) out.push("Data isn’t saved between updates");
  if (diskWarning(s.disk)) out.push("The data disk is almost full");
  return out;
}
