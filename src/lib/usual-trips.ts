/** One-tap "Your usual trips" for the trip sheet, built from past trips and saved quick-fills. Client-safe. */

export interface PastTrip { id: string; date: string; milesX100: number; roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null }
export interface QuickFill { id: string; label: string; milesX100: number; roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null }
export interface UsualTrip {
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
  const pick = (t: PastTrip | QuickFill) => ({ milesX100: t.milesX100, roundTrip: t.roundTrip, description: t.description, startLocation: t.startLocation, endLocation: t.endLocation });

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
