import { describe, expect, it } from "vitest";
import { usualTrips, type PastTrip, type QuickFill } from "@/lib/usual-trips";

const trip = (date: string, from: string | null, to: string | null, miles = 1240, description = ""): PastTrip =>
  ({ id: date + from + to, date, milesX100: miles, roundTrip: false, description, startLocation: from, endLocation: to });
const quick = (label: string, from: string | null, to: string | null, miles = 500): QuickFill =>
  ({ id: label, label, milesX100: miles, roundTrip: true, description: "", startLocation: from, endLocation: to });

describe("usualTrips", () => {
  it("gives no chips with no trips and no quick-fills", () => expect(usualTrips([], [])).toEqual([]));

  it("puts the last trip first, then quick-fills, then the most-driven pairs, each route once", () => {
    const trips = [
      trip("2026-12-01", "Church", "Hospital", 620),
      trip("2026-12-02", "Church", "Hospital", 620),
      trip("2026-12-03", "Church", "Costco", 480),
      trip("2026-12-04", "Church", "Costco", 480),
      trip("2026-12-05", "Church", "Costco", 480),
      trip("2026-12-06", "Church", "School", 300),
      trip("2026-12-08", "Home, 1 Main St, Springfield", "Church", 1240),
      trip("2026-12-07", "home, 1 main st, springfield", "church", 1240),
    ];
    const out = usualTrips(trips, [quick("Home to church", "Home, 1 Main St, Springfield", "Church"), quick("Office run", "Church", "Office")]);
    expect(out.map((u) => u.label)).toEqual(["Home → Church", "Office run", "Church → Costco", "Church → Hospital", "Church → School"]);
    expect(out[0].last).toBe(true);
    expect(out[0].milesX100).toBe(1240);
    expect(out.filter((u) => u.last)).toHaveLength(1);
  });

  it("keeps at most three frequent pairs", () => {
    const trips = ["A", "B", "C", "D", "E"].map((to, i) => trip(`2026-11-0${i + 1}`, "Church", to));
    expect(usualTrips(trips, [])).toHaveLength(4); // last + 3
  });

  it("names a trip without places by its description", () => {
    const out = usualTrips([trip("2026-12-01", null, null, 900, "Youth lunch")], []);
    expect(out).toEqual([expect.objectContaining({ label: "Youth lunch", last: true, milesX100: 900 })]);
  });
});
