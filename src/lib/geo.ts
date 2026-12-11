/**
 * Place search and driving distance for the mileage screen, using free OpenStreetMap-based services:
 * Photon (photon.komoot.io) finds places as people type, OSRM routes, and Nominatim names the spot a
 * search is centered on ("Peoria, IL"). Point them at your own servers with PHOTON_URL / OSRM_URL /
 * NOMINATIM_URL. Searches stay inside a box of about 30 miles around the searcher (else GEO_DEFAULT_NEAR,
 * the church), retry once, and are cached for an hour; every call sends a clear User-Agent. Browsers
 * never call these services directly, and nothing is sent unless someone uses the feature.
 */
export interface Place { label: string; lat: number; lon: number; /** straight-line miles from the searcher, when their location is known */ away?: number }
export interface Near { lat: number; lon: number }
type Fetch = typeof fetch;

const UA = "ReceiptsMileageTracker/1.0 (self-hosted expense app)";
const photon = () => (process.env.PHOTON_URL || "https://photon.komoot.io").replace(/\/+$/, "");
const nominatim = () => (process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org").replace(/\/+$/, "");
const osrm = () => (process.env.OSRM_URL || "https://router.project-osrm.org").replace(/\/+$/, "");
const METERS_PER_MILE = 1609.344;

export const milesFromMeters = (m: number) => Math.round((m / METERS_PER_MILE) * 10) / 10;

/** Where searches center when the caller gives no location: GEO_DEFAULT_NEAR ("lat,lon"), else the church in Lemont, IL. */
export function defaultNear(): Near {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(process.env.GEO_DEFAULT_NEAR ?? "");
  if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) return { lat: +m[1], lon: +m[2] };
  return { lat: 41.6445, lon: -87.9328 };
}

/** Countries searches may return, as upper-case ISO codes from GEO_COUNTRIES (default "us"). */
const countries = () => (process.env.GEO_COUNTRIES || "us").split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);

const STATES: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE",
  "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY", "Puerto Rico": "PR",
};

/** The parts of a Photon feature's properties used for labels. */
export interface PhotonProps { name?: string; housenumber?: string; street?: string; city?: string; district?: string; locality?: string; county?: string; state?: string; postcode?: string; countrycode?: string; osm_key?: string; type?: string }

/** "Starbucks, 1251 State Street, Lemont, IL": name, street, city, state. A street or city result doesn't repeat its name. */
export function photonLabel(p: PhotonProps): string {
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const city = p.city || p.locality || p.district || "";
  const stateName = p.state && p.state.toLowerCase() !== (p.name ?? "").toLowerCase() ? p.state : "";
  const state = (stateName && (p.countrycode ?? "US").toUpperCase() === "US" ? STATES[stateName] : undefined) ?? stateName;
  const parts: string[] = [];
  for (const part of [p.name ?? "", street, city, state]) {
    if (part && !parts.some((x) => x.toLowerCase() === part.toLowerCase())) parts.push(part);
  }
  return parts.join(", ");
}

/** "Peoria, IL" for a point: shown so people can see where searches are centered. */
export async function reversePlace(near: Near, f: Fetch = fetch): Promise<string> {
  const url = `${nominatim()}/reverse?format=jsonv2&zoom=10&addressdetails=1&lat=${near.lat}&lon=${near.lon}`;
  const res = await throttled(() => f(url, { headers: { "User-Agent": UA, "Accept-Language": "en" }, signal: AbortSignal.timeout(8000) }));
  if (!res.ok) return "";
  const r = (await res.json()) as { address?: Record<string, string> };
  const a = r.address ?? {};
  const city = a.city || a.town || a.village || a.hamlet || a.county || "";
  const state = (a["ISO3166-2-lvl4"] ?? "").replace(/^US-/, "") || a.state || "";
  return [city, state].filter(Boolean).join(", ");
}

// --- politeness: at most one Nominatim request per second (reverse lookups only), plus a small search cache ---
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

/** Half the search box's height, in degrees of latitude: about 31 miles, so the box is roughly 30 miles around the center. */
const BOX_DEG = 0.45;
const TIMEOUT_MS = 4000;

interface Feature { geometry?: { coordinates?: unknown }; properties?: PhotonProps }

/** One Photon request, retried once on a network error, timeout, unreadable reply, 429 or 5xx. Any other failure throws at once. */
async function photonGet(url: string, f: Fetch): Promise<Feature[]> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    let res: Response;
    try {
      res = await f(url, { headers: { "User-Agent": UA, "Accept-Language": "en" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
      lastError = e;
      continue;
    }
    if (res.ok) {
      try {
        const d = (await res.json()) as { features?: Feature[] };
        return Array.isArray(d?.features) ? d.features : [];
      } catch (e) {
        lastError = e; // a garbled or cut-off reply: worth one more try
        continue;
      }
    }
    await res.body?.cancel().catch(() => {});
    lastError = new Error(`Place search failed (${res.status})`);
    if (res.status !== 429 && res.status < 500) break;
  }
  throw lastError instanceof Error ? lastError : new Error("Place search failed");
}

/** Places for one query, limited to GEO_COUNTRIES. With a center, only inside the box around it, ranked toward it. */
async function fetchPlaces(q: string, center: Near | null, f: Fetch, areasOnly = false): Promise<Place[]> {
  let url = `${photon()}/api?q=${encodeURIComponent(q)}&limit=15&lang=en${areasOnly ? "&osm_tag=place" : ""}`;
  if (center) {
    const dLon = BOX_DEG / Math.cos((center.lat * Math.PI) / 180);
    const box = [center.lon - dLon, center.lat - BOX_DEG, center.lon + dLon, center.lat + BOX_DEG].map((n) => n.toFixed(4)).join(",");
    url += `&bbox=${box}&lat=${center.lat}&lon=${center.lon}`;
  }
  const allowed = countries();
  return (await photonGet(url, f)).flatMap((feat) => {
    const c = feat.geometry?.coordinates;
    const lon = Array.isArray(c) ? Number(c[0]) : NaN, lat = Array.isArray(c) ? Number(c[1]) : NaN;
    const props = feat.properties ?? {};
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    if (allowed.length > 0 && !allowed.includes((props.countrycode ?? "").toUpperCase())) return [];
    const label = photonLabel(props);
    return label ? [{ label, lat, lon }] : [];
  });
}

/**
 * Finds places by name or address, typos included. The first request searches a box of about 30 miles
 * around the searcher (or the default center when no location is given), so "starbuks" finds the one
 * down the road. Only if the box has nothing does it search everywhere, with no bias. When the searcher's
 * location is known, results are sorted nearest first and say how far away they are. Throws when the
 * search service doesn't answer after one retry. With `areasOnly`, only towns, cities, neighborhoods and
 * ZIP codes match (the Settings "home area"), so "Peoria, IL" isn't answered by a street near the church.
 */
export async function searchPlaces(query: string, f: Fetch = fetch, near?: Near, opts: { areasOnly?: boolean } = {}): Promise<Place[]> {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length < 3) return [];
  const areasOnly = opts.areasOnly === true;
  const key = `${q.toLowerCase()}|${near ? `${near.lat.toFixed(1)},${near.lon.toFixed(1)}` : ""}|${areasOnly ? "areas" : ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.v;
  let out = await fetchPlaces(q, near ?? defaultNear(), f, areasOnly);
  if (out.length === 0) out = await fetchPlaces(q, null, f, areasOnly);
  if (near) out = out.map((p) => ({ ...p, away: Math.round(haversineMiles(near, p)) })).sort((a, b) => (a.away ?? 0) - (b.away ?? 0));
  out = out.slice(0, 6);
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
