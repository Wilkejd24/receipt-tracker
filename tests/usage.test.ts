import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

let admin: { id: string; orgId: string; role: "admin" | "user" } | null = { id: "a", orgId: "org1", role: "admin" };
vi.mock("@/lib/api", () => ({
  currentUser: async () => admin,
  currentUserId: async () => admin!.id,
  denyUnlessAdmin: async () => (admin?.role === "admin" ? null : new Response(JSON.stringify({ error: "no" }), { status: 403 })),
}));

const TODAY = new Date(2026, 11, 11); // this month = 2026-12, last month = 2026-11
let usage: typeof import("@/lib/usage");

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-usage-"));
  const { getDb } = await import("@/db");
  const s = await import("@/db/schema");
  const db = getDb();
  db.insert(s.organizations).values([{ id: "org1", name: "One" }, { id: "org2", name: "Two" }]).run();
  db.insert(s.users).values([
    { id: "a", orgId: "org1", email: "a@x.org", name: "Ann", role: "admin", createdAt: "2026-01-01T00:00:00Z" },
    { id: "b", orgId: "org1", email: "b@x.org", name: "Bob", createdAt: "2026-01-02T00:00:00Z" },
    { id: "c", orgId: "org1", email: "c@x.org", name: "Cy", createdAt: "2026-01-03T00:00:00Z" },
    { id: "d", orgId: "org1", email: "d@x.org", name: "Dee", disabledAt: "2026-06-01", createdAt: "2026-01-04T00:00:00Z" },
    { id: "e", orgId: "org1", email: "e@x.org", name: "Eve", disabledAt: "2026-06-01", createdAt: "2026-01-05T00:00:00Z" },
    { id: "z", orgId: "org2", email: "z@y.org", name: "Zed", createdAt: "2026-01-06T00:00:00Z" },
  ]).run();
  db.insert(s.accounts).values({ id: "acc", userId: "a", orgId: "org1", number: "5000", name: "Supplies", chartYear: 2026 }).run();
  const ex = (id: string, userId: string, date: string, cents: number, status: "unsubmitted" | "submitted", extra: Partial<typeof s.expenses.$inferInsert> = {}) =>
    ({ id, userId, date, totalCents: cents, status, isDraft: false, createdAt: `${date}T10:00:00Z`, ...extra });
  db.insert(s.expenses).values([
    ex("e1", "b", "2026-12-02", 1000, "unsubmitted"),
    ex("e2", "b", "2026-11-20", 2500, "unsubmitted"), // waiting, outside the period
    ex("e3", "b", "2026-12-03", 400, "submitted", { submittedAt: "2026-12-05T09:00:00Z" }),
    ex("e4", "b", "2026-12-04", 9999, "unsubmitted", { isDraft: true, createdAt: "2026-12-10T08:00:00Z" }), // draft: not counted, but last active
    ex("e5", "a", "2026-12-06", 300, "unsubmitted"),
    ex("e6", "d", "2026-12-07", 700, "submitted", { submittedAt: "2026-12-08T09:00:00Z" }),
    ex("e7", "e", "2026-05-01", 800, "unsubmitted"), // disabled, no activity in period
    ex("e8", "z", "2026-12-02", 123456, "unsubmitted"),
  ]).run();
  db.insert(s.expenseAllocations).values({ id: "al1", expenseId: "e1", accountId: "acc", amountCents: 1000 }).run();
  db.insert(s.mileageRates).values({ id: "r1", userId: "a", orgId: "org1", effectiveFrom: "2026-01-01", effectiveTo: null, rateX10000: 7000 }).run();
  db.insert(s.mileageTrips).values([
    { id: "t1", userId: "c", date: "2026-12-01", milesX100: 1000, roundTrip: true, createdAt: "2026-12-01T10:00:00Z" },
    { id: "t2", userId: "c", date: "2026-11-01", milesX100: 500, createdAt: "2026-11-01T10:00:00Z" },
    { id: "t3", userId: "z", date: "2026-12-01", milesX100: 5000, createdAt: "2026-12-01T10:00:00Z" },
  ]).run();
  usage = await import("@/lib/usage");
});

describe("getUsage", () => {
  it("lists only the admin's organization, sorted by waiting dollars then name", () => {
    const u = usage.getUsage("org1", "this_month", TODAY);
    expect(u.rows.map((r) => r.name)).toEqual(["Bob", "Ann", "Cy", "Dee"]);
  });
  it("counts period receipts, waiting (any date), no-account, last hand-in and last active", () => {
    const b = usage.getUsage("org1", "this_month", TODAY).rows.find((r) => r.name === "Bob")!;
    expect(b).toMatchObject({ receiptCount: 2, receiptCents: 1400, waitingCount: 2, waitingCents: 3500, waitingNoAccount: 1, lastHandedIn: "2026-12-05T09:00:00Z" });
    expect(b.lastActive).toBe("2026-12-10T08:00:00Z");
    const c = usage.getUsage("org1", "this_month", TODAY).rows.find((r) => r.name === "Cy")!;
    expect(c).toMatchObject({ receiptCount: 0, waitingCount: 0, lastHandedIn: null, lastActive: "2026-12-01T10:00:00Z" });
  });
  it("figures mileage with the org rate: round trip doubles, rounded once", () => {
    const c = usage.getUsage("org1", "this_month", TODAY).rows.find((r) => r.name === "Cy")!;
    expect(c).toMatchObject({ trips: 1, milesX100: 2000, mileageCents: 1400 });
    const last = usage.getUsage("org1", "last_month", TODAY).rows.find((r) => r.name === "Cy")!;
    expect(last).toMatchObject({ trips: 1, milesX100: 500, mileageCents: 350 });
  });
  it("shows a disabled person only with activity in the period, and totals everyone in the org, hidden or not", () => {
    expect(usage.getUsage("org1", "this_month", TODAY).rows.map((r) => r.name)).not.toContain("Eve");
    const dee = usage.getUsage("org1", "this_month", TODAY).rows.find((r) => r.name === "Dee")!;
    expect(dee.disabled).toBe(true);
    const t = usage.getUsage("org1", "this_month", TODAY).totals;
    expect(t).toEqual({ receiptCents: 1400 + 300 + 700, waitingCents: 3500 + 300 + 800, mileageCents: 1400 });
  });
  it("never includes another organization", () => {
    const u = usage.getUsage("org2", "this_month", TODAY);
    expect(u.rows.map((r) => r.name)).toEqual(["Zed"]);
    expect(u.totals.receiptCents).toBe(123456);
  });
  it("is empty-state ready when nobody has activity", () => {
    const u = usage.getUsage("org1", "last_year", TODAY);
    expect(u.anyActivity).toBe(false);
    expect(u.rows.length).toBeGreaterThan(0);
  });
});

describe("GET /api/usage", () => {
  const req = (q = "") => ({ nextUrl: new URL(`http://x/api/usage${q}`) }) as never;
  it("answers 403 to a non-admin and the report to an admin", async () => {
    const { GET } = await import("@/app/api/usage/route");
    admin = { id: "b", orgId: "org1", role: "user" };
    expect((await GET(req())).status).toBe(403);
    admin = { id: "a", orgId: "org1", role: "admin" };
    const res = await GET(req("?period=last_month"));
    expect(res.status).toBe(200);
    expect((await res.json()).period).toBe("last_month");
  });
});
