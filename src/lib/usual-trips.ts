/** Trip places for the trip sheet and the Mileage tab: recent places, the last stop today, route labels. Client-safe. */

/** Coordinates of each end, when the place was picked rather than typed (older trips have none). */
export interface Ends { startLat?: number | null; startLon?: number | null; endLat?: number | null; endLon?: number | null }
export interface PastTrip extends Ends { id: string; date: string; milesX100: number; roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null }

/** "123 Main St, Springfield, IL" shows as "123 Main St". */
export const short = (place: string) => place.split(",")[0].trim();
/** "Church → St. Mary’s Hospital" by short names when both ends are set, else the purpose, else `fallback`. */
export const routeLabel = (t: { startLocation: string | null; endLocation: string | null; description: string }, fallback: string) =>
  t.startLocation?.trim() && t.endLocation?.trim() ? `${short(t.startLocation)} → ${short(t.endLocation)}` : t.description.trim() || fallback;

/** A place from a past trip, for the "Recent" list in place search. */
export interface RecentPlace { label: string; lat: number | null; lon: number | null }

/** Labels never offered as recent places: saved places are listed on their own, and "My location" says nothing. */
const NOT_RECENT = new Set(["home", "church", "my location"]);

/**
 * Recent places from the person's trips (the Mileage page loads the last year): newest first, one per label,
 * carrying coordinates when the trip has them. A place with no coordinates runs a search when tapped.
 */
export function recentPlaces(trips: PastTrip[], limit = 20): RecentPlace[] {
  const out: RecentPlace[] = [];
  const seen = new Set<string>();
  // Newest date first and, within a date, the most recently logged trip first: the API lists a day's trips
  // oldest first, so reverse before the (stable) date sort. Within one trip, the end before the start.
  const newest = [...trips].reverse().sort((a, b) => b.date.localeCompare(a.date));
  for (const t of newest) {
    for (const [label, lat, lon] of [[t.endLocation, t.endLat, t.endLon], [t.startLocation, t.startLat, t.startLon]] as const) {
      const l = label?.trim();
      if (!l || NOT_RECENT.has(l.toLowerCase())) continue;
      const k = l.toLowerCase();
      const has = typeof lat === "number" && typeof lon === "number";
      if (seen.has(k)) {
        // an older trip may hold coordinates a newer, typed one lacks
        const prev = out.find((p) => p.label.toLowerCase() === k);
        if (prev && prev.lat === null && has) { prev.lat = lat; prev.lon = lon; }
        continue;
      }
      seen.add(k);
      out.push({ label: l, lat: has ? lat : null, lon: has ? lon : null });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/**
 * Where the person last went today: the end of today's most recently logged trip. `trips` must be in the
 * order the Mileage API returns them (newest date first, and within a date in the order they were logged).
 */
export function lastStopToday(trips: PastTrip[], today: string): RecentPlace | null {
  const todays = trips.filter((t) => t.date === today && t.endLocation?.trim());
  const t = todays[todays.length - 1];
  if (!t) return null;
  const has = typeof t.endLat === "number" && typeof t.endLon === "number";
  return { label: t.endLocation!.trim(), lat: has ? t.endLat! : null, lon: has ? t.endLon! : null };
}
