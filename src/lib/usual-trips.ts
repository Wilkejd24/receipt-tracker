/** One-tap "Your usual trips" for the trip sheet, built from past trips and saved quick-fills. Client-safe. */

/** Coordinates of each end, when the place was picked rather than typed (older trips have none). */
export interface Ends { startLat?: number | null; startLon?: number | null; endLat?: number | null; endLon?: number | null }
export interface PastTrip extends Ends { id: string; date: string; milesX100: number; roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null }
export interface QuickFill extends Ends { id: string; label: string; milesX100: number; roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null }
export interface UsualTrip extends Ends {
  key: string;
  label: string;
  /** The most recent trip (shown first, marked ↻). */
  last: boolean;
  milesX100: number; roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null;
}

/** "123 Main St, Springfield, IL" shows as "123 Main St". */
const short = (place: string) => place.split(",")[0].trim();
const norm = (s: string | null) => (s ?? "").trim().toLowerCase();
const routeKey = (t: { startLocation: string | null; endLocation: string | null; description: string; milesX100: number }) =>
  t.startLocation?.trim() && t.endLocation?.trim() ? `route:${norm(t.startLocation)}→${norm(t.endLocation)}` : `desc:${norm(t.description)}|${t.milesX100}`;
const routeLabel = (t: { startLocation: string | null; endLocation: string | null; description: string }, fallback: string) =>
  t.startLocation?.trim() && t.endLocation?.trim() ? `${short(t.startLocation)} → ${short(t.endLocation)}` : t.description.trim() || fallback;

/**
 * Last trip first, then saved quick-fills, then up to `top` most-driven from→to pairs; each route once.
 * `trips` may be in any order. No trips and no quick-fills gives no chips.
 */
export function usualTrips(trips: PastTrip[], frequent: QuickFill[], top = 3): UsualTrip[] {
  const out: UsualTrip[] = [];
  const seen = new Set<string>();
  const add = (t: Omit<UsualTrip, "key">, key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ...t, key });
  };
  const pick = (t: PastTrip | QuickFill) => ({
    milesX100: t.milesX100, roundTrip: t.roundTrip, description: t.description, startLocation: t.startLocation, endLocation: t.endLocation,
    startLat: t.startLat ?? null, startLon: t.startLon ?? null, endLat: t.endLat ?? null, endLon: t.endLon ?? null,
  });

  const newest = [...trips].sort((a, b) => b.date.localeCompare(a.date));
  const last = newest[0];
  if (last) add({ ...pick(last), label: routeLabel(last, "Last trip"), last: true }, routeKey(last));

  for (const q of frequent) add({ ...pick(q), description: q.description || q.label, label: q.label, last: false }, routeKey(q));

  // Only real from→to pairs count here; trips typed with miles alone are too varied to repeat.
  const counts = new Map<string, { n: number; trip: PastTrip }>();
  for (const t of newest) {
    if (!t.startLocation?.trim() || !t.endLocation?.trim()) continue;
    const k = routeKey(t);
    const c = counts.get(k);
    if (c) c.n++;
    else counts.set(k, { n: 1, trip: t }); // newest trip of the route gives its miles
  }
  let pairs = 0;
  for (const [k, { trip }] of [...counts.entries()].sort((a, b) => b[1].n - a[1].n)) {
    if (pairs >= top) break;
    if (seen.has(k)) continue;
    add({ ...pick(trip), label: routeLabel(trip, "Trip"), last: false }, k);
    pairs++;
  }
  return out;
}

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
