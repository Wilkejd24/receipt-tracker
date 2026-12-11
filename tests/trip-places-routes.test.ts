import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Who is signed in, per test.
let me = "a";
vi.mock("@/lib/api", () => ({ currentUserId: async () => me, denyUnlessAdmin: async () => null }));

const nextReq = async (url: string) => {
  const { NextRequest } = await import("next/server");
  return new NextRequest(`http://x${url}`);
};
const photon = (features: unknown[]) => new Response(JSON.stringify({ type: "FeatureCollection", features }), { status: 200, headers: { "content-type": "application/json" } });
const CHURCH = { lat: 40.6936, lon: -89.589 };

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-places-"));
  const { getDb } = await import("@/db");
  const { organizations, settings, users } = await import("@/db/schema");
  const db = getDb();
  db.insert(organizations).values({ id: "default-org", name: "CCC" }).onConflictDoNothing().run();
  db.update(organizations).set({ churchLabel: "1200 W Main St, Peoria, IL", churchLat: CHURCH.lat, churchLon: CHURCH.lon }).run();
  db.insert(organizations).values({ id: "other-org", name: "Other" }).run();
  db.insert(users).values([
    { id: "a", orgId: "default-org", email: "a@x.org", role: "user" },
    { id: "b", orgId: "default-org", email: "b@x.org", role: "user" },
    { id: "c", orgId: "other-org", email: "c@x.org", role: "user" },
  ]).run();
  db.insert(settings).values([
    { userId: "a", homeLabel: "12 Elm Street, Peoria, IL", homeLat: 40.75, homeLon: -89.6, homePrecision: "address" },
    { userId: "b", homeLabel: "Peoria, IL", homeLat: 40.69, homeLon: -89.59 },
  ]).run();
});
afterEach(() => { vi.unstubAllGlobals(); me = "a"; });

describe("GET /api/settings (TD-2, TD-4, INV-2)", () => {
  it("gives every member the church and each person only their own home", async () => {
    const { GET } = await import("@/app/api/settings/route");
    const read = async (who: string) => { me = who; return (await GET()).json(); };
    const a = await read("a"), b = await read("b"), c = await read("c");
    expect(a.church).toEqual({ label: "1200 W Main St, Peoria, IL", ...CHURCH });
    expect(b.church).toEqual(a.church);
    expect(c.church).toBeNull(); // another organization
    expect(a.settings).toMatchObject({ homeLabel: "12 Elm Street, Peoria, IL", homePrecision: "address" });
    expect(b.settings).toMatchObject({ homeLabel: "Peoria, IL", homePrecision: null });
    expect(JSON.stringify(b)).not.toContain("Elm");
    expect(JSON.stringify(c)).not.toContain("Elm");
    expect(a.settings).not.toHaveProperty("shareKeyHash");
  });
});

describe("GET /api/geo/search", () => {
  it("centres on the device, else home, else church", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string) => { urls.push(u); return photon([]); }));
    const { GET } = await import("@/app/api/geo/search/route");
    me = "a";
    expect((await (await GET(await nextReq("/api/geo/search?q=costco1&near=40.1,-89.1"))).json()).source).toBe("device");
    expect((await (await GET(await nextReq("/api/geo/search?q=costco2"))).json()).source).toBe("home");
    me = "c";
    const { getDb } = await import("@/db");
    const { organizations } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    getDb().update(organizations).set({ churchLabel: "Their church", churchLat: 41, churchLon: -88 }).where(eq(organizations.id, "other-org")).run();
    expect((await (await GET(await nextReq("/api/geo/search?q=costco3"))).json()).source).toBe("church");
    expect(urls.map((u) => new URL(u).searchParams.get("lat"))).toEqual(["40.1", "40.75", "41"]);
  });

  it("answers search-down (502) when the map service fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    const { GET } = await import("@/app/api/geo/search/route");
    me = "b";
    const r = await GET(await nextReq("/api/geo/search?q=down+now"));
    expect(r.status).toBe(502);
    expect((await r.json()).error).toMatch(/Search isn't responding/);
  });

  it("refuses the 61st search in a minute with 429 (SM-10e)", async () => {
    const fetchSpy = vi.fn(async () => photon([]));
    vi.stubGlobal("fetch", fetchSpy);
    const { GET } = await import("@/app/api/geo/search/route");
    me = "cap";
    const statuses: number[] = [];
    for (let i = 0; i < 61; i++) statuses.push((await GET(await nextReq(`/api/geo/search?q=cap+${i}`))).status);
    expect(statuses.slice(0, 60).every((s) => s === 200)).toBe(true);
    expect(statuses[60]).toBe(429);
    expect(fetchSpy).toHaveBeenCalledTimes(60);
  });
});

describe("GET /api/geo/where", () => {
  it("names Here by a saved place and gives the area line", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => photon([{ type: "Feature", properties: { city: "Peoria", state: "Illinois", countrycode: "US", street: "Main Street", housenumber: "1200" }, geometry: { type: "Point", coordinates: [CHURCH.lon, CHURCH.lat] } }])));
    const { GET } = await import("@/app/api/geo/where/route");
    me = "b";
    const here = await (await GET(await nextReq(`/api/geo/where?near=${CHURCH.lat + 0.0005},${CHURCH.lon}&mode=here`))).json();
    expect(here).toMatchObject({ label: "Church", saved: "church", area: "Peoria, IL" });
    // b's home is a city, not an address, so it is never a saved place
    const atB = await (await GET(await nextReq(`/api/geo/where?near=40.69,-89.59001&mode=here`))).json();
    expect(atB.saved).not.toBe("home");
    me = "a";
    const atHome = await (await GET(await nextReq(`/api/geo/where?near=40.7501,-89.6&mode=here`))).json();
    expect(atHome).toMatchObject({ label: "Home", saved: "home" });
    expect((await (await GET(await nextReq(`/api/geo/where?near=40.71,-89.61`))).json())).toEqual({ label: "Peoria, IL" });
    expect((await GET(await nextReq(`/api/geo/where?near=bad`))).status).toBe(400);
  });
});
