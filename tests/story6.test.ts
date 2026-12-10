import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { homeTiles, shortDate, stripTotalSuffix } from "@/lib/dates";
import { defaultName } from "@/lib/vendor";

describe("shortDate", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  it("formats this year's dates as Mon D", () => expect(shortDate("2026-12-10", now)).toBe("Dec 10"));
  it("adds the year for other years", () => expect(shortDate("2025-03-05", now)).toBe("Mar 5 ’25"));
  it("handles missing or bad dates", () => { expect(shortDate(null)).toBe("No date"); expect(shortDate("nope")).toBe("No date"); });
});

describe("stripTotalSuffix", () => {
  it("removes a matching total", () => expect(stripTotalSuffix("Starbucks, $14.27", 1427)).toBe("Starbucks"));
  it("removes a matching total with thousands separators", () => expect(stripTotalSuffix("Hotel, $1,234.50", 123450)).toBe("Hotel"));
  it("leaves a different total alone", () => expect(stripTotalSuffix("Starbucks, $14.27", 1500)).toBe("Starbucks, $14.27"));
  it("leaves plain names and null totals alone", () => {
    expect(stripTotalSuffix("Starbucks", 1427)).toBe("Starbucks");
    expect(stripTotalSuffix("Starbucks, $14.27", null)).toBe("Starbucks, $14.27");
  });
});

describe("homeTiles", () => {
  it("shows one tile for card-only users", () => expect(homeTiles([{ reimbursable: false }])).toEqual({ notSubmitted: true, awaiting: false }));
  it("adds the second tile when something is reimbursable", () => expect(homeTiles([{ reimbursable: false }, { reimbursable: true }]).awaiting).toBe(true));
  it("shows nothing with no expenses", () => expect(homeTiles([]).notSubmitted).toBe(false));
});

describe("defaultName", () => {
  it("is the vendor alone, without the amount", () => expect(defaultName(null, "Starbucks")).toBe("Starbucks"));
  it("prefers a suggested name", () => expect(defaultName(" Coffee run ", "Starbucks")).toBe("Coffee run"));
});

describe("setupChecklist", () => {
  let C: typeof import("@/lib/setup-checklist");
  let A: typeof import("@/lib/auth");
  beforeAll(async () => {
    process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-s6-"));
    (await import("@/db")).getDb();
    A = await import("@/lib/auth");
    C = await import("@/lib/setup-checklist");
    const r = await A.setupFirstAdmin({ email: "pastor@example.com", password: "correct horse battery", name: "Pastor" });
    if ("error" in r) throw new Error(r.error);
  });
  it("starts with four undone items", () => {
    const items = C.setupChecklist("me");
    expect(items.map((i) => i.key)).toEqual(["chart", "rate", "people", "backup"]);
    expect(items.every((i) => !i.done)).toBe(true);
  });
  it("ticks each item from real data", async () => {
    const admin = (await A.authenticate("pastor@example.com", "correct horse battery"))!;
    (await import("@/lib/accounts")).createAccount("me", "5603", "Hospitality", null, 2026);
    const m = await import("@/lib/mileage");
    expect(m.saveRate("me", { from: "2026-01-01", to: null, rate: "0.70" })).toHaveProperty("ok");
    A.createInvite(admin, "new@example.com", "user");
    (await import("@/lib/backup")).recordBackup("me");
    const done = Object.fromEntries(C.setupChecklist("me").map((i) => [i.key, i.done]));
    expect(done).toEqual({ chart: true, rate: true, people: true, backup: true });
  });
  it("flips each item independently", async () => {
    const A2 = A;
    const admin = (await A2.authenticate("pastor@example.com", "correct horse battery"))!;
    // state at this point: chart, rate, people, backup all true from earlier tests; check the helper per key via a fresh org
    const { getDb } = await import("@/db");
    const { users, organizations } = await import("@/db/schema");
    const db = getDb();
    db.insert(organizations).values({ id: "org2", name: "Two" } as never).run();
    db.insert(users).values({ id: "u2", orgId: "org2", email: "two@example.com", name: "Two", role: "admin" } as never).run();
    const only = (k: string) => Object.fromEntries(C.setupChecklist("u2").map((i) => [i.key, i.done]))[k];
    const all = () => C.setupChecklist("u2").filter((i) => i.done).map((i) => i.key);
    expect(all()).toEqual([]);
    (await import("@/lib/accounts")).createAccount("u2", "5603", "Hospitality", null, 2026);
    expect(all()).toEqual(["chart"]);
    expect(only("rate")).toBe(false);
    const m = await import("@/lib/mileage");
    m.saveRate("u2", { from: "2026-01-01", to: null, rate: "0.70" });
    expect(all()).toEqual(["chart", "rate"]);
    A2.createInvite({ ...admin, id: "u2", orgId: "org2" }, "x@example.com", "user");
    expect(all()).toEqual(["chart", "rate", "people"]);
    (await import("@/lib/backup")).recordBackup("u2");
    expect(all()).toEqual(["chart", "rate", "people", "backup"]);
  });
});
