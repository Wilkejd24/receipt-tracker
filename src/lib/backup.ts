import { ZipArchive } from "archiver";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough, type Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { DATA_DIR, getDb, getSqlite } from "@/db";
import { settings } from "@/db/schema";

const INFO = (when: string) => `Receipts & Mileage backup
Created: ${when}

Contents
  app.db   the whole database (expenses, accounts, mileage, settings), a consistent snapshot
  files/   every receipt: the untouched original plus the processed copy

To restore: stop the app, replace app.db in your data folder with this app.db, put this files/ folder
next to it (delete any app.db-wal and app.db-shm files there), then start the app. See the README.
`;

export function recordBackup(userId: string, now = new Date()) {
  getDb().insert(settings).values({ userId }).onConflictDoNothing().run();
  getDb().update(settings).set({ lastBackupAt: now.toISOString() }).where(eq(settings.userId, userId)).run();
}
export function getLastBackup(userId: string): string | null {
  return getDb().select({ v: settings.lastBackupAt }).from(settings).where(eq(settings.userId, userId)).get()?.v ?? null;
}

/**
 * A zip of the database and all receipt files. The database is copied with SQLite's online backup,
 * so the snapshot is consistent even while the app is in use. The zip is streamed (never held in memory).
 */
export async function createBackupStream(now = new Date()): Promise<Readable> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rt-backup-"));
  const snapshot = path.join(tmp, "app.db");
  try {
    await getSqlite().backup(snapshot);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
  const out = new PassThrough();
  const zip = new ZipArchive({ zlib: { level: 1 } }); // receipts are already compressed images
  const cleanup = () => fs.rmSync(tmp, { recursive: true, force: true });
  out.on("close", cleanup);
  zip.on("error", (err: Error) => { out.destroy(err); cleanup(); });
  zip.pipe(out);
  zip.file(snapshot, { name: "app.db" });
  const filesDir = path.join(DATA_DIR, "files");
  if (fs.existsSync(filesDir)) zip.directory(filesDir, "files");
  zip.append(INFO(now.toISOString()), { name: "BACKUP-INFO.txt" });
  void zip.finalize();
  return out;
}

/** Plain facts for the Settings status card. */
export function dataSizeBytes(dir = path.join(DATA_DIR, "files")): number {
  let total = 0;
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else total += fs.statSync(p).size;
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return total;
}
