/**
 * Address search and driving distance for the mileage screen, using OpenStreetMap's free services
 * (Nominatim to find places, OSRM to route). Both can be pointed at your own servers with
 * NOMINATIM_URL / OSRM_URL. The public servers ask for polite use: one search per second and a
 * clear User-Agent, which this module enforces. Nothing is sent unless someone uses the feature.
 */
export interface Place { label: string; lat: number; lon: number; /** straight-line miles from the searcher, when their location is known */ away?: number }
export interface Near { lat: number; lon: number }
type Fetch = typeof fetch;

const UA = "ReceiptsMileageTracker/1.0 (self-hosted expense app)";
const nominatim = () => (process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org").replace(/\/+$/, "");
const osrm = () => (process.env.OSRM_URL || "https://router.project-osrm.org").replace(/\/+$/, "");
const METERS_PER_MILE = 1609.344;

export const milesFromMeters = (m: number) => Math.round((m / METERS_PER_MILE) * 10) / 10;

/** "Wrigley Field, 1060, West Addison Street, Lake View, Chicago, Cook County, Illinois, 60613, United States" -> short label */
export function shortLabel(display: string): string {
  const parts = display.split(",").map((p) => p.trim()).filter(Boolean)
    .filter((p) => !/\bcounty\b/i.test(p) && !/^\d{5}(-\d{4})?$/.test(p) && p !== "United States");
  // number and street read better together: "1060, West Addison Street" -> "1060 West Addison Street"
  if (parts.length > 1 && /^\d+[A-Za-z]?$/.test(parts[1])) parts.splice(1, 2, `${parts[1]} ${parts[2] ?? ""}`.trim());
  return parts.slice(0, 5).join(", ");
}

interface Row { display_name?: string; name?: string; lat?: string; lon?: string; address?: Record<string, string> }

/** "Panera Bread, 1101 South Canal Street, Chicago, IL": name, street, city, state. Nothing else. */
export function labelFor(r: Row): string {
  const a = r.address;
  if (!a) return shortLabel(r.display_name ?? "");
  const street = [a.house_number, a.road].filter(Boolean).join(" ");
  const city = a.city || a.town || a.village || a.hamlet || a.municipality || a.suburb || "";
  const state = (a["ISO3166-2-lvl4"] ?? "").replace(/^US-/, "") || a.state || "";
  const name = r.name && r.name !== a.road && r.name !== a.house_number && r.name !== city ? r.name : "";
  const parts = [name, street, city, state].filter(Boolean);
  return parts.length >= 2 ? parts.join(", ") : shortLabel(r.display_name ?? "");
}

/** "Peoria, IL" for a point: shown so people can see where searches are centered. */
export async function reversePlace(near: Near, f: Fetch = fetch): Promise<string> {
  const url = `${nominatim()}/reverse?format=jsonv2&zoom=10&addressdetails=1&lat=${near.lat}&lon=${near.lon}`;
  const res = await throttled(() => f(url, { headers: { "User-Agent": UA, "Accept-Language": "en" }, signal: AbortSignal.timeout(8000) }));
  if (!res.ok) return "";
  const r = (await res.json()) as Row;
  const a = r.address ?? {};
  const city = a.city || a.town || a.village || a.hamlet || a.county || "";
  const state = (a["ISO3166-2-lvl4"] ?? "").replace(/^US-/, "") || a.state || "";
  return [city, state].filter(Boolean).join(", ");
}

// --- politeness: at most one Nominatim request per second, plus a small cache ---
let chain: Promise<unknown> = Promise.resolve();
let lastAt = 0;
export function throttled<T>(fn: () => Promise<T>, gapMs = 1100): Promise<T> {
  const run = chain.then(async () => {
    const wait = lastAt + gapMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();
    return fn();
  });
  chain = run.catch(() => undefined);
  return run;
}
const cache = new Map<string, { at: number; v: Place[] }>();
const CACHE_MS = 3_600_000;

/** Straight-line miles between two points. */
export function haversineMiles(a: Near, b: Near): number {
  const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Search areas, in degrees around the searcher: roughly 7, 20 and 45 miles. The closest ring with a match wins. */
const RINGS = [0.1, 0.3, 0.65];

async function fetchPlaces(q: string, near: Near | undefined, ring: number | null, f: Fetch): Promise<Place[]> {
  const box = near && ring
    ? `&viewbox=${near.lon - ring * 1.3},${near.lat + ring},${near.lon + ring * 1.3},${near.lat - ring}&bounded=1`
    : "";
  // Within an area, Nominatim returns its own "most important" matches, not the nearest, so ask for many and sort by distance here.
  const url = `${nominatim()}/search?format=jsonv2&limit=${near ? 40 : 5}&addressdetails=1&countrycodes=${encodeURIComponent(process.env.GEO_COUNTRIES || "us")}${box}&q=${encodeURIComponent(q)}`;
  const res = await throttled(() => f(url, { headers: { "User-Agent": UA, "Accept-Language": "en" }, signal: AbortSignal.timeout(8000) }));
  if (!res.ok) throw new Error(`Address search failed (${res.status})`);
  const rows = (await res.json()) as Row[];
  return (Array.isArray(rows) ? rows : []).flatMap((r) => {
    const lat = Number(r.lat), lon = Number(r.lon);
    return r.display_name && Number.isFinite(lat) && Number.isFinite(lon) ? [{ label: labelFor(r), lat, lon }] : [];
  });
}

/**
 * Finds places by name or address. When the searcher's location is known, results near them come
 * first (and are sorted nearest first), so "Panera Bread" finds the one down the road, not one in
 * another state. Only if nothing is nearby does it search the whole country.
 */
export async function searchPlaces(query: string, f: Fetch = fetch, near?: Near): Promise<Place[]> {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length < 3) return [];
  const key = `${q.toLowerCase()}|${near ? `${near.lat.toFixed(1)},${near.lon.toFixed(1)}` : ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.v;
  let out: Place[] = [];
  if (near) {
    for (const ring of RINGS) {
      out = await fetchPlaces(q, near, ring, f);
      if (out.length > 0) break; // the closest area with any match is the one to show
    }
  }
  if (out.length === 0) out = await fetchPlaces(q, near, null, f);
  if (near) {
    out = out.map((p) => ({ ...p, away: Math.round(haversineMiles(near, p)) })).sort((a, b) => (a.away ?? 0) - (b.away ?? 0)).slice(0, 6);
  }
  if (cache.size > 300) cache.clear();
  cache.set(key, { at: Date.now(), v: out });
  return out;
}

export async function routeMiles(from: { lat: number; lon: number }, to: { lat: number; lon: number }, f: Fetch = fetch): Promise<{ miles: number } | { error: string }> {
  const url = `${osrm()}/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false&alternatives=false`;
  const res = await f(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return { error: "Couldn't calculate the route right now. Enter the miles by hand." };
  const d = (await res.json()) as { code?: string; routes?: { distance?: number }[] };
  const m = d.routes?.[0]?.distance;
  if (d.code !== "Ok" || typeof m !== "number") return { error: "No driving route found between those places." };
  return { miles: milesFromMeters(m) };
}
