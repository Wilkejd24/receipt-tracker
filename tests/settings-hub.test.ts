import { describe, expect, it } from "vitest";
import { hubModel, type HubInput } from "@/lib/settings-hub";
import { statusProblems, type AppStatus } from "@/lib/status";

const NOW = new Date("2026-12-11T15:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
const base: HubInput = {
  admin: true,
  home: { label: "12 Elm Street, Peoria, IL", lat: 40.75, lon: -89.6, precision: "address" },
  reportEmails: "finance@cccpeoria.org",
  shareKey: true,
  rate: 7000,
  rateDue: false,
  church: { label: "1200 W Main St, Peoria, IL" },
  people: { members: 9, invites: 1 },
  chart: { year: 2026, active: 214 },
  backup: { lastBackupAt: daysAgo(3), hasData: true },
  problems: [],
  now: NOW,
};
const group = (i: HubInput, id: string) => hubModel(i).find((g) => g.id === id)!;
const row = (i: HubInput, g: string, id: string) => group(i, g).rows.find((r) => r.id === id)!;
const ids = (i: HubInput, g: string) => group(i, g).rows.map((r) => r.id);

describe("Settings hub model (SM-1, SM-3)", () => {
  it("SM-1: admins get Church admin, Mileage and reports, This phone, Your login, in order", () => {
    expect(hubModel(base).map((g) => g.title)).toEqual(["Church admin", "Mileage and reports", "This phone", "Your login"]);
    expect(ids(base, "admin")).toEqual(["people", "usage", "chart", "rate", "church", "backup", "status"]);
    expect(ids(base, "mileage")).toEqual(["home", "reports"]);
    expect(ids(base, "login")).toEqual(["password", "tour", "signout"]);
    expect(row(base, "admin", "rate")).toMatchObject({ value: "$0.70 a mile", href: "/settings/mileage", attention: false });
    expect(row(base, "admin", "people").value).toBe("9 people · 1 invite");
    expect(row(base, "admin", "chart").value).toBe("2026 · 214");
    expect(row(base, "admin", "church").value).toBe("1200 W Main St");
    expect(row(base, "admin", "backup")).toMatchObject({ value: "3 days ago", attention: false });
    expect(row(base, "admin", "status")).toMatchObject({ value: "All working", attention: false });
    expect(row(base, "phone", "share").value).toBe("On");
    expect(row(base, "mileage", "reports").value).toBe("finance@cccpeoria.org");
  });

  it("SM-1: staff get the same groups without Church admin, and a read-only rate row with no dot", () => {
    const staff = { ...base, admin: false, rateDue: true };
    expect(hubModel(staff).map((g) => g.title)).toEqual(["Mileage and reports", "This phone", "Your login"]);
    expect(ids(staff, "mileage")).toEqual(["home", "reports", "rate"]);
    expect(row(staff, "mileage", "rate")).toMatchObject({ value: "$0.70 a mile", href: null, attention: false });
    expect(row({ ...staff, rate: null }, "mileage", "rate")).toMatchObject({ value: "Not set", attention: false });
  });

  it("SM-3a: a backup 41 days old moves to the top with a dot; never backed up shows Never", () => {
    const old = { ...base, backup: { lastBackupAt: daysAgo(41), hasData: true } };
    expect(ids(old, "admin")[0]).toBe("backup");
    expect(row(old, "admin", "backup")).toMatchObject({ value: "41 days ago", attention: true });
    const never = { ...base, backup: { lastBackupAt: null, hasData: true } };
    expect(row(never, "admin", "backup")).toMatchObject({ value: "Never", attention: true });
    expect(row({ ...base, backup: { lastBackupAt: null, hasData: false } }, "admin", "backup")).toMatchObject({ value: "Never", attention: false });
  });

  it("SM-3b: a due rate check gets a dot and moves up; no rates shows Not set with a dot", () => {
    const due = { ...base, rateDue: true };
    expect(row(due, "admin", "rate")).toMatchObject({ value: "$0.70 a mile", attention: true });
    expect(ids(due, "admin")[0]).toBe("rate");
    expect(row({ ...base, rate: null }, "admin", "rate")).toMatchObject({ value: "Not set", attention: true });
    expect(row({ ...base, rate: 6550 }, "admin", "rate").value).toBe("$0.655 a mile");
  });

  it("SM-3c: app status problems give a dot and a count", () => {
    expect(row({ ...base, problems: ["a", "b"] }, "admin", "status")).toMatchObject({ value: "2 problems", attention: true });
    expect(row({ ...base, problems: ["a"] }, "admin", "status").value).toBe("1 problem");
  });

  it("SM-4i: an empty church address shows Add with a dot, first in Church admin", () => {
    const empty = { ...base, church: null };
    expect(ids(empty, "admin")[0]).toBe("church");
    expect(row(empty, "admin", "church")).toMatchObject({ value: "Add", attention: true });
  });

  it("SM-3: rows needing action keep their relative order at the top", () => {
    const many = { ...base, church: null, rateDue: true, problems: ["x"], backup: { lastBackupAt: null, hasData: true } };
    expect(ids(many, "admin")).toEqual(["rate", "church", "backup", "status", "people", "usage", "chart"]);
  });

  it("SM-4d/e/f: Home shows Set · private, the city, or Add with a dot", () => {
    expect(row(base, "mileage", "home")).toMatchObject({ value: "Set · private", attention: false, href: "/settings/home" });
    expect(row({ ...base, home: { label: "Peoria, IL", lat: 40.69, lon: -89.59, precision: "area" } }, "mileage", "home").value).toBe("Peoria, IL");
    expect(row({ ...base, home: { label: "Peoria, IL", lat: 40.69, lon: -89.59, precision: null } }, "mileage", "home").value).toBe("Peoria, IL");
    expect(row({ ...base, home: { label: null, lat: null, lon: null, precision: null } }, "mileage", "home")).toMatchObject({ value: "Add", attention: true });
  });

  it("every dot comes with words", () => {
    const worst = { ...base, church: null, rateDue: true, problems: ["x"], backup: { lastBackupAt: null, hasData: true }, home: { label: null, lat: null, lon: null, precision: null } };
    for (const g of hubModel(worst)) for (const r of g.rows) if (r.attention) expect(r.value.length).toBeGreaterThan(0);
  });

  it("empty values read plainly", () => {
    const blank = { ...base, reportEmails: " ", shareKey: false, chart: null, people: { members: 1, invites: 0 } };
    expect(row(blank, "mileage", "reports").value).toBe("Not set");
    expect(row(blank, "phone", "share").value).toBe("Off");
    expect(row(blank, "admin", "chart").value).toBe("None yet");
    expect(row(blank, "admin", "people").value).toBe("1 person");
  });
});

describe("statusProblems (SM-3c)", () => {
  const ok: AppStatus = {
    claude: { configured: true, model: "m", mock: false }, email: { configured: true, from: "x" },
    storage: { onVolume: true, risk: false, message: "" }, counts: { expenses: 0, receipts: 0, trips: 0 },
    dataBytes: 0, disk: { freeBytes: 50, totalBytes: 100 }, lastBackupAt: null,
  };
  it("none when everything works, even with no backup", () => expect(statusProblems(ok)).toEqual([]));
  it("email not set up alone is not a problem", () => expect(statusProblems({ ...ok, email: { configured: false, from: "" } })).toEqual([]));
  it("receipt reading not set up counts, unless in test mode", () => {
    expect(statusProblems({ ...ok, claude: { configured: false, model: "m", mock: false } })).toHaveLength(1);
    expect(statusProblems({ ...ok, claude: { configured: false, model: "m", mock: true } })).toEqual([]);
  });
  it("storage risk and low disk count", () => {
    expect(statusProblems({ ...ok, storage: { onVolume: false, risk: true, message: "x" }, disk: { freeBytes: 10, totalBytes: 100 } })).toHaveLength(2);
  });
});
