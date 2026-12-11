import { describe, expect, it, vi } from "vitest";
import { SEARCH_CAP, haversineMiles, milesFromMeters, photonLabel, photonParts, photonPrecision, reverseArea, reverseHere, routeMiles, searchPlaces, takeSearch, type PhotonProps } from "@/lib/geo";

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const feature = (properties: PhotonProps, lon: number, lat: number) => ({ type: "Feature", properties: { countrycode: "US", ...properties }, geometry: { type: "Point", coordinates: [lon, lat] } });
const fc = (features: unknown[]) => ({ type: "FeatureCollection", features });
const CHURCH = { lat: 41.6445, lon: -87.9328 };
const PEORIA = { lat: 40.6936, lon: -89.589 };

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

  it("splits a place into the name the UI shows and its street and city (SM-10c)", () => {
    expect(photonParts({ name: "Panera Bread", housenumber: "496", street: "West Washington Street", city: "East Peoria", state: "Illinois", countrycode: "US" }))
      .toEqual({ name: "Panera Bread", address: "496 West Washington Street, East Peoria" });
    // no name: the street address is the name
    expect(photonParts({ housenumber: "300", street: "Hamilton Boulevard", city: "Peoria", state: "Illinois", countrycode: "US" }))
      .toEqual({ name: "300 Hamilton Boulevard", address: "Peoria" });
    // a town: the state goes under it
    expect(photonParts({ name: "Peoria", city: "Peoria", state: "Illinois", countrycode: "US", osm_key: "place" })).toEqual({ name: "Peoria", address: "IL" });
  });

  it("makes one Photon request biased to the centre, with no box and a User-Agent (TD-6)", async () => {
    const calls: { url: string; ua: string }[] = [];
    const f = ((u: string, init: RequestInit) => {
      calls.push({ url: u, ua: (init.headers as Record<string, string>)["User-Agent"] });
      return json(fc([feature({ name: "Panera Bread", housenumber: "4125", street: "North Sterling Avenue", city: "Peoria", state: "Illinois" }, -89.6457, 40.7417)]));
    }) as unknown as typeof fetch;
    const r = await searchPlaces("Pane", f, PEORIA);
    expect(calls).toHaveLength(1);
    const u = new URL(calls[0].url);
    expect(u.origin + u.pathname).toBe("https://photon.komoot.io/api");
    expect(u.searchParams.get("q")).toBe("Pane");
    expect(u.searchParams.get("lat")).toBe(String(PEORIA.lat));
    expect(u.searchParams.get("lon")).toBe(String(PEORIA.lon));
    expect(u.searchParams.get("limit")).toBe("15");
    expect(u.searchParams.get("lang")).toBe("en");
    expect(u.searchParams.has("bbox")).toBe(false);
    expect(calls[0].ua).toMatch(/ReceiptsMileageTracker/);
    expect(r[0]).toMatchObject({ label: "Panera Bread, 4125 North Sterling Avenue, Peoria, IL", name: "Panera Bread", address: "4125 North Sterling Avenue, Peoria", far: false });
    expect(r[0].away).toBeCloseTo(4.1, 0);
  });

  it("keeps only GEO_COUNTRIES, with the distance from the centre (SM-10a)", async () => {
    const f = (() => json(fc([
      feature({ name: "Panera", state: "Maharashtra", countrycode: "IN", osm_key: "place", type: "village" }, 74.0, 18.5),
      feature({ name: "Panera", state: "Lombardy", countrycode: "IT", osm_key: "place", type: "village" }, 9.6, 45.6),
      feature({ name: "Panera Bread", housenumber: "496", street: "West Washington Street", city: "East Peoria", state: "Illinois" }, -89.5567, 40.6720),
      { type: "Feature", properties: { name: "Broken", countrycode: "US" }, geometry: { type: "Point" } },
    ]))) as unknown as typeof fetch;
    const r = await searchPlaces("Panera", f, PEORIA);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ name: "Panera Bread", address: "496 West Washington Street, East Peoria", far: false });
    expect(typeof r[0].away).toBe("number");
    expect(r[0].away).toBeLessThan(5);
  });

  it("sorts nearest first and marks results past 45 miles as far (SM-10b)", async () => {
    const f = (() => json(fc([
      feature({ name: "Costco", city: "Chicago", state: "Illinois" }, -87.65, 41.88), // about 120 mi
      feature({ name: "Costco", city: "Peoria", state: "Illinois" }, -89.55, 40.73), // about 3 mi
    ]))) as unknown as typeof fetch;
    const r = await searchPlaces("Costco far test", f, PEORIA);
    expect(r.map((p) => p.address)).toEqual(["Peoria", "Chicago"]);
    expect(r[0].away).toBeLessThan(5);
    expect(r[0].far).toBe(false);
    expect(r[1].away).toBeGreaterThan(100);
    expect(r[1].far).toBe(true);
  });

  it("without a centre, biases to GEO_DEFAULT_NEAR, and reads PHOTON_URL and GEO_COUNTRIES", async () => {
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
      expect(r[0].far).toBe(true);
    } finally { vi.unstubAllEnvs(); }
  });

  it("home-area lookups ask only for towns, cities and ZIP codes, and keep Photon's order", async () => {
    const urls: string[] = [];
    const f = ((u: string) => {
      urls.push(u);
      return json(fc([
        feature({ name: "Peoria", state: "Illinois", osm_key: "place", type: "city" }, -89.589, 40.694),
        feature({ name: "Peoria Heights", state: "Illinois", osm_key: "place", type: "town" }, -89.573, 40.747),
      ]));
    }) as unknown as typeof fetch;
    const r = await searchPlaces("Peoria IL home", f, { lat: 40.75, lon: -89.57 }, { areasOnly: true });
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("osm_tag=place");
    expect(r[0].label).toBe("Peoria, IL");
  });

  it("decides precision for a saved Home from Photon's house number, osm_key and type (SM-4h)", () => {
    expect(photonPrecision({ housenumber: "12", street: "Elm Street", city: "Peoria", osm_key: "building", type: "house" })).toBe("address");
    expect(photonPrecision({ name: "Riverside Apartments", street: "Main Street", city: "Peoria", osm_key: "building", type: "house" })).toBe("address");
    expect(photonPrecision({ name: "St. Mary’s Hospital", city: "Peoria", osm_key: "amenity", type: "house" })).toBe("address");
    expect(photonPrecision({ name: "Elm Street", city: "Peoria", osm_key: "highway", type: "street" })).toBe("address");
    expect(photonPrecision({ name: "Peoria", state: "Illinois", osm_key: "place", type: "city" })).toBe("area");
    expect(photonPrecision({ name: "61614", osm_key: "place", type: "other" })).toBe("area");
    expect(photonPrecision({ name: "61614", osm_key: "boundary", type: "other" })).toBe("area");
    expect(photonPrecision({ name: "Peoria County", osm_key: "boundary", type: "county" })).toBe("area");
    expect(photonPrecision({ name: "Illinois", osm_key: "place", type: "state" })).toBe("area");
    expect(photonPrecision({ name: "West Bluff", osm_key: "landuse", type: "district" })).toBe("area");
  });

  it("puts the precision on each result, and every areasOnly result is an area (SM-4h)", async () => {
    const f = (() => json(fc([
      feature({ housenumber: "12", street: "Elm Street", city: "Peoria", state: "Illinois", osm_key: "building", type: "house" }, -89.6, 40.75),
      feature({ name: "Peoria", state: "Illinois", osm_key: "place", type: "city" }, -89.589, 40.694),
      feature({ name: "Elm Street", city: "Peoria", state: "Illinois", osm_key: "highway", type: "street" }, -89.61, 40.76),
    ]))) as unknown as typeof fetch;
    const r = await searchPlaces("precision elm", f, { lat: 40.75, lon: -89.6 });
    expect(Object.fromEntries(r.map((p) => [p.label, p.precision]))).toEqual({ "12 Elm Street, Peoria, IL": "address", "Peoria, IL": "area", "Elm Street, Peoria, IL": "address" });
    const areas = await searchPlaces("precision elm", f, { lat: 40.75, lon: -89.6 }, { areasOnly: true });
    expect(areas.every((p) => p.precision === "area")).toBe(true);
  });

  it("fails at once on an error reply, with no retry (TD-7)", async () => {
    for (const fail of [() => json({}, 503), () => json({}, 429), () => json({}, 400), () => Promise.reject(new TypeError("fetch failed")), () => Promise.resolve(new Response("<html>busy</html>", { status: 200 }))]) {
      let calls = 0;
      const f = (() => { calls++; return fail(); }) as unknown as typeof fetch;
      await expect(searchPlaces(`down ${Math.random()}`, f, PEORIA)).rejects.toThrow();
      expect(calls).toBe(1);
    }
  });

  it("gives up after 4 s when Photon never answers, after one request (SM-10d)", async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const never = (() => { calls++; return new Promise(() => {}); }) as unknown as typeof fetch;
      const p = searchPlaces("never answers", never, PEORIA);
      const done = vi.fn();
      p.catch(done);
      await vi.advanceTimersByTimeAsync(3900);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(done).toHaveBeenCalledTimes(1);
      await expect(p).rejects.toThrow(/timed out/);
      expect(calls).toBe(1);
    } finally { vi.useRealTimers(); }
  });

  it("needs 2 characters and serves repeats from the cache", async () => {
    let calls = 0;
    const f = (() => { calls++; return json(fc([feature({ name: "Jewel-Osco", street: "Bell Road", city: "Homer Glen", state: "Illinois" }, -87.94, 41.6)])); }) as unknown as typeof fetch;
    expect(await searchPlaces("a", f)).toEqual([]);
    expect(await searchPlaces("  b  ", f, CHURCH)).toEqual([]);
    expect(calls).toBe(0);
    const first = await searchPlaces("Jewel Osco", f, CHURCH);
    expect(await searchPlaces("  jewel   OSCO ", f, CHURCH)).toEqual(first);
    expect(calls).toBe(1);
    expect(await searchPlaces("je", f, CHURCH)).toHaveLength(1);
    expect(calls).toBe(2);
  });

  it("caps each person at 60 searches a minute (SM-10e)", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < SEARCH_CAP; i++) expect(takeSearch("cap-user", t0 + i)).toBe(true);
    expect(takeSearch("cap-user", t0 + 100)).toBe(false); // the 61st
    expect(takeSearch("someone-else", t0 + 100)).toBe(true);
    expect(takeSearch("cap-user", t0 + 60_000)).toBe(true); // the next minute works
  });

  describe("Here label (TD-8, SM-10f)", () => {
    const CH = { lat: 40.6936, lon: -89.589 };
    const church = { kind: "church" as const, ...CH };
    // About 200 m north-east of the point: a business. The point itself sits on an addressed building.
    const point = { lat: 40.7000, lon: -89.6000 };
    const reverse = (urls: string[] = []) => ((u: string) => {
      urls.push(u);
      return json(fc([
        feature({ name: "Law Office", housenumber: "401", street: "Main Street", city: "Peoria", state: "Illinois", osm_key: "office" }, -89.5985, 40.7012),
        feature({ housenumber: "300", street: "Hamilton Boulevard", city: "Peoria", state: "Illinois", osm_key: "building" }, -89.60001, 40.70001),
        feature({ name: "Hamilton Boulevard", city: "Peoria", state: "Illinois", osm_key: "highway" }, -89.6001, 40.7001),
      ]));
    }) as unknown as typeof fetch;

    it("names a saved place within 0.1 mi", async () => {
      const near = { lat: CH.lat + 0.0007, lon: CH.lon }; // about 0.05 mi
      expect(haversineMiles(near, CH)).toBeLessThan(0.1);
      const r = await reverseHere(near, [church], reverse());
      expect(r).toMatchObject({ label: "Church", name: "Church", saved: "church", area: "Peoria, IL" });
    });

    it("uses the street address, not a business 200 m away", async () => {
      const urls: string[] = [];
      const r = await reverseHere(point, [church], reverse(urls));
      expect(new URL(urls[0]).pathname).toBe("/reverse");
      expect(r).toEqual({ label: "300 Hamilton Boulevard, Peoria, IL", name: "300 Hamilton Boulevard", saved: null, area: "Peoria, IL" });
    });

    it("uses a business name only within 30 m", async () => {
      const f = (() => json(fc([
        feature({ name: "St. Mary’s Hospital", housenumber: "530", street: "Northeast Glen Oak Avenue", city: "Peoria", state: "Illinois", osm_key: "amenity" }, -89.58, 40.70011),
      ]))) as unknown as typeof fetch;
      const r = await reverseHere({ lat: 40.7, lon: -89.58 }, [], f);
      expect(r).toMatchObject({ name: "St. Mary’s Hospital", label: "St. Mary’s Hospital, 530 Northeast Glen Oak Avenue, Peoria, IL", saved: null });
    });

    it("gives an empty label when reverse lookup fails, but still finds a saved place", async () => {
      const down = (() => json({}, 500)) as unknown as typeof fetch;
      expect(await reverseHere({ lat: 10, lon: 10 }, [church], down)).toEqual({ label: "", name: "", saved: null, area: "" });
      expect((await reverseHere({ lat: CH.lat, lon: CH.lon + 0.0001 }, [church], down)).label).toBe("Church");
      expect(await reverseArea({ lat: 11, lon: 11 }, down)).toBe("");
    });

    it("names the search centre's town", async () => {
      expect(await reverseArea({ lat: 40.71, lon: -89.61 }, reverse())).toBe("Peoria, IL");
    });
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
