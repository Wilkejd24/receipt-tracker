import type Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export const KEEP_SNAPSHOTS = 3;
const PREFIX = "pre-migrate-";

/** True when the database already holds tables and the migrations folder has one it hasn't applied. */
export function hasPendingMigrations(sqlite: Database.Database, migrationsFolder: string): boolean {
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[];
  // Brand-new database (or one whose first-ever migration failed): nothing to protect.
  if (!tables.some((t) => t.name !== "__drizzle_migrations")) return false;
  const journal = JSON.parse(fs.readFileSync(path.join(migrationsFolder, "meta", "_journal.json"), "utf8")) as { entries: { when: number }[] };
  const newest = Math.max(0, ...journal.entries.map((e) => e.when));
  if (!tables.some((t) => t.name === "__drizzle_migrations")) return true;
  const row = sqlite.prepare("SELECT max(created_at) AS at FROM __drizzle_migrations").get() as { at: number | null };
  return Number(row.at ?? 0) < newest;
}

/**
 * Before migrations change live data, copy the database to backups/pre-migrate-<time>.db beside it and keep
 * the newest few. Returns the copy's path, or null when nothing is pending or the database is in memory.
 * Throws if the copy can't be written, so the migration doesn't run unprotected.
 */
export function snapshotBeforeMigrate(sqlite: Database.Database, file: string, migrationsFolder: string, now = new Date()): string | null {
  if (file === ":memory:" || file === "") return null;
  if (!hasPendingMigrations(sqlite, migrationsFolder)) return null;
  const dir = path.join(path.dirname(path.resolve(file)), "backups");
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `${PREFIX}${now.toISOString().replace(/[:.]/g, "-")}.db`);
  // Write under a temporary name and rename once complete, so a failed copy never looks like a good one.
  const tmp = `${dest}.partial`;
  try {
    sqlite.prepare("VACUUM INTO ?").run(tmp);
    fs.renameSync(tmp, dest);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  // Never prune the copy just made, even if a wrong clock gives it an older name than earlier copies.
  const old = fs.readdirSync(dir).filter((f) => f.startsWith(PREFIX) && f.endsWith(".db") && f !== path.basename(dest)).sort();
  for (const f of old.slice(0, Math.max(0, old.length - (KEEP_SNAPSHOTS - 1)))) fs.rmSync(path.join(dir, f), { force: true });
  console.warn(`[db] migrations pending; saved a copy to ${dest}`);
  return dest;
}
