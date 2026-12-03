/**
 * Address search and driving distance for the mileage screen, using OpenStreetMap's free services
 * (Nominatim to find places, OSRM to route). Both can be pointed at your own servers with
 * NOMINATIM_URL / OSRM_URL. The public servers ask for polite use: one search per second and a
 * clear User-Agent, which this module enforces. Nothing is sent unless someone uses the feature.
 */
export interface Place { label: string; lat: number; lon: number }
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

export async function searchPlaces(query: string, f: Fetch = fetch): Promise<Place[]> {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length < 3) return [];
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.v;
  const url = `${nominatim()}/search?format=jsonv2&limit=5&countrycodes=${encodeURIComponent(process.env.GEO_COUNTRIES || "us")}&q=${encodeURIComponent(q)}`;
  const res = await throttled(() => f(url, { headers: { "User-Agent": UA, "Accept-Language": "en" }, signal: AbortSignal.timeout(8000) }));
  if (!res.ok) throw new Error(`Address search failed (${res.status})`);
  const rows = (await res.json()) as { display_name?: string; lat?: string; lon?: string }[];
  const out = (Array.isArray(rows) ? rows : []).flatMap((r) => {
    const lat = Number(r.lat), lon = Number(r.lon);
    return r.display_name && Number.isFinite(lat) && Number.isFinite(lon) ? [{ label: shortLabel(r.display_name), lat, lon }] : [];
  });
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
