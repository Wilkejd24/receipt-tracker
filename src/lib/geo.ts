/**
 * Place search and driving distance for the mileage screen, using free OpenStreetMap-based services:
 * Photon (photon.komoot.io) finds places as people type and names the spot a person is at, and OSRM
 * routes. Point them at your own servers with PHOTON_URL / OSRM_URL. One Photon request per search,
 * biased toward a centre (the person, else their home, else the church, else GEO_DEFAULT_NEAR); the
 * server keeps only GEO_COUNTRIES, sorts nearest first and marks results past 45 miles as `far`.
 * No retry and no second provider: a 4 s timeout gives the search-down error and the next keystroke
 * pause retries. Results are cached for an hour; every call sends a clear User-Agent. Browsers never
 * call these services directly, and nothing is sent unless someone uses the feature.
 */
export interface Place {
  /** Full label kept for reports: "Panera Bread, 4125 N Sterling Ave, Peoria, IL". */
  label: string;
  /** Short name shown in the UI: "Panera Bread" (the street address when the place has no name). */
  name: string;
  /** Street and city under the name: "4125 N Sterling Ave, Peoria". */
  address: string;
  lat: number; lon: number;
  /** Straight-line miles from the search centre, one decimal. */
  away?: number;
  /** More than FAR_MILES from the search centre: listed under "Farther away". */
  far?: boolean;
  /** "address" for a house number, a named place or a street; "area" for a city, ZIP or larger (TD-4). */
  precision?: "address" | "area";
}
export interface Near { lat: number; lon: number }
type Fetch = typeof fetch;

const UA = "ReceiptsMileageTracker/1.0 (self-hosted expense app)";
const photon = () => (process.env.PHOTON_URL || "https://photon.komoot.io").replace(/\/+$/, "");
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

/** "IL" for Illinois in the US; other states and countries keep their name. */
function stateShort(p: PhotonProps): string {
  if (!p.state) return "";
  return ((p.countrycode ?? "US").toUpperCase() === "US" ? STATES[p.state] : undefined) ?? p.state;
}

/**
 * Splits a Photon place into the short name the UI shows and the street-and-city line under it:
 * name "Panera Bread", address "496 West Washington Street, East Peoria". A place with no name uses its
 * street address as the name, and the city as the address.
 */
export function photonParts(p: PhotonProps): { name: string; address: string } {
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const city = p.city || p.locality || p.district || "";
  const name = p.name?.trim() || street || city || p.state || "";
  const rest: string[] = [];
  for (const part of [street, city]) {
    if (part && part.toLowerCase() !== name.toLowerCase() && !rest.some((x) => x.toLowerCase() === part.toLowerCase())) rest.push(part);
  }
  const st = stateShort(p);
  if (rest.length === 0 && st && st.toLowerCase() !== name.toLowerCase()) rest.push(st);
  return { name, address: rest.join(", ") };
}

const AREA_TYPES = new Set(["city", "district", "locality", "county", "state", "country", "postcode"]);
/**
 * How precise a Photon place is when saved as Home (owner decision, 2026-12-11): a house number, a named
 * place or a street with no house number is an "address"; a city, ZIP or larger area (`osm_key` place or
 * boundary, or an area `type`) is an "area". Only an "address" home becomes the saved place Home.
 */
export function photonPrecision(p: PhotonProps): "address" | "area" {
  if (p.housenumber) return "address";
  if (["place", "boundary"].includes(p.osm_key ?? "") || AREA_TYPES.has(p.type ?? "")) return "area";
  return "address"; // named place, or a street with no house number
}

/** Straight-line miles between two points. */
export function haversineMiles(a: Near, b: Near): number {
  const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const TIMEOUT_MS = 4000;
/** Results farther than this from the search centre are listed under "Farther away". */
export const FAR_MILES = 45;
/** Here takes a saved place's name when it is within this many miles of it. */
export const SAVED_NEAR_MILES = 0.1;
/** Here uses a business name from reverse lookup only when the business is this close. */
export const BUSINESS_NEAR_MILES = 30 / 1609.344;

interface Feature { geometry?: { coordinates?: unknown }; properties?: PhotonProps }

/**
 * One Photon request with a hard 4 s limit, no retry. Throws on a timeout, network error, non-2xx
 * reply or unreadable body, so the route can answer with the search-down error.
 */
async function photonGet(url: string, f: Fetch): Promise<Feature[]> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { ctrl.abort(); reject(new Error("Place search timed out")); }, TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      (async () => {
        const res = await f(url, { headers: { "User-Agent": UA, "Accept-Language": "en" }, signal: ctrl.signal });
        if (!res.ok) {
          await res.body?.cancel().catch(() => {});
          throw new Error(`Place search failed (${res.status})`);
        }
        const d = (await res.json()) as { features?: Feature[] };
        return Array.isArray(d?.features) ? d.features : [];
      })(),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

interface Hit { lat: number; lon: number; props: PhotonProps }
function points(features: Feature[]): Hit[] {
  return features.flatMap((feat) => {
    const c = feat.geometry?.coordinates;
    const lon = Array.isArray(c) ? Number(c[0]) : NaN, lat = Array.isArray(c) ? Number(c[1]) : NaN;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    return [{ lat, lon, props: feat.properties ?? {} }];
  });
}

const cache = new Map<string, { at: number; v: Place[] }>();
const CACHE_MS = 3_600_000;
const remember = <V>(m: Map<string, { at: number; v: V }>, key: string, v: V) => {
  if (m.size > 300) m.clear();
  m.set(key, { at: Date.now(), v });
};

/**
 * Finds places by name or address. One Photon request, biased toward `near` (else GEO_DEFAULT_NEAR) with
 * `lat`/`lon` and no bounding box. Keeps only GEO_COUNTRIES, adds `away` (miles from the centre), sorts
 * nearest first and marks results beyond 45 miles `far`. Throws when Photon fails or takes over 4 s.
 * With `areasOnly`, only towns, cities, neighborhoods and ZIP codes match, in Photon's order (the
 * Settings "home area" takes the best match, not the nearest).
 */
export async function searchPlaces(query: string, f: Fetch = fetch, near?: Near, opts: { areasOnly?: boolean } = {}): Promise<Place[]> {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length < 2) return [];
  const areasOnly = opts.areasOnly === true;
  const centre = near ?? defaultNear();
  const key = `${q.toLowerCase()}|${centre.lat.toFixed(2)},${centre.lon.toFixed(2)}|${areasOnly ? "areas" : ""}`;
  const hit = cache.get(key);
  let found: Place[];
  if (hit && Date.now() - hit.at < CACHE_MS) found = hit.v;
  else {
    const url = `${photon()}/api?q=${encodeURIComponent(q)}&lat=${centre.lat}&lon=${centre.lon}&limit=15&lang=en${areasOnly ? "&osm_tag=place" : ""}`;
    const allowed = countries();
    found = points(await photonGet(url, f)).flatMap(({ lat, lon, props }) => {
      if (allowed.length > 0 && !allowed.includes((props.countrycode ?? "").toUpperCase())) return [];
      const label = photonLabel(props);
      return label ? [{ label, ...photonParts(props), lat, lon, precision: areasOnly ? "area" as const : photonPrecision(props) }] : [];
    });
    remember(cache, key, found);
  }
  const out = found.map((p) => {
    const away = Math.round(haversineMiles(centre, p) * 10) / 10;
    return { ...p, away, far: away > FAR_MILES };
  });
  if (!areasOnly) out.sort((a, b) => a.away - b.away);
  return out.slice(0, 10);
}

// --- per-person search cap (TD-7): protects the public Photon server from a runaway client ---
export const SEARCH_CAP = 60;
const SEARCH_WINDOW_MS = 60_000;
const searches = new Map<string, number[]>();
/** Counts one search for this person. False when they already made 60 in the last minute. Resets on restart. */
export function takeSearch(userId: string, now = Date.now()): boolean {
  const recent = (searches.get(userId) ?? []).filter((t) => now - t < SEARCH_WINDOW_MS);
  if (recent.length >= SEARCH_CAP) { searches.set(userId, recent); return false; }
  recent.push(now);
  searches.set(userId, recent);
  return true;
}

// --- reverse lookups: what is at a point ---
const reverseCache = new Map<string, { at: number; v: Hit[] }>();
async function reverseHits(point: Near, f: Fetch): Promise<Hit[]> {
  const key = `${point.lat.toFixed(4)},${point.lon.toFixed(4)}`;
  const hit = reverseCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.v;
  const v = points(await photonGet(`${photon()}/reverse?lat=${point.lat}&lon=${point.lon}&limit=10&lang=en`, f));
  remember(reverseCache, key, v);
  return v;
}

function areaOf(hits: Hit[]): string {
  for (const { props: p } of hits) {
    const city = p.city || p.locality || p.district || (p.osm_key === "place" ? p.name ?? "" : "") || p.county || "";
    if (city) return [city, stateShort(p)].filter(Boolean).join(", ");
  }
  return "";
}

/** "Peoria, IL" for a point: the search-centre line. Empty when Photon fails or knows nothing there. */
export async function reverseArea(point: Near, f: Fetch = fetch): Promise<string> {
  try { return areaOf(await reverseHits(point, f)); } catch { return ""; }
}

export type SavedKind = "church" | "home";
export interface SavedPlace { kind: SavedKind; lat: number; lon: number }
export interface HereLabel {
  /** Stored as the trip end: "Church", "Home", "St. Mary’s Hospital, 530 NE Glen Oak Ave, Peoria, IL" or "300 Hamilton Blvd, Peoria, IL". Empty when unknown. */
  label: string;
  /** Shown after "Here ·": "Church", "St. Mary’s Hospital", "300 Hamilton Blvd". */
  name: string;
  saved: SavedKind | null;
  /** "Peoria, IL", for the search-centre line. */
  area: string;
}
const SAVED_LABEL: Record<SavedKind, string> = { church: "Church", home: "Home" };

/**
 * Names the place a person is at (TD-8). Within 0.1 mi of a saved place, that place ("Church").
 * Otherwise the street address from reverse lookup, never a business name unless the business is
 * within 30 m. When reverse lookup fails or finds nothing, the label is empty.
 */
export async function reverseHere(point: Near, saved: SavedPlace[], f: Fetch = fetch): Promise<HereLabel> {
  const close = saved
    .map((s) => ({ s, d: haversineMiles(point, s) }))
    .filter((x) => x.d <= SAVED_NEAR_MILES)
    .sort((a, b) => a.d - b.d)[0];
  let hits: Hit[] = [];
  try { hits = await reverseHits(point, f); } catch { hits = []; }
  const area = areaOf(hits);
  if (close) return { label: SAVED_LABEL[close.s.kind], name: SAVED_LABEL[close.s.kind], saved: close.s.kind, area };

  const isBusiness = (p: PhotonProps) => !!p.name && p.osm_key !== "highway" && p.osm_key !== "place" && p.osm_key !== "boundary";
  // nearest first, whatever order the server gave
  const byDistance = [...hits].sort((a, b) => haversineMiles(point, a) - haversineMiles(point, b));
  const business = byDistance.find((h) => isBusiness(h.props) && haversineMiles(point, h) <= BUSINESS_NEAR_MILES);
  if (business) {
    const { name } = photonParts(business.props);
    return { label: photonLabel(business.props), name, saved: null, area };
  }
  const addr = byDistance.find((h) => h.props.housenumber && h.props.street) ?? byDistance.find((h) => h.props.street) ?? byDistance.find((h) => h.props.osm_key === "highway" && h.props.name);
  if (addr) {
    const p = addr.props;
    const street = p.street ? [p.housenumber, p.street].filter(Boolean).join(" ") : p.name ?? "";
    const label = photonLabel({ ...p, name: undefined, housenumber: undefined, street });
    return { label, name: street, saved: null, area };
  }
  return { label: "", name: "", saved: null, area };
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
