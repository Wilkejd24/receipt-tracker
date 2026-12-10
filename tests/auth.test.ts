import { beforeAll, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import bcrypt from "bcryptjs";
import * as schema from "@/db/schema";
import { checkPassword } from "@/lib/password";
import {
  clearFailures, clearRecoverFailures, clientIp, isLimited, isRecoverLimited, isShareLimited, MAX_ATTEMPTS,
  RECOVER_GLOBAL_MAX, recordFailure, recordRecoverFailure, recordShareFailure, SHARE_GLOBAL_MAX, SHARE_IP_MAX,
  takeAttempts, takeRecoverAttempt, WINDOW_MS,
} from "@/lib/ratelimit";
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

describe("client address for rate limiting", () => {
  const ipOf = (xff?: string) => clientIp(new Headers(xff === undefined ? {} : { "x-forwarded-for": xff }));
  it("uses the right-most (proxy-added) X-Forwarded-For value", () => {
    expect(ipOf("203.0.113.7")).toBe("203.0.113.7");
    expect(ipOf("1.1.1.1, 203.0.113.7")).toBe("203.0.113.7");
    expect(ipOf("9.9.9.9, 8.8.8.8 , 203.0.113.7")).toBe("203.0.113.7");
  });
  it("ignores forged leading values and empty parts", () => {
    expect(ipOf("forged-1, 203.0.113.7")).toBe(ipOf("forged-2, 203.0.113.7"));
    expect(ipOf("203.0.113.7, ")).toBe("203.0.113.7");
  });
  it("falls back to 'local' with no header", () => {
    expect(ipOf()).toBe("local");
    expect(ipOf(" , ")).toBe("local");
  });
});

describe("owner recovery limit", () => {
  it("refuses everyone once failures across all addresses reach the ceiling", () => {
    const db = memDb();
    const now = 1_000_000_000;
    // Each failure from a different address: the per-address limit never fires, the ceiling does.
    for (let i = 0; i < RECOVER_GLOBAL_MAX; i++) {
      expect(isRecoverLimited(db, `10.0.0.${i}`, now)).toBe(false);
      recordRecoverFailure(db, `10.0.0.${i}`, now);
    }
    expect(isRecoverLimited(db, "10.0.0.250", now)).toBe(true);
    expect(isRecoverLimited(db, "10.0.0.250", now + WINDOW_MS + 1)).toBe(false);
  });
  it("still limits one address on its own, and a success clears both", () => {
    const db = memDb();
    const now = 1_000_000_000;
    for (let i = 0; i < MAX_ATTEMPTS; i++) recordRecoverFailure(db, "1.2.3.4", now);
    expect(isRecoverLimited(db, "1.2.3.4", now)).toBe(true);
    expect(isRecoverLimited(db, "5.6.7.8", now)).toBe(false);
    clearRecoverFailures(db, "1.2.3.4");
    expect(isRecoverLimited(db, "1.2.3.4", now)).toBe(false);
  });
  it("reserves an attempt as it checks, so a burst can't pass the ceiling", () => {
    const db = memDb();
    const now = 1_000_000_000;
    // A burst of parallel requests all reach the check before any code is compared.
    const allowed = Array.from({ length: 50 }, (_, i) => takeRecoverAttempt(db, `10.1.0.${i}`, now)).filter(Boolean);
    expect(allowed.length).toBe(RECOVER_GLOBAL_MAX);
  });
});

describe("reserve-as-you-check attempts", () => {
  it("lets at most the maximum of a burst through (CAP-4a)", () => {
    const db = memDb();
    const now = 1_000_000_000;
    const allowed = Array.from({ length: 20 }, () => takeAttempts(db, ["ip:1.2.3.4", "email:a@b.c"], now)).filter(Boolean);
    expect(allowed.length).toBe(MAX_ATTEMPTS);
  });
  it("does not reserve anything when any key is limited", () => {
    const db = memDb();
    const now = 1_000_000_000;
    for (let i = 0; i < MAX_ATTEMPTS; i++) recordFailure(db, "email:a@b.c", now);
    expect(takeAttempts(db, ["ip:9.9.9.9", "email:a@b.c"], now)).toBe(false);
    expect(isLimited(db, "ip:9.9.9.9", now)).toBe(false);
  });
  it("clears the reservations of both keys on success (CAP-4b)", () => {
    const db = memDb();
    const now = 1_000_000_000;
    const keys = ["ip:1.2.3.4", "email:a@b.c"];
    takeAttempts(db, keys, now);
    takeAttempts(db, keys, now);
    keys.forEach((k) => clearFailures(db, k));
    for (let i = 0; i < MAX_ATTEMPTS; i++) expect(takeAttempts(db, keys, now)).toBe(true);
  });
});

describe("share key failure limit", () => {
  it("limits one address without locking out another (CAP-4c)", () => {
    const db = memDb();
    const now = 1_000_000_000;
    for (let i = 0; i < SHARE_IP_MAX; i++) {
      expect(isShareLimited(db, "1.1.1.1", now)).toBe(false);
      recordShareFailure(db, "1.1.1.1", now);
    }
    expect(isShareLimited(db, "1.1.1.1", now)).toBe(true);
    expect(isShareLimited(db, "2.2.2.2", now)).toBe(false);
    expect(isShareLimited(db, "1.1.1.1", now + WINDOW_MS + 1)).toBe(false);
  });
  it("limits every address at the all-callers ceiling (CAP-4d)", () => {
    const db = memDb();
    const now = 1_000_000_000;
    for (let i = 0; i < SHARE_GLOBAL_MAX; i++) recordShareFailure(db, `10.0.${i >> 8}.${i & 255}`, now);
    expect(isShareLimited(db, "172.16.0.1", now)).toBe(true);
  });
});
