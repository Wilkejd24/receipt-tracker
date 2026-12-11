import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { savedHerePick } from "@/lib/places";

// Who is signed in, per test, with a role-aware admin check (Winston 2: the 403 must be real).
let me = "admin";
const people: Record<string, { orgId: string; role: "admin" | "user" }> = {
  admin: { orgId: "default-org", role: "admin" },
  admin2: { orgId: "default-org", role: "admin" },
  a: { orgId: "default-org", role: "user" },
  b: { orgId: "default-org", role: "user" },
  other: { orgId: "other-org", role: "admin" },
};
vi.mock("@/lib/api", () => ({
  currentUserId: async () => me,
  currentUser: async () => ({ id: me, email: `${me}@x.org`, name: "", ...people[me] }),
  denyUnlessAdmin: async () => {
    const { NextResponse } = await import("next/server");
    return people[me]?.role === "admin" ? null : NextResponse.json({ error: "Only an admin can do that." }, { status: 403 });
  },
}));

const put = async (url: string, body: unknown) => {
  const { NextRequest } = await import("next/server");
  return new NextRequest(`http://x${url}`, { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
};
const putChurch = async (body: unknown) => (await import("@/app/api/org/church/route")).PUT(await put("/api/org/church", body));
const putSettings = async (body: unknown) => (await import("@/app/api/settings/route")).PUT(await put("/api/settings", body));
const getSettings = async () => (await (await import("@/app/api/settings/route")).GET()).json();
const homeRow = async (userId: string) => {
  const { getDb } = await import("@/db");
  const { settings } = await import("@/db/schema");
  const { eq } = await import("drizzle-orm");
  const r = getDb().select().from(settings).where(eq(settings.userId, userId)).get();
  return { homeLabel: r?.homeLabel ?? null, homeLat: r?.homeLat ?? null, homeLon: r?.homeLon ?? null, homePrecision: r?.homePrecision ?? null };
};

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-settings-places-"));
  const { getDb } = await import("@/db");
  const { organizations, users } = await import("@/db/schema");
  const db = getDb();
  db.insert(organizations).values({ id: "default-org", name: "CCC" }).onConflictDoNothing().run();
  db.insert(organizations).values({ id: "other-org", name: "Other", churchLabel: "9 Far Rd, Elsewhere, IL", churchLat: 41, churchLon: -88 }).run();
  db.insert(users).values(Object.entries(people).map(([id, p]) => ({ id, email: `${id}@x.org`, ...p }))).run();
});
afterEach(() => { me = "admin"; });

describe("PUT /api/org/church (SM-4, TD-2)", () => {
  it("SM-4a: an admin sets the church, rounded to 5 decimals, and every member reads it", async () => {
    const r = await putChurch({ label: "1200 W Main St, Peoria, IL", lat: 40.6936123, lon: -89.5889456 });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ church: { label: "1200 W Main St, Peoria, IL", lat: 40.69361, lon: -89.58895 } });
    me = "a";
    expect((await getSettings()).church).toEqual({ label: "1200 W Main St, Peoria, IL", lat: 40.69361, lon: -89.58895 });
    me = "other"; // another organization keeps its own church (INV-2)
    expect((await getSettings()).church).toEqual({ label: "9 Far Rd, Elsewhere, IL", lat: 41, lon: -88 });
  });

  it("refuses a bad body with 400 Invalid data", async () => {
    for (const body of [null, {}, { label: "", lat: 40, lon: -89 }, { label: "X", lat: 91, lon: 0 }, { label: "X", lat: "40", lon: -89 }, { label: "x".repeat(201), lat: 40, lon: -89 }]) {
      const r = await putChurch(body);
      expect(r.status).toBe(400);
      expect((await r.json()).error).toBe("Invalid data");
    }
  });

  it("SM-4b: staff get 403 and the church is unchanged", async () => {
    me = "a";
    const r = await putChurch({ label: "Somewhere else", lat: 40, lon: -89 });
    expect(r.status).toBe(403);
    expect((await r.json()).error).toBe("Only an admin can do that.");
    expect((await getSettings()).church.label).toBe("1200 W Main St, Peoria, IL");
  });

  it("SM-4c: refuses a bare “Church”/“Home” label with 422 and writes nothing", async () => {
    for (const label of ["home", " Church ", "HOME"]) expect((await putChurch({ label, lat: 40, lon: -89 })).status).toBe(422);
    expect((await getSettings()).church.label).toBe("1200 W Main St, Peoria, IL");
  });
});

describe("PUT /api/settings home (SM-4, TD-4, INV-2)", () => {
  it("SM-4d: a street address sets all four home columns", async () => {
    me = "a";
    const r = await putSettings({ home: { label: "12 Elm Street, Peoria, IL", lat: 40.7500012, lon: -89.6000049, precision: "address" } });
    expect(r.status).toBe(200);
    expect(await homeRow("a")).toEqual({ homeLabel: "12 Elm Street, Peoria, IL", homeLat: 40.75, homeLon: -89.6, homePrecision: "address" });
  });

  it("SM-4g: a body without home (Profile save) leaves home untouched; a stale homeArea key is ignored", async () => {
    me = "a";
    expect((await putSettings({ displayName: "Ann", roleTitle: "Youth Pastor", homeArea: "Chicago, IL" })).status).toBe(200);
    expect(await homeRow("a")).toMatchObject({ homeLabel: "12 Elm Street, Peoria, IL", homePrecision: "address" });
    expect((await getSettings()).settings).toMatchObject({ displayName: "Ann", roleTitle: "Youth Pastor" });
  });

  it("SM-4e: a city or ZIP is saved as an area", async () => {
    me = "b";
    await putSettings({ home: { label: "Peoria, IL", lat: 40.69, lon: -89.59, precision: "area" } });
    expect(await homeRow("b")).toEqual({ homeLabel: "Peoria, IL", homeLat: 40.69, homeLon: -89.59, homePrecision: "area" });
  });

  it("INV-2: each person's GET returns only their own home", async () => {
    me = "a";
    const a = await getSettings();
    me = "b";
    const b = await getSettings();
    expect(a.settings.homeLabel).toBe("12 Elm Street, Peoria, IL");
    expect(b.settings.homeLabel).toBe("Peoria, IL");
    expect(JSON.stringify(b)).not.toContain("Elm");
    expect(a.church).toEqual(b.church);
    expect(Object.keys(a)).toEqual(["settings", "church", "emailAvailable"]);
    expect(a.settings).toHaveProperty("reportEmails");
  });

  it("SM-4c: refuses a bare “Home” label with 422 and writes nothing", async () => {
    me = "a";
    const r = await putSettings({ displayName: "Changed", home: { label: "Home", lat: 40, lon: -89, precision: "address" } });
    expect(r.status).toBe(422);
    expect(await homeRow("a")).toMatchObject({ homeLabel: "12 Elm Street, Peoria, IL" });
    expect((await getSettings()).settings.displayName).toBe("Ann");
  });

  it("refuses a bad home with 400 (wrong precision, partial place)", async () => {
    me = "a";
    expect((await putSettings({ home: { label: "1 A St", lat: 40, lon: -89, precision: "street" } })).status).toBe(400);
    expect((await putSettings({ home: { label: "1 A St", lat: 40 } })).status).toBe(400);
    expect((await putSettings({ home: { label: "1 A St", lat: 40, lon: -89 } })).status).toBe(400);
  });

  it("SM-4f: home null clears label, coordinates and precision together", async () => {
    me = "a";
    expect((await putSettings({ home: null })).status).toBe(200);
    expect(await homeRow("a")).toEqual({ homeLabel: null, homeLat: null, homeLon: null, homePrecision: null });
    expect(await homeRow("b")).toMatchObject({ homeLabel: "Peoria, IL" }); // only the caller's own row
  });

  it("SM-2: a bad report email is refused with 422 and the existing message", async () => {
    me = "a";
    const r = await putSettings({ reportEmails: "bad@" });
    expect(r.status).toBe(422);
    expect((await r.json()).error).toMatch(/bad@/);
  });
});

describe("Still correct (SM-3)", () => {
  it("records today on the org and clears the rate check for every admin", async () => {
    const { saveRate, todayIso, getRateCheckedAt } = await import("@/lib/mileage");
    const { getDb } = await import("@/db");
    const { organizations } = await import("@/db/schema");
    expect(saveRate("admin", { from: "2026-01-01", to: null, rate: "0.70" })).toHaveProperty("ok");
    getDb().update(organizations).set({ mileageRateCheckedAt: null }).run();
    const { NextRequest } = await import("next/server");
    const due = async (who: string) => { me = who; return (await (await (await import("@/app/api/mileage/route")).GET(new NextRequest("http://x/api/mileage"))).json()).rateCheck.due; };
    expect(await due("admin2")).toBe(true);
    me = "admin";
    expect((await (await import("@/app/api/mileage/rates/confirm/route")).POST()).status).toBe(200);
    expect(getRateCheckedAt("admin2")).toBe(todayIso());
    expect(await due("admin2")).toBe(false);
    expect(await due("admin")).toBe(false);
  });
});

describe("savedHerePick (SM-4j)", () => {
  const here = { lat: 40.7, lon: -89.6, label: "", name: "", saved: null, area: "" } as const;
  const none = { church: null, home: null };
  it("a street label is an address", () => {
    expect(savedHerePick({ ...here, label: "300 Hamilton Blvd, Peoria, IL", name: "300 Hamilton Blvd", area: "Peoria, IL" }, none))
      .toEqual({ label: "300 Hamilton Blvd, Peoria, IL", name: "300 Hamilton Blvd", lat: 40.7, lon: -89.6, precision: "address" });
  });
  it("an empty label with an area saves the city as an area", () => {
    expect(savedHerePick({ ...here, area: "Peoria, IL" }, none)).toEqual({ label: "Peoria, IL", name: "Peoria", lat: 40.7, lon: -89.6, precision: "area" });
  });
  it("Church needs a street: a city alone is not saved, while Home still saves it as an area", () => {
    const cityOnly = { ...here, area: "Peoria, IL" };
    expect(savedHerePick(cityOnly, none, { requireStreet: true })).toBeNull();
    expect(savedHerePick(here, none, { requireStreet: true })).toBeNull();
    expect(savedHerePick(cityOnly, none)).toMatchObject({ label: "Peoria, IL", precision: "area" });
    expect(savedHerePick({ ...cityOnly, label: "300 Hamilton Blvd, Peoria, IL", name: "300 Hamilton Blvd" }, none, { requireStreet: true }))
      .toMatchObject({ label: "300 Hamilton Blvd, Peoria, IL", precision: "address" });
  });
  it("with neither, there is nothing to save", () => {
    expect(savedHerePick(here, none)).toBeNull();
  });
  it("Here at a saved place uses that place's own address, never the bare word", () => {
    const p = savedHerePick({ ...here, label: "Church", name: "Church", saved: "church", area: "Peoria, IL" }, { church: { label: "1200 W Main St, Peoria, IL" }, home: null });
    expect(p).toMatchObject({ label: "1200 W Main St, Peoria, IL", name: "1200 W Main St", precision: "address" });
    expect(savedHerePick({ ...here, label: "Church", name: "Church", saved: "church", area: "Peoria, IL" }, none)).toMatchObject({ label: "Peoria, IL", precision: "area" });
  });
});
