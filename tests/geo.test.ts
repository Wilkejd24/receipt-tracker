import { describe, expect, it, vi } from "vitest";
import { haversineMiles, milesFromMeters, photonLabel, routeMiles, searchPlaces, type PhotonProps } from "@/lib/geo";

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const feature = (properties: PhotonProps, lon: number, lat: number) => ({ type: "Feature", properties: { countrycode: "US", ...properties }, geometry: { type: "Point", coordinates: [lon, lat] } });
const fc = (features: unknown[]) => ({ type: "FeatureCollection", features });
const CHURCH = { lat: 41.6445, lon: -87.9328 };

describe("geo", () => {
  it("converts meters to miles, one decimal", () => {
    expect(milesFromMeters(1609.344)).toBe(1);
    expect(milesFromMeters(19_950)).toBe(12.4);
    expect(milesFromMeters(0)).toBe(0);
  });
  it("labels Photon places: name, street, city, state abbreviation, without repeating the name", () => {
    expect(photonLabel({ name: "Starbucks", housenumber: "1251", street: "State Street", city: "Lemont", county: "Cook County", state: "Illinois", postcode: "60439", countrycode: "US", osm_key: "amenity" }))
      .toBe("Starbucks, 1251 State Street, Lemont, IL");
    expect(photonLabel({ name: "State Street", city: "Lemont", state: "Illinois", countrycode: "US", osm_key: "highway", type: "street" })).toBe("State Street, Lemont, IL");
    expect(photonLabel({ name: "State Street", street: "State Street", city: "Lemont", state: "Illinois", countrycode: "US" })).toBe("State Street, Lemont, IL");
    expect(photonLabel({ name: "Lemont", city: "Lemont", state: "Illinois", countrycode: "US", osm_key: "place", type: "city" })).toBe("Lemont, IL");
    expect(photonLabel({ name: "Peoria", county: "Peoria", state: "Illinois", countrycode: "US", osm_key: "place", type: "city" })).toBe("Peoria, IL");
    expect(photonLabel({ name: "Illinois", state: "Illinois", countrycode: "US", osm_key: "place", type: "state" })).toBe("Illinois");
    expect(photonLabel({ housenumber: "13400", street: "Bell Road", city: "Lemont", state: "Illinois", countrycode: "US" })).toBe("13400 Bell Road, Lemont, IL");
    expect(photonLabel({ name: "CN Tower", street: "Front Street West", city: "Toronto", state: "Ontario", countrycode: "CA" })).toBe("CN Tower, Front Street West, Toronto, Ontario");
  });

  it("searches near the person inside a ~30-mile box, nearest first, with a User-Agent (R1)", async () => {
    const calls: { url: string; ua: string }[] = [];
    const f = ((u: string, init: RequestInit) => {
      calls.push({ url: u, ua: (init.headers as Record<string, string>)["User-Agent"] });
      return json(fc([
        feature({ name: "Starbucks", housenumber: "288", street: "Orland Square Drive", city: "Orland Park", state: "Illinois" }, -87.8510, 41.6210),
        feature({ name: "Starbucks", housenumber: "1251", street: "State Street", city: "Lemont", state: "Illinois" }, -87.9990, 41.6700),
        feature({ name: "Starbucks", housenumber: "14118", street: "South Bell Road", city: "Homer Glen", state: "Illinois" }, -87.9330, 41.6300),
        feature({ name: "Starbuks", city: "Toronto", state: "Ontario", countrycode: "CA" }, -79.38, 43.65),
        { type: "Feature", properties: { name: "Broken" }, geometry: { type: "Point" } },
        ...Array.from({ length: 6 }, (_, i) => feature({ name: "Starbucks", city: "Joliet", state: "Illinois" }, -88.08 - i * 0.01, 41.52)),
      ]));
    }) as unknown as typeof fetch;
    const r = await searchPlaces("starbuks", f, CHURCH);
    expect(calls).toHaveLength(1);
    const u = new URL(calls[0].url);
    expect(u.origin).toBe("https://photon.komoot.io");
    expect(u.pathname).toBe("/api");
    expect(u.searchParams.get("q")).toBe("starbuks");
    expect(u.searchParams.get("limit")).toBe("15");
    expect(u.searchParams.get("lang")).toBe("en");
    expect(u.searchParams.get("lat")).toBe("41.6445");
    expect(u.searchParams.get("lon")).toBe("-87.9328");
    const [minLon, minLat, maxLon, maxLat] = u.searchParams.get("bbox")!.split(",").map(Number);
    expect(maxLat - minLat).toBeCloseTo(0.9, 3);
    expect(maxLon - minLon).toBeCloseTo(0.9 / Math.cos((41.6445 * Math.PI) / 180), 3);
    expect(Math.round(haversineMiles(CHURCH, { lat: maxLat, lon: CHURCH.lon }))).toBe(31);
    expect(Math.round(haversineMiles(CHURCH, { lat: CHURCH.lat, lon: maxLon }))).toBeGreaterThanOrEqual(30);
    expect(calls[0].ua).toMatch(/ReceiptsMileageTracker/);
    expect(r).toHaveLength(6);
    expect(r[0]).toEqual({ label: "Starbucks, 14118 South Bell Road, Homer Glen, IL", lat: 41.63, lon: -87.933, away: 1 });
    expect(r[1].label).toBe("Starbucks, 1251 State Street, Lemont, IL");
    expect(r.every((p) => typeof p.away === "number")).toBe(true);
    expect(r.map((p) => p.away)).toEqual([...r.map((p) => p.away!)].sort((a, b) => a - b));
    expect(r.some((p) => p.label.includes("Toronto"))).toBe(false); // outside GEO_COUNTRIES
  });

  it("searches everywhere, unbiased, only when the box has nothing, and sorts by distance (R2)", async () => {
    const urls: string[] = [];
    const f = ((u: string) => {
      urls.push(u);
      return json(fc(u.includes("bbox=") ? [] : [
        feature({ name: "Indiana Convention Center", housenumber: "100", street: "South Capitol Avenue", city: "Indianapolis", state: "Indiana" }, -86.16, 39.765),
        feature({ name: "Convention Centre", city: "Indianapolis", state: "Indiana", countrycode: "GB" }, -1.0, 52.0),
        feature({ name: "Indianapolis Convention Center Annex", city: "Indianapolis", state: "Indiana" }, -86.10, 40.5),
      ]));
    }) as unknown as typeof fetch;
    const r = await searchPlaces("Indianapolis Convention Center", f, CHURCH);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toMatch(/bbox=/);
    expect(urls[1]).not.toMatch(/bbox=|[?&]lat=|[?&]lon=/);
    expect(r.map((p) => p.label)).toEqual(["Indianapolis Convention Center Annex, Indianapolis, IN", "Indiana Convention Center, 100 South Capitol Avenue, Indianapolis, IN"]);
    expect(r[1].away).toBeGreaterThan(r[0].away!);
  });

  it("without a location, boxes the default center, then falls back, and adds no distance (R3)", async () => {
    const urls: string[] = [];
    const f = ((u: string) => {
      urls.push(u);
      return json(fc(u.includes("bbox=") ? [] : [
        feature({ name: "Peoria", county: "Peoria", state: "Illinois", osm_key: "place", type: "city" }, -89.589, 40.694),
        feature({ name: "Peoria", county: "Maricopa", state: "Arizona", osm_key: "place", type: "city" }, -112.24, 33.58),
      ]));
    }) as unknown as typeof fetch;
    const r = await searchPlaces("Peoria, IL", f);
    expect(urls).toHaveLength(2);
    const u = new URL(urls[0]);
    expect(u.searchParams.get("lat")).toBe("41.6445"); // the church, by default
    expect(u.searchParams.get("bbox")).toBeTruthy();
    expect(urls[1]).not.toMatch(/bbox=|[?&]lat=/);
    expect(r[0]).toEqual({ label: "Peoria, IL", lat: 40.694, lon: -89.589 });
    expect(r.every((p) => p.away === undefined)).toBe(true);
  });

  it("home-area lookups ask only for towns, cities and ZIP codes, so a nearby street can't answer them (R3)", async () => {
    const urls: string[] = [];
    // like the live server: a box around the church holds "South Peoria Street", but no place named Peoria
    const f = ((u: string) => {
      urls.push(u);
      const areas = u.includes("osm_tag=place");
      if (u.includes("bbox=")) return json(fc(areas ? [] : [feature({ name: "South Peoria Street", city: "Chicago", state: "Illinois", osm_key: "highway" }, -87.64, 41.66)]));
      return json(fc([feature({ name: "Peoria", state: "Illinois", osm_key: "place", type: "city" }, -89.589, 40.694)]));
    }) as unknown as typeof fetch;
    const r = await searchPlaces("Peoria IL home", f, undefined, { areasOnly: true });
    expect(urls).toHaveLength(2);
    expect(urls.every((u) => u.includes("osm_tag=place"))).toBe(true);
    expect(urls[0]).toMatch(/bbox=/);
    expect(r[0].label).toBe("Peoria, IL");
  });

  it("centers on GEO_DEFAULT_NEAR and limits to GEO_COUNTRIES when set", async () => {
    vi.stubEnv("GEO_DEFAULT_NEAR", "40.69, -89.59");
    vi.stubEnv("GEO_COUNTRIES", "us,ca");
    vi.stubEnv("PHOTON_URL", "https://photon.example.org/");
    try {
      const urls: string[] = [];
      const f = ((u: string) => { urls.push(u); return json(fc([feature({ name: "CN Tower", city: "Toronto", state: "Ontario", countrycode: "CA" }, -79.387, 43.642)])); }) as unknown as typeof fetch;
      const r = await searchPlaces("cn tower env", f);
      const u = new URL(urls[0]);
      expect(u.origin + u.pathname).toBe("https://photon.example.org/api");
      expect(u.searchParams.get("lat")).toBe("40.69");
      expect(u.searchParams.get("lon")).toBe("-89.59");
      expect(r.map((p) => p.label)).toEqual(["CN Tower, Toronto, Ontario"]);
    } finally { vi.unstubAllEnvs(); }
  });

  it("retries once when the server times out or is busy, then succeeds (R4)", async () => {
    for (const fail of [() => Promise.reject(new DOMException("timed out", "TimeoutError")), () => json({}, 503), () => json({}, 429), () => Promise.resolve(new Response("<html>busy</html>", { status: 200 }))]) {
      let calls = 0;
      const f = (() => { calls++; return calls === 1 ? fail() : json(fc([feature({ name: "Lemont High School", street: "Porter Street", city: "Lemont", state: "Illinois" }, -88.0, 41.67)])); }) as unknown as typeof fetch;
      const r = await searchPlaces(`lemont high ${calls}${Math.random()}`, f, CHURCH);
      expect(calls).toBe(2);
      expect(r[0].label).toBe("Lemont High School, Porter Street, Lemont, IL");
    }
  });

  it("gives up after two failed attempts and does not retry a 4xx (R5)", async () => {
    let calls = 0;
    const down = (() => { calls++; return json({}, 502); }) as unknown as typeof fetch;
    await expect(searchPlaces("server down", down, CHURCH)).rejects.toThrow(/failed/);
    expect(calls).toBe(2);
    calls = 0;
    const offline = (() => { calls++; return Promise.reject(new TypeError("fetch failed")); }) as unknown as typeof fetch;
    await expect(searchPlaces("offline place", offline)).rejects.toThrow();
    expect(calls).toBe(2);
    calls = 0;
    const bad = (() => { calls++; return json({}, 400); }) as unknown as typeof fetch;
    await expect(searchPlaces("bad request", bad)).rejects.toThrow(/400/);
    expect(calls).toBe(1);
  });

  it("skips short queries and serves repeats from the cache (R6)", async () => {
    let calls = 0;
    const f = (() => { calls++; return json(fc([feature({ name: "Jewel-Osco", street: "Bell Road", city: "Homer Glen", state: "Illinois" }, -87.94, 41.6)])); }) as unknown as typeof fetch;
    expect(await searchPlaces("ab", f)).toEqual([]);
    expect(await searchPlaces("  ab  ", f, CHURCH)).toEqual([]);
    expect(calls).toBe(0);
    const first = await searchPlaces("Jewel Osco", f, CHURCH);
    expect(await searchPlaces("  jewel   OSCO ", f, CHURCH)).toEqual(first);
    expect(calls).toBe(1);
  });

  it("never calls Nominatim to search", async () => {
    const urls: string[] = [];
    const f = ((u: string) => { urls.push(u); return json(fc([])); }) as unknown as typeof fetch;
    await searchPlaces("nothing anywhere", f, CHURCH);
    expect(urls).toHaveLength(2);
    expect(urls.every((u) => u.startsWith("https://photon.komoot.io/api?"))).toBe(true);
  });

  it("measures straight-line distance", () => {
    expect(Math.round(haversineMiles({ lat: 40.7128, lon: -74.006 }, { lat: 41.8781, lon: -87.6298 }))).toBe(711); // New York to Chicago
  });
  it("routes between two points and handles no route / service errors", async () => {
    const ok = ((u: string) => { expect(u).toMatch(/driving\/-89\.59,40\.69;-89\.6,40\.7\?/); return json({ code: "Ok", routes: [{ distance: 19_950 }] }); }) as unknown as typeof fetch;
    expect(await routeMiles({ lat: 40.69, lon: -89.59 }, { lat: 40.7, lon: -89.6 }, ok)).toEqual({ miles: 12.4 });
    const none = (() => json({ code: "NoRoute", routes: [] })) as unknown as typeof fetch;
    expect(await routeMiles({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, none)).toHaveProperty("error");
    const down = (() => json({}, 500)) as unknown as typeof fetch;
    expect(await routeMiles({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, down)).toHaveProperty("error");
  });
});
