import { describe, expect, it } from "vitest";
import { milesFromMeters, routeMiles, searchPlaces, shortLabel } from "@/lib/geo";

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
