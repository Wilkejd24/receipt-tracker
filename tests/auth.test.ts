import { beforeAll, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import bcrypt from "bcryptjs";
import * as schema from "@/db/schema";
import { checkPassword } from "@/lib/password";
import { clearFailures, isLimited, MAX_ATTEMPTS, recordFailure, WINDOW_MS } from "@/lib/ratelimit";
import { createSessionToken, verifySessionToken } from "@/lib/session";

beforeAll(() => {
  process.env.SESSION_SECRET = "x".repeat(40);
});

function memDb() {
  const sqlite = new Database(":memory:");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: "./drizzle" });
  return db;
}

describe("session tokens", () => {
  it("round-trips and rejects tampering", async () => {
    const t = await createSessionToken("me", 3);
    expect(await verifySessionToken(t)).toEqual({ userId: "me", sv: 3 });
    expect(await verifySessionToken(t + "x")).toBeNull();
    expect(await verifySessionToken(undefined)).toBeNull();
  });
});

describe("password check", () => {
  it("handles plain and bcrypt values", async () => {
    expect(await checkPassword("pw", "pw")).toBe(true);
    expect(await checkPassword("no", "pw")).toBe(false);
    const hash = bcrypt.hashSync("secret", 4);
    expect(await checkPassword("secret", hash)).toBe(true);
    expect(await checkPassword("nope", hash)).toBe(false);
    expect(await checkPassword("", "")).toBe(false);
  });
});

describe("login rate limit", () => {
  it("blocks after MAX_ATTEMPTS inside the window and recovers", () => {
    const db = memDb();
    const now = 1_000_000_000;
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      expect(isLimited(db, "1.2.3.4", now)).toBe(false);
      recordFailure(db, "1.2.3.4", now);
    }
    expect(isLimited(db, "1.2.3.4", now)).toBe(true);
    expect(isLimited(db, "5.6.7.8", now)).toBe(false);
    expect(isLimited(db, "1.2.3.4", now + WINDOW_MS + 1)).toBe(false);
    clearFailures(db, "1.2.3.4");
    expect(isLimited(db, "1.2.3.4", now)).toBe(false);
  });
});
