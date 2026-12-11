import { describe, expect, it } from "vitest";
import { lastStopToday, recentPlaces, usualTrips, type PastTrip, type QuickFill } from "@/lib/usual-trips";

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

  it("carries each end's coordinates through to the chip", () => {
    const t = { ...trip("2026-12-09", "Church", "Costco", 480), startLat: 40.69, startLon: -89.58, endLat: 40.75, endLon: -89.61 };
    const q = { ...quick("Office run", "Church", "Office"), startLat: 40.69, startLon: -89.58 };
    const out = usualTrips([t], [q]);
    expect(out[0]).toMatchObject({ startLat: 40.69, startLon: -89.58, endLat: 40.75, endLon: -89.61 });
    expect(out[1]).toMatchObject({ startLat: 40.69, startLon: -89.58, endLat: null, endLon: null });
  });
});

describe("recentPlaces", () => {
  it("lists places newest first, one per label, without saved places, keeping coordinates", () => {
    const trips: PastTrip[] = [
      { ...trip("2026-12-01", "Church", "Costco, 7501 N Grand Prairie Dr, Peoria, IL"), endLat: 40.8, endLon: -89.7 },
      trip("2026-12-05", "Home", "costco, 7501 n grand prairie dr, peoria, il"),
      trip("2026-12-04", "My location", "Peoria Rescue Mission"),
      trip("2026-12-03", "", null),
    ];
    expect(recentPlaces(trips)).toEqual([
      { label: "costco, 7501 n grand prairie dr, peoria, il", lat: 40.8, lon: -89.7 }, // coordinates from the older trip
      { label: "Peoria Rescue Mission", lat: null, lon: null },
    ]);
    expect(recentPlaces([])).toEqual([]);
  });

  it("lists a day's most recently logged trip first (API order: newest date, then oldest logged first)", () => {
    const trips: PastTrip[] = [
      trip("2026-12-11", "Church", "Costco"),
      trip("2026-12-11", "Costco", "Rescue Mission"),
      trip("2026-12-10", "Church", "Hospital"),
    ];
    expect(recentPlaces(trips).map((p) => p.label)).toEqual(["Rescue Mission", "Costco", "Hospital"]);
  });

  it("finds the last stop today from today's most recently logged trip", () => {
    const trips: PastTrip[] = [
      { ...trip("2026-12-11", "Church", "Costco"), endLat: 40.8, endLon: -89.7 },
      trip("2026-12-11", "Costco", "Rescue Mission"),
      trip("2026-12-10", "Church", "Hospital"),
    ];
    expect(lastStopToday(trips, "2026-12-11")).toEqual({ label: "Rescue Mission", lat: null, lon: null });
    expect(lastStopToday(trips.slice(0, 1), "2026-12-11")).toEqual({ label: "Costco", lat: 40.8, lon: -89.7 });
    expect(lastStopToday(trips, "2026-12-12")).toBeNull();
  });
});
