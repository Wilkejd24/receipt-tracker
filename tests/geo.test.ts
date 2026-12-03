import { describe, expect, it } from "vitest";
import { haversineMiles, labelFor, milesFromMeters, routeMiles, searchPlaces, shortLabel } from "@/lib/geo";

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

describe("geo", () => {
  it("converts meters to miles, one decimal", () => {
    expect(milesFromMeters(1609.344)).toBe(1);
    expect(milesFromMeters(19_950)).toBe(12.4);
    expect(milesFromMeters(0)).toBe(0);
  });
  it("shortens long OpenStreetMap labels", () => {
    expect(shortLabel("Wrigley Field, 1060, West Addison Street, Lake View, Chicago, Cook County, Illinois, 60613, United States"))
      .toBe("Wrigley Field, 1060 West Addison Street, Lake View, Chicago, Illinois");
    expect(shortLabel("First Church, Main Street, Springfield, Illinois, United States")).toBe("First Church, Main Street, Springfield, Illinois");
  });
  it("builds short labels from the structured address: name, street, city, state", () => {
    expect(labelFor({ display_name: "x", name: "Panera Bread", address: { house_number: "1101", road: "South Canal Street", neighbourhood: "Near West Side", city: "Chicago", county: "Cook County", state: "Illinois", "ISO3166-2-lvl4": "US-IL", postcode: "60607" } }))
      .toBe("Panera Bread, 1101 South Canal Street, Chicago, IL");
    expect(labelFor({ display_name: "x", name: "South Canal Street", address: { house_number: "1101", road: "South Canal Street", town: "Peoria", state: "Illinois" } }))
      .toBe("1101 South Canal Street, Peoria, Illinois"); // a plain street address: no repeated name
    expect(labelFor({ display_name: "Zion Church, Oak Street, Peoria, Illinois, United States" })).toBe("Zion Church, Oak Street, Peoria, Illinois");
  });
  it("searches places, sends a User-Agent, skips short or junk queries, and caches", async () => {
    let calls = 0; let ua = ""; let url = "";
    const f = ((u: string, init: RequestInit) => { calls++; url = u; ua = (init.headers as Record<string, string>)["User-Agent"]; return json([{ display_name: "Zion Church, Oak Street, Peoria, Illinois, United States", lat: "40.69", lon: "-89.59" }, { display_name: "bad", lat: "x", lon: "y" }]); }) as unknown as typeof fetch;
    expect(await searchPlaces("ab", f)).toEqual([]);
    expect(calls).toBe(0);
    const r = await searchPlaces("Zion Church Peoria", f);
    expect(r).toEqual([{ label: "Zion Church, Oak Street, Peoria, Illinois", lat: 40.69, lon: -89.59 }]);
    expect(ua).toMatch(/ReceiptsMileageTracker/);
    expect(url).toMatch(/countrycodes=us/);
    await searchPlaces("zion church peoria", f); // same query, different case: cached
    expect(calls).toBe(1);
  });
  it("favors places near the searcher, nearest first, and widens only when nothing is local", async () => {
    const urls: string[] = [];
    const peoria = [{ display_name: "Panera Bread, War Memorial Drive, Peoria, Illinois", lat: "40.75", lon: "-89.62" }, { display_name: "Panera Bread, Main Street, Peoria, Illinois", lat: "40.69", lon: "-89.59" }];
    const f = ((u: string) => { urls.push(u); return json(u.includes("bounded=1") ? peoria : [{ display_name: "Panera Bread, Broadway, New York", lat: "40.78", lon: "-73.97" }]); }) as unknown as typeof fetch;
    const here = { lat: 40.7, lon: -89.6 };
    const r = await searchPlaces("Panera Bread", f, here);
    expect(urls).toHaveLength(1); // found in the closest ring, so it never widened
    expect(urls[0]).toMatch(/viewbox=.*&bounded=1/);
    expect(urls[0]).toMatch(/limit=40/);
    expect(r.map((p) => p.label)).toEqual(["Panera Bread, Main Street, Peoria, Illinois", "Panera Bread, War Memorial Drive, Peoria, Illinois"]);
    expect(r[0].away).toBe(1);
    // nothing in the near ring -> widens to the next ring, and only then the whole country
    const rings: string[] = [];
    const wide = ((u: string) => { rings.push(u); return json(rings.length === 2 ? peoria : []); }) as unknown as typeof fetch;
    const mid = await searchPlaces("Panera Bread wide", wide, here);
    expect(rings).toHaveLength(2);
    expect(mid).toHaveLength(2);
    // nothing nearby at all -> falls back to the whole country
    const none = ((u: string) => json(u.includes("bounded=1") ? [] : [{ display_name: "Rare Place, Austin, Texas", lat: "30.27", lon: "-97.74" }])) as unknown as typeof fetch;
    const far = await searchPlaces("Rare Place", none, here);
    expect(far).toHaveLength(1);
    expect(far[0].away).toBeGreaterThan(800);
  }, 15_000);
  it("measures straight-line distance", () => {
    expect(Math.round(haversineMiles({ lat: 40.7128, lon: -74.006 }, { lat: 41.8781, lon: -87.6298 }))).toBe(711); // New York to Chicago
  });
  it("reports a failing search service", async () => {
    const f = (() => json({}, 503)) as unknown as typeof fetch;
    await expect(searchPlaces("some failing place", f)).rejects.toThrow(/failed/);
  }, 10_000);
  it("routes between two points and handles no route / service errors", async () => {
    const ok = ((u: string) => { expect(u).toMatch(/driving\/-89\.59,40\.69;-89\.6,40\.7\?/); return json({ code: "Ok", routes: [{ distance: 19_950 }] }); }) as unknown as typeof fetch;
    expect(await routeMiles({ lat: 40.69, lon: -89.59 }, { lat: 40.7, lon: -89.6 }, ok)).toEqual({ miles: 12.4 });
    const none = (() => json({ code: "NoRoute", routes: [] })) as unknown as typeof fetch;
    expect(await routeMiles({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, none)).toHaveProperty("error");
    const down = (() => json({}, 500)) as unknown as typeof fetch;
    expect(await routeMiles({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, down)).toHaveProperty("error");
  });
});
