import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import ExcelJS from "exceljs";
import { beforeAll, describe, expect, it } from "vitest";

const U = "me";
let pure: typeof import("@/lib/mileage");
let m: { mileage: typeof import("@/lib/mileage"); report: typeof import("@/lib/mileage-report") };
const trip = (date: string, miles: string, roundTrip = false, description = "") => ({ date, miles, roundTrip, description });

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-mile-"));
  pure = await import("@/lib/mileage");
  m = { mileage: pure, report: await import("@/lib/mileage-report") };
  (await import("@/db")).getDb();
});

describe("parsing", () => {
  it("parses miles to hundredths and rejects junk", () => {
    expect(pure.parseMilesX100("12.4")).toBe(1240);
    expect(pure.parseMilesX100("1,200")).toBe(120000);
    expect(pure.parseMilesX100("0")).toBeNull();
    expect(pure.parseMilesX100("abc")).toBeNull();
    expect(pure.parseMilesX100("-3")).toBeNull();
  });
  it("parses rates to ten-thousandths, up to 4 decimals", () => {
    expect(pure.parseRateX10000("0.70")).toBe(7000);
    expect(pure.parseRateX10000("$0.655")).toBe(6550);
    expect(pure.parseRateX10000(".67")).toBe(6700);
    expect(pure.parseRateX10000("0.12345")).toBeNull();
    expect(pure.parseRateX10000("0")).toBeNull();
    expect(pure.parseRateX10000("70")).toBeNull();
    expect(pure.formatRate(7000)).toBe("0.70");
    expect(pure.formatRate(6550)).toBe("0.655");
    expect(pure.formatRate(6725)).toBe("0.6725");
  });
});

describe("rate ranges", () => {
  const rates = [
    { id: "b", effectiveFrom: "2026-01-01", effectiveTo: null, rateX10000: 7250 },
    { id: "a", effectiveFrom: "2025-01-01", effectiveTo: "2025-12-31", rateX10000: 7000 },
  ];
  it("picks the range that contains the date, null if none", () => {
    expect(pure.rateForDate(rates, "2025-12-31")?.rateX10000).toBe(7000);
    expect(pure.rateForDate(rates, "2026-01-01")?.rateX10000).toBe(7250);
    expect(pure.rateForDate(rates, "2030-06-01")?.rateX10000).toBe(7250);
    expect(pure.rateForDate(rates, "2024-12-31")).toBeNull();
  });
  it("detects overlaps including open-ended ranges", () => {
    expect(pure.rangesOverlap({ from: "2026-06-01", to: null }, { from: "2026-01-01", to: null })).toBe(true);
    expect(pure.rangesOverlap({ from: "2025-01-01", to: "2025-12-31" }, { from: "2026-01-01", to: null })).toBe(false);
    expect(pure.rangesOverlap({ from: "2025-12-31", to: "2026-02-01" }, { from: "2026-01-01", to: null })).toBe(true);
  });
});

describe("rounding on the total", () => {
  it("rounds once, not per trip", () => {
    // 0.5 mi at $0.67 = 33.5 cents each. Per-trip rounding would give 34+34+34=102; exact total is 100.5 -> 101 (round once)
    const t = { totalMilesX100: 50, rateX10000: 6700 };
    expect(pure.summarizeTrips([t, t, t]).cents).toBe(101);
    expect(pure.summarizeTrips([t, t, t]).totalMilesX100).toBe(150);
  });
  it("excludes trips with no rate from the amount but counts them", () => {
    const s = pure.summarizeTrips([{ totalMilesX100: 1000, rateX10000: 7000 }, { totalMilesX100: 500, rateX10000: null }]);
    expect(s).toMatchObject({ cents: 700, unrated: 1, totalMilesX100: 1500, trips: 2 });
  });
});

describe("saved data", () => {
  it("rejects overlapping rates, allows adjacent ones, and rates apply by trip date across a change", () => {
    expect(m.mileage.saveRate(U, { from: "2025-01-01", to: "2025-12-31", rate: "0.70" })).toHaveProperty("id");
    expect(m.mileage.saveRate(U, { from: "2025-12-01", to: null, rate: "0.72" })).toHaveProperty("error");
    expect(m.mileage.saveRate(U, { from: "2026-01-01", to: null, rate: "0.725" })).toHaveProperty("id");
    expect(m.mileage.saveRate(U, { from: "2027-01-01", to: "2026-01-01", rate: "0.5" })).toHaveProperty("error");
    expect(m.mileage.saveRate(U, { from: "2027-01-01", to: null, rate: "x" })).toHaveProperty("error");
  });

  it("figures a hand-checked total across the rate change", () => {
    expect((m.mileage.createTrip(U, trip("2025-12-30", "10", true, "A")) as { ok: true }).ok).toBe(true); // 20 mi @ .70 = 14.00
    m.mileage.createTrip(U, trip("2026-01-02", "33.3", false, "B")); // 33.3 @ .725 = 24.1425
    m.mileage.createTrip(U, trip("2026-02-01", "7.7", true, "C")); // 15.4 @ .725 = 11.165
    const trips = m.mileage.queryTrips(U, {});
    const s = m.mileage.summarizeTrips(trips);
    expect(s.totalMilesX100).toBe(2000 + 3330 + 1540);
    expect(s.cents).toBe(Math.round((14.0 + 24.1425 + 11.165) * 100)); // 49.3075 -> 4931
    expect(s.cents).toBe(4931);
    expect(m.mileage.queryTrips(U, { from: "2026-01-01" }).length).toBe(2);
    expect(m.mileage.queryTrips(U, { to: "2025-12-31" }).length).toBe(1);
  });

  it("validates trips and edits/removes only existing ones", () => {
    expect(m.mileage.createTrip(U, trip("nope", "5"))).toHaveProperty("error");
    expect(m.mileage.createTrip(U, trip("2026-03-01", "0"))).toHaveProperty("error");
    const id = (m.mileage.createTrip(U, trip("2026-03-01", "5")) as { id: string }).id;
    expect(m.mileage.updateTrip(U, id, trip("2026-03-02", "6", true))).toEqual({ ok: true });
    expect(m.mileage.updateTrip(U, "missing", trip("2026-03-02", "6"))).toHaveProperty("error");
    m.mileage.removeTrip(U, id);
    expect(m.mileage.queryTrips(U, { from: "2026-03-01", to: "2026-03-31" })).toHaveLength(0);
  });

  it("saves frequent trips, replacing the same name", () => {
    expect(m.mileage.saveFrequent(U, "Home to church", { ...trip("", "8.2", true, "Commute") })).toEqual({ ok: true });
    expect(m.mileage.saveFrequent(U, "home to church", { ...trip("", "9", true, "Commute") })).toEqual({ ok: true });
    const f = m.mileage.listFrequent(U);
    expect(f).toHaveLength(1);
    expect(f[0].milesX100).toBe(900);
    expect(m.mileage.saveFrequent(U, " ", trip("", "9"))).toHaveProperty("error");
  });
});

describe("trip places (TD-3, TD-5)", () => {
  it("stores picked ends' coordinates rounded to 5 decimals, and nulls for a typed end (SM-10g)", () => {
    const id = (m.mileage.createTrip(U, {
      ...trip("2026-04-01", "6.2"), startLocation: "Panera Bread, 4125 N Sterling Ave, Peoria, IL", startLat: 40.6936123, startLon: -89.5889456,
      endLocation: "Pnaera Peoria", endLat: null, endLon: null,
    }) as { id: string }).id;
    const t = m.mileage.queryTrips(U, { from: "2026-04-01", to: "2026-04-01" }).find((x) => x.id === id)!;
    expect(t).toMatchObject({ startLat: 40.69361, startLon: -89.58895, endLocation: "Pnaera Peoria", endLat: null, endLon: null });
    // out of range, half a pair, not a number, or no label: stored as null
    for (const bad of [{ startLat: 91, startLon: 1 }, { startLat: 40, startLon: -181 }, { startLat: 40, startLon: null }, { startLat: "40", startLon: "-89" }]) {
      const r = m.mileage.createTrip(U, { ...trip("2026-04-02", "1"), startLocation: "Somewhere", ...(bad as object) }) as { id: string };
      const v = m.mileage.queryTrips(U, { from: "2026-04-02", to: "2026-04-02" }).find((x) => x.id === r.id)!;
      expect([v.startLat, v.startLon]).toEqual([null, null]);
    }
    const noLabel = m.mileage.createTrip(U, { ...trip("2026-04-03", "1"), startLocation: "", startLat: 40, startLon: -89 }) as { id: string };
    expect(m.mileage.queryTrips(U, { from: "2026-04-03", to: "2026-04-03" }).find((x) => x.id === noLabel.id)!.startLat).toBeNull();
    // an edit that sends no coordinates clears them
    expect(m.mileage.updateTrip(U, id, { ...trip("2026-04-01", "6.2"), startLocation: "Typed now" })).toEqual({ ok: true });
    expect(m.mileage.queryTrips(U, { from: "2026-04-01", to: "2026-04-01" }).find((x) => x.id === id)!.startLat).toBeNull();
  });

  it("stores a Home end as \"Home\", never the street, and the CSV prints Home (INV-3)", async () => {
    const { getDb } = await import("@/db");
    const { settings, users } = await import("@/db/schema");
    getDb().insert(users).values({ id: U, name: "Me" }).onConflictDoNothing().run();
    getDb().insert(settings).values({ userId: U }).onConflictDoNothing().run();
    const { eq } = await import("drizzle-orm");
    getDb().update(settings).set({ homeLabel: "12 Elm Street, Peoria, IL", homeLat: 40.7, homeLon: -89.6, homePrecision: "address" }).where(eq(settings.userId, U)).run();
    const a = m.mileage.createTrip(U, { ...trip("2026-05-01", "4"), startLocation: "Church", startSaved: "church", startLat: 40.69, startLon: -89.58, endLocation: "12 Elm Street, Peoria, IL", endSaved: "home", endLat: 40.7, endLon: -89.6 }) as { id: string };
    // a client that forgets endSaved still can't store the street
    const b = m.mileage.createTrip(U, { ...trip("2026-05-02", "4"), startLocation: "12 ELM STREET, PEORIA, IL", endLocation: "Costco" }) as { id: string };
    const may = m.mileage.queryTrips(U, { from: "2026-05-01", to: "2026-05-31" }, "asc");
    expect(may.find((t) => t.id === a.id)).toMatchObject({ startLocation: "Church", endLocation: "Home", endLat: 40.7, endLon: -89.6 });
    expect(may.find((t) => t.id === b.id)).toMatchObject({ startLocation: "Home", endLocation: "Costco" });
    const csv = m.report.mileageCsv(may);
    expect(csv).toContain(",Church,Home,");
    expect(csv).toContain(",Home,Costco,");
    expect(csv.toLowerCase()).not.toContain("elm street");
    // a city-or-ZIP home area is an ordinary place name, not private
    getDb().update(settings).set({ homeLabel: "Peoria, IL", homePrecision: "area" }).where(eq(settings.userId, U)).run();
    const c = m.mileage.createTrip(U, { ...trip("2026-05-03", "4"), endLocation: "Peoria, IL" }) as { id: string };
    expect(m.mileage.queryTrips(U, { from: "2026-05-03", to: "2026-05-03" }).find((t) => t.id === c.id)!.endLocation).toBe("Peoria, IL");
    getDb().update(settings).set({ homeLabel: null, homeLat: null, homeLon: null, homePrecision: null }).where(eq(settings.userId, U)).run();
  });

  it("usual trips keep their coordinates and the Home rule", async () => {
    expect(m.mileage.saveFrequent(U, "Church run", { ...trip("", "3.1"), startLocation: "Church", startSaved: "church", startLat: 40.6936123, startLon: -89.5889456, endLocation: "Costco", endLat: 40.75, endLon: -89.61 })).toEqual({ ok: true });
    const f = m.mileage.listFrequent(U).find((x) => x.label === "Church run")!;
    expect(f).toMatchObject({ startLocation: "Church", startLat: 40.69361, startLon: -89.58895, endLat: 40.75, endLon: -89.61 });
  });
});

describe("exports", () => {
  const opts = { personName: "Jane Pastor", periodLabel: "2025-12-01 to 2026-02-28" };
  it("CSV has a total row and guards formulas", async () => {
    m.mileage.createTrip(U, trip("2026-02-10", "3", false, "=HYPERLINK(1)"));
    const trips = m.mileage.queryTrips(U, {}, "asc");
    const csv = m.report.mileageCsv(trips);
    expect(csv).toContain("TOTAL (rounded once)");
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv.split("\r\n")[0]).toContain("Rate ($/mile)");
  });
  it("XLSX opens and holds the total", async () => {
    const trips = m.mileage.queryTrips(U, {}, "asc");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await m.report.mileageXlsx(trips, opts)) as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Mileage")!;
    expect(ws.rowCount).toBeGreaterThan(trips.length + 1);
    const totalRow = ws.getRow(trips.length + 2);
    expect(totalRow.getCell(2).value).toBe("TOTAL (rounded once)");
  });
  it("PDF is Letter, shows the name, rate groups and total, with no signature line", async () => {
    const trips = m.mileage.queryTrips(U, {}, "asc");
    const pdf = await m.report.buildMileageReport(trips, { ...opts, generatedAt: new Date(2026, 2, 5) });
    const file = path.join(process.env.DATA_DIR!, "m.pdf");
    fs.writeFileSync(file, pdf);
    const info = execFileSync("pdfinfo", [file]).toString();
    expect(info).toMatch(/Page size:\s+612 x 792/);
    const text = execFileSync("pdftotext", ["-layout", file, "-"]).toString();
    expect(text).toContain("Mileage Reimbursement Report");
    expect(text).toContain("Jane Pastor");
    expect(text).toContain("Miles at $0.725 per mile");
    expect(text).toContain("Miles at $0.70 per mile");
    expect(text).toContain("Total reimbursement");
    expect(text).not.toContain("Signature");
  });
  it("PDF paginates a long trip list", async () => {
    const many = Array.from({ length: 120 }, (_, i) => ({
      id: String(i), date: "2026-01-02", milesX100: 500, roundTrip: false, totalMilesX100: 500, description: `Trip ${i}`,
      startLocation: "Home", endLocation: "Church", startLat: null, startLon: null, endLat: null, endLon: null, rateX10000: 7250,
    }));
    const pdf = await m.report.buildMileageReport(many, opts);
    const file = path.join(process.env.DATA_DIR!, "many.pdf");
    fs.writeFileSync(file, pdf);
    expect(execFileSync("pdfinfo", [file]).toString()).toMatch(/Pages:\s+[3-9]/);
  });
});

describe("rate reminder", () => {
  it("asks for a check when never checked or past the chosen schedule, and stays quiet otherwise", () => {
    expect(pure.rateReminder(null, true, "2026-07-01")).toMatchObject({ due: true, daysSince: null });
    expect(pure.rateReminder("2026-06-10", true, "2026-07-01")).toMatchObject({ due: false, daysSince: 21 });
    expect(pure.rateReminder("2026-06-01", true, "2026-07-01")).toMatchObject({ due: true }); // exactly 1 month (default)
    expect(pure.rateReminder("2026-06-01", true, "2026-07-01", 3)).toMatchObject({ due: false });
    expect(pure.rateReminder("2026-04-01", true, "2026-07-01", 3)).toMatchObject({ due: true });
    expect(pure.rateReminder("2026-01-31", true, "2026-02-27", 1)).toMatchObject({ due: false }); // Feb 28 is the due day
    expect(pure.rateReminder("2026-03-01", true, "2026-08-31", 6)).toMatchObject({ due: false });
    expect(pure.rateReminder("2026-03-01", true, "2026-09-01", 6)).toMatchObject({ due: true });
    expect(pure.rateReminder(null, false, "2026-07-01").due).toBe(false);
  });
  it("asks again every December and January until checked since Dec 1", () => {
    expect(pure.rateReminder("2026-11-20", true, "2026-12-03")).toMatchObject({ due: true, newYear: true });
    expect(pure.rateReminder("2026-12-03", true, "2026-12-20")).toMatchObject({ due: false, newYear: false });
    expect(pure.rateReminder("2026-11-30", true, "2027-01-10")).toMatchObject({ due: true, newYear: true });
    expect(pure.rateReminder("2026-12-15", true, "2027-01-10")).toMatchObject({ due: false });
    expect(pure.rateReminder("2026-11-20", true, "2027-02-01")).toMatchObject({ due: true, newYear: false }); // over a month, default schedule
  });
  it("stores the chosen schedule and rejects other values", () => {
    expect(m.mileage.getCheckMonths(U)).toBe(1);
    expect(m.mileage.setCheckMonths(U, 6)).toEqual({ ok: true });
    expect(m.mileage.getCheckMonths(U)).toBe(6);
    expect(m.mileage.setCheckMonths(U, 2)).toHaveProperty("error");
  });
  it("saving a rate counts as checking it, and confirming records today", () => {
    m.mileage.confirmRateChecked(U, "2026-01-05");
    expect(m.mileage.getRateCheckedAt(U)).toBe("2026-01-05");
  });
});
