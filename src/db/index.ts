import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import { snapshotBeforeMigrate } from "./snapshot";
import { resolveDataDir } from "@/lib/storage";

export type DB = BetterSQLite3Database<typeof schema>;

export const DATA_DIR = resolveDataDir();
/** The single user for now; every table already carries user_id. */
export const DEFAULT_USER_ID = "me";

export function openDb(file: string): { db: DB; sqlite: Database.Database } {
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  const migrationsFolder = process.env.MIGRATIONS_DIR ?? "./drizzle";
  snapshotBeforeMigrate(sqlite, file, migrationsFolder);
  migrate(db, { migrationsFolder });
  db.insert(schema.users).values({ id: DEFAULT_USER_ID, role: "admin" }).onConflictDoNothing().run();
  db.insert(schema.settings).values({ userId: DEFAULT_USER_ID }).onConflictDoNothing().run();
  return { db, sqlite };
}

const g = globalThis as unknown as { __db?: { db: DB; sqlite: Database.Database } };

export function getDb(): DB {
  if (!g.__db) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    g.__db = openDb(path.join(DATA_DIR, "app.db"));
  }
  return g.__db.db;
}

/** The raw SQLite handle (needed for consistent online backups). */
export function getSqlite(): Database.Database {
  getDb();
  return g.__db!.sqlite;
}

export { schema };
