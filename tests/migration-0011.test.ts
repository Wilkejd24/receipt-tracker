import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";

const TAG = "0011_trip_places";

describe(`migration ${TAG} on an existing database (INV-1, TD-1)`, () => {
  it("only adds nullable columns", () => {
    const sql = fs.readFileSync(`./drizzle/${TAG}.sql`, "utf8").split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    expect(sql).toHaveLength(12);
    for (const s of sql) expect(s).toMatch(/^ALTER TABLE `\w+` ADD `\w+` (real|text);$/);
  });

  it("applies on startup to a database built at 0010 and leaves old rows as they were", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-0011-"));
    const old = path.join(dir, "old-migrations");
    fs.cpSync("./drizzle", old, { recursive: true });
    const j = JSON.parse(fs.readFileSync(path.join(old, "meta/_journal.json"), "utf8"));
    const cut = j.entries.findIndex((e: { tag: string }) => e.tag === TAG);
    expect(cut).toBe(j.entries.length - 1);
    for (const e of j.entries.splice(cut)) fs.rmSync(path.join(old, `${e.tag}.sql`));
    fs.writeFileSync(path.join(old, "meta/_journal.json"), JSON.stringify(j));

    const file = path.join(dir, "app.db");
    const raw = new Database(file);
    raw.pragma("foreign_keys = ON");
    migrate(drizzle(raw), { migrationsFolder: old });
    raw.exec(`
      UPDATE organizations SET name = 'CCC', mileage_rate_checked_at = '2026-11-01' WHERE id = 'default-org';
      INSERT INTO users (id, name, org_id, email, role) VALUES ('me', 'Me', 'default-org', 'me@x.org', 'admin'), ('u2', 'Two', 'default-org', 'two@x.org', 'user');
      INSERT INTO settings (user_id, display_name, home_label, home_lat, home_lon, report_emails) VALUES ('me', 'Pastor', 'Peoria, IL', 40.69, -89.59, 'office@x.org');
      INSERT INTO mileage_trips (id, user_id, date, miles_x100, round_trip, description, start_location, end_location) VALUES
        ('t1', 'me', '2026-11-30', 620, 1, 'Hospital visit', 'Church', 'St. Mary''s Hospital'),
        ('t2', 'u2', '2026-12-01', 480, 0, '', NULL, NULL);
      INSERT INTO frequent_trips (id, user_id, label, miles_x100, round_trip, description, start_location, end_location) VALUES ('f1', 'me', 'Home to church', 1240, 0, 'Commute', 'Home', 'Church');
    `);
    const before = (s: Database.Database) => ({
      trips: s.prepare("SELECT id, user_id, date, miles_x100, round_trip, description, start_location, end_location FROM mileage_trips ORDER BY id").all(),
      freq: s.prepare("SELECT id, label, miles_x100, start_location, end_location FROM frequent_trips").all(),
      settings: s.prepare("SELECT user_id, display_name, home_label, home_lat, home_lon, report_emails FROM settings WHERE user_id = 'me'").get(),
      org: s.prepare("SELECT id, name, mileage_rate_checked_at FROM organizations").all(),
    });
    const was = before(raw);
    raw.close();

    process.env.DATA_DIR = dir;
    const { openDb } = await import("@/db");
    const { sqlite } = openDb(file);
    expect(before(sqlite)).toEqual(was);
    const one = (q: string) => sqlite.prepare(q).get();
    expect(one("SELECT start_lat, start_lon, end_lat, end_lon FROM mileage_trips WHERE id = 't1'")).toEqual({ start_lat: null, start_lon: null, end_lat: null, end_lon: null });
    expect(one("SELECT start_lat, end_lon FROM frequent_trips WHERE id = 'f1'")).toEqual({ start_lat: null, end_lon: null });
    expect(one("SELECT church_label, church_lat, church_lon FROM organizations")).toEqual({ church_label: null, church_lat: null, church_lon: null });
    expect(one("SELECT home_precision FROM settings WHERE user_id = 'me'")).toEqual({ home_precision: null });
    expect(one("PRAGMA foreign_key_check")).toBeUndefined();
    sqlite.close();
  });
});
