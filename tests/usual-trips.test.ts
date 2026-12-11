import { describe, expect, it } from "vitest";
import { lastStopToday, recentPlaces, type PastTrip } from "@/lib/usual-trips";

const trip = (date: string, from: string | null, to: string | null, miles = 1240, description = ""): PastTrip =>
  ({ id: date + from + to, date, milesX100: miles, roundTrip: false, description, startLocation: from, endLocation: to });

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
