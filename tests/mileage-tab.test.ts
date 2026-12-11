import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, afterEach, describe, expect, it, vi } from "vitest";
import { formatRate, rangeLabel, rowCents, rowMeta } from "@/lib/mileage-view";
import { routeLabel } from "@/lib/usual-trips";

// Who is signed in, per test.
let me = "staff";
const ROLES: Record<string, string> = { admin: "admin", staff: "user", fresh: "user" };
vi.mock("@/lib/api", () => ({
  currentUserId: async () => me,
  currentUser: async () => ({ id: me, role: ROLES[me] }),
  denyUnlessAdmin: async () => null,
}));

const row = (over: Partial<{ roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null; totalMilesX100: number; rateX10000: number | null }> = {}) => ({
  roundTrip: true, description: "Hospital visit", startLocation: "Church", endLocation: "St. Mary’s Hospital, 123 Main St, Peoria, IL",
  totalMilesX100: 1240, rateX10000: 7000 as number | null, ...over,
});

describe("trip rows (SM-5a–c)", () => {
  it("leads with the route by short names, then purpose and round trip, miles and dollars", () => {
    const t = row();
    expect(routeLabel(t, "Trip")).toBe("Church → St. Mary’s Hospital");
    expect(rowMeta(t)).toBe("Hospital visit · round trip");
    expect(rowCents(t)).toBe(868);
  });
  it("falls back to the purpose, else Trip, with only round trip as meta", () => {
    expect(routeLabel(row({ endLocation: null }), "Trip")).toBe("Hospital visit");
    expect(rowMeta(row({ endLocation: null }))).toBe("round trip");
    expect(rowMeta(row({ startLocation: "", roundTrip: false }))).toBe("");
    expect(routeLabel(row({ startLocation: null, description: " " }), "Trip")).toBe("Trip");
    expect(rowMeta(row({ roundTrip: false }))).toBe("Hospital visit");
  });
  it("has no dollars when no rate covers the date", () => expect(rowCents(row({ rateX10000: null }))).toBeNull());
});

describe("range label (SM-5d)", () => {
  const today = "2026-12-11";
  it("clamps a running period to today", () => {
    expect(rangeLabel("2026-12-01", "2026-12-31", today)).toBe("Dec 1 – 11");
    expect(rangeLabel("2026-01-01", "2026-12-31", today)).toBe("Jan 1 – Dec 11");
    expect(rangeLabel("2026-11-01", "2026-11-30", today)).toBe("Nov 1 – 30");
  });
  it("adds the year when it isn't this year", () => {
    expect(rangeLabel("2025-01-01", "2025-12-31", today)).toBe("Jan 1 – Dec 31, 2025");
    expect(rangeLabel("2025-12-05", "2026-01-03", today)).toBe("Dec 5, 2025 – Jan 3");
  });
  it("uses the first to last trip for All, and nothing with no trips", () => {
    expect(rangeLabel("", "", today, [{ date: "2026-12-09" }, { date: "2025-03-02" }, { date: "2026-01-15" }])).toBe("Mar 2, 2025 – Dec 9");
    expect(rangeLabel("", "", today, [{ date: "2026-12-09" }])).toBe("Dec 9");
    expect(rangeLabel("", "", today, [])).toBe("");
  });
});

describe("rate line (SM-5e)", () => {
  it("shows the rate as dollars a mile", () => {
    expect(formatRate(7000)).toBe("0.70");
    expect(formatRate(6550)).toBe("0.655");
  });
});

describe("GET /api/mileage", () => {
  beforeAll(async () => {
    process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-mtab-"));
    const { getDb } = await import("@/db");
    const { frequentTrips, mileageRates, mileageTrips, organizations, users } = await import("@/db/schema");
    const db = getDb();
    db.insert(organizations).values({ id: "default-org", name: "CCC" }).onConflictDoNothing().run();
    db.insert(users).values([
      { id: "admin", orgId: "default-org", email: "admin@x.org", role: "admin" },
      { id: "staff", orgId: "default-org", email: "staff@x.org", role: "user" },
      { id: "fresh", orgId: "default-org", email: "fresh@x.org", role: "user" },
    ]).run();
    db.insert(mileageRates).values({ id: "r1", userId: "admin", orgId: "default-org", effectiveFrom: "2020-01-01", effectiveTo: null, rateX10000: 7000 }).run();
    db.insert(mileageTrips).values({ id: "t1", userId: "staff", date: "2024-03-02", milesX100: 620, roundTrip: true, description: "Hospital visit", startLocation: "Church", endLocation: "St. Mary’s Hospital" }).run();
    db.insert(frequentTrips).values({ id: "f1", userId: "staff", label: "Home to church", milesX100: 500, roundTrip: false, description: "", startLocation: "Home", endLocation: "Church" }).run();
  });
  afterEach(() => { me = "staff"; });

  const get = async (who: string, qs = "") => {
    me = who;
    const { NextRequest } = await import("next/server");
    const { GET } = await import("@/app/api/mileage/route");
    return (await GET(new NextRequest(`http://x/api/mileage${qs}`))).json();
  };

  it("tells no trips ever from none in this period (SM-5h, SM-5i)", async () => {
    const empty = await get("staff", "?from=2026-12-01&to=2026-12-31");
    expect(empty.trips).toEqual([]);
    expect(empty.anyTrips).toBe(true);
    expect((await get("staff")).anyTrips).toBe(true);
    expect((await get("fresh")).anyTrips).toBe(false);
  });

  it("gives the rate check to admins only (SM-5e, SM-5f)", async () => {
    const a = await get("admin");
    expect(a.isAdmin).toBe(true);
    expect(a.rateCheck).toMatchObject({ current: 7000 });
    expect(typeof a.rateCheck.due).toBe("boolean");
    const s = await get("staff");
    expect(s.rateCheck).toBeNull();
    expect(s.rates).toEqual([expect.objectContaining({ rateX10000: 7000 })]);
  });

  it("reports the rate covering today, not a future-dated open-ended one", async () => {
    const { getDb } = await import("@/db");
    const { mileageRates } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    const db = getDb();
    db.insert(mileageRates).values({ id: "r-future", userId: "admin", orgId: "default-org", effectiveFrom: "2099-01-01", effectiveTo: null, rateX10000: 7250 }).run();
    try {
      const a = await get("admin");
      expect(a.rates.map((r: { rateX10000: number }) => r.rateX10000)).toContain(7250);
      expect(a.rateCheck.current).toBe(7000);
    } finally {
      db.delete(mileageRates).where(eq(mileageRates.id, "r-future")).run();
    }
  });

  it("still returns saved usual trips, untouched (scope decision)", async () => {
    const s = await get("staff");
    expect(s.frequent).toEqual([expect.objectContaining({ id: "f1", label: "Home to church", milesX100: 500 })]);
  });
});
