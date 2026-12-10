import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import { hasPendingMigrations, KEEP_SNAPSHOTS, snapshotBeforeMigrate } from "@/db/snapshot";

const FULL = "./drizzle";

/** A database migrated only up to (not including) the last migration, holding one expense. */
function oldDatabase() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-snap-"));
  const old = path.join(dir, "old-migrations");
  fs.cpSync(FULL, old, { recursive: true });
  const j = JSON.parse(fs.readFileSync(path.join(old, "meta/_journal.json"), "utf8"));
  const last = j.entries.pop();
  fs.writeFileSync(path.join(old, "meta/_journal.json"), JSON.stringify(j));
  fs.rmSync(path.join(old, `${last.tag}.sql`));
  const file = path.join(dir, "app.db");
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  migrate(drizzle(sqlite), { migrationsFolder: old });
  sqlite.exec("INSERT INTO users (id, name) VALUES ('me', 'Me'); INSERT INTO expenses (id, user_id, name) VALUES ('e1', 'me', 'Lunch');");
  return { dir, file, sqlite };
}

describe("safety copy before migrations", () => {
  it("copies the database when a migration is pending, with its data", () => {
    const { dir, file, sqlite } = oldDatabase();
    expect(hasPendingMigrations(sqlite, FULL)).toBe(true);
    const dest = snapshotBeforeMigrate(sqlite, file, FULL, new Date("2026-12-10T12:00:00Z"));
    expect(dest).toBe(path.join(dir, "backups", "pre-migrate-2026-12-10T12-00-00-000Z.db"));
    const copy = new Database(dest!, { readonly: true });
    expect(copy.prepare("SELECT name FROM expenses WHERE id='e1'").get()).toEqual({ name: "Lunch" });
    copy.close();
    sqlite.close();
  });

  it("does nothing when the database is up to date, new, or in memory", () => {
    const { dir, file, sqlite } = oldDatabase();
    migrate(drizzle(sqlite), { migrationsFolder: FULL });
    expect(hasPendingMigrations(sqlite, FULL)).toBe(false);
    expect(snapshotBeforeMigrate(sqlite, file, FULL)).toBeNull();
    expect(fs.existsSync(path.join(dir, "backups"))).toBe(false);
    sqlite.close();

    const fresh = new Database(path.join(dir, "new.db"));
    expect(snapshotBeforeMigrate(fresh, path.join(dir, "new.db"), FULL)).toBeNull();
    fresh.close();
    const mem = new Database(":memory:");
    expect(snapshotBeforeMigrate(mem, ":memory:", FULL)).toBeNull();
    mem.close();
  });

  it(`keeps only the newest ${KEEP_SNAPSHOTS} copies`, () => {
    const { dir, file, sqlite } = oldDatabase();
    for (let i = 1; i <= 5; i++) snapshotBeforeMigrate(sqlite, file, FULL, new Date(`2026-12-0${i}T00:00:00Z`));
    const left = fs.readdirSync(path.join(dir, "backups")).sort();
    expect(left).toEqual(["03", "04", "05"].map((d) => `pre-migrate-2026-12-${d}T00-00-00-000Z.db`));
    sqlite.close();
  });

  it("keeps the copy just made even when the clock is behind older copies", () => {
    const { dir, file, sqlite } = oldDatabase();
    for (let i = 5; i <= 7; i++) snapshotBeforeMigrate(sqlite, file, FULL, new Date(`2026-12-0${i}T00:00:00Z`));
    const dest = snapshotBeforeMigrate(sqlite, file, FULL, new Date("2026-12-01T00:00:00Z"));
    expect(fs.existsSync(dest!)).toBe(true);
    expect(fs.readdirSync(path.join(dir, "backups"))).toHaveLength(KEEP_SNAPSHOTS);
    sqlite.close();
  });

  it("openDb copies before migrating, and refuses to migrate when the copy can't be written", async () => {
    const { openDb } = await import("@/db");
    const a = oldDatabase();
    a.sqlite.close();
    const { sqlite } = openDb(a.file);
    const applied = (db: Database.Database) => (db.prepare("SELECT count(*) AS n FROM __drizzle_migrations").get() as { n: number }).n;
    const [copyName] = fs.readdirSync(path.join(a.dir, "backups"));
    const copy = new Database(path.join(a.dir, "backups", copyName), { readonly: true });
    expect(applied(copy)).toBe(applied(sqlite) - 1); // taken before the last migration ran
    copy.close();
    sqlite.close();

    const b = oldDatabase();
    b.sqlite.close();
    fs.writeFileSync(path.join(b.dir, "backups"), "not a folder");
    expect(() => openDb(b.file)).toThrow();
    const raw = new Database(b.file, { readonly: true });
    expect(applied(raw)).toBe(JSON.parse(fs.readFileSync(path.join(FULL, "meta/_journal.json"), "utf8")).entries.length - 1);
    raw.close();
  });

  it("leaves no partial file behind when a copy fails", () => {
    const { dir, file, sqlite } = oldDatabase();
    const at = new Date("2026-12-10T00:00:00Z");
    const name = `pre-migrate-${at.toISOString().replace(/[:.]/g, "-")}.db`;
    fs.mkdirSync(path.join(dir, "backups", name), { recursive: true }); // a folder where the copy should go: rename fails
    expect(() => snapshotBeforeMigrate(sqlite, file, FULL, at)).toThrow();
    expect(fs.readdirSync(path.join(dir, "backups")).filter((f) => f.endsWith(".partial"))).toEqual([]);
    sqlite.close();
  });
});
