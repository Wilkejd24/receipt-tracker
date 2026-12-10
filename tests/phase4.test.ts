import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { searchAccounts } from "@/lib/account-search";
import { datePreset, describeFilter, filterToParams, parseFilter } from "@/lib/filters";
import { csvCell } from "@/lib/tabular";

const U = "me";
let m: {
  accounts: typeof import("@/lib/accounts");
  expenses: typeof import("@/lib/expenses");
  query: typeof import("@/lib/expense-query");
  packet: typeof import("@/lib/packet");
  tab: typeof import("@/lib/tabular");
};
const acct: Record<string, string> = {};
const exp: Record<string, string> = {};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rt-p4-"));

async function jpeg(w: number, h: number, color: string) {
  return sharp({ create: { width: w, height: h, channels: 3, background: color } }).jpeg().toBuffer();
}
async function pdf(pages: number) {
  const d = await PDFDocument.create();
  const f = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) d.addPage([612, 792]).drawText(`Invoice page ${i + 1}`, { x: 72, y: 700, size: 24, font: f });
  return Buffer.from(await d.save());
}

async function add(key: string, o: { vendor: string; date: string; total: string; accounts: [string, string | null][]; files?: File[]; status?: "unsubmitted" | "submitted" | "reimbursed"; purpose?: string; pm?: string; reimbursable?: boolean }) {
  const id = m.expenses.createDraft(U);
  for (const f of o.files ?? []) await m.expenses.addUploadedFile(U, id, f);
  const r = m.expenses.saveExpense(U, id, {
    name: `${o.vendor}, $${o.total}`, vendor: o.vendor, date: o.date, total: o.total, paymentMethod: o.pm ?? "Visa",
    purpose: o.purpose ?? "", reimbursable: o.reimbursable ?? true, status: o.status ?? "unsubmitted",
    allocations: o.accounts.map(([n, amt]) => ({ accountId: acct[n], amount: amt })), suggestedAccountId: null,
  });
  expect(r.ok).toBe(true);
  exp[key] = id;
}

beforeAll(async () => {
  process.env.DATA_DIR = path.join(tmp, "data");
  m = {
    accounts: await import("@/lib/accounts"),
    expenses: await import("@/lib/expenses"),
    query: await import("@/lib/expense-query"),
    packet: await import("@/lib/packet"),
    tab: await import("@/lib/tabular"),
  };
  (await import("@/db")).getDb();
  for (const [n, name] of [["5603", "Hospitality & Hospitality Events"], ["5420", "General Office Supplies"], ["5651", "Group Materials"]] as const) {
    const r = m.accounts.createAccount(U, n, name, null, 2026);
    acct[n] = (r as { id: string }).id;
  }
  const img = (c: string, w = 800, h = 1200, n = "r.jpg") => jpeg(w, h, c).then((b) => new File([new Uint8Array(b)], n, { type: "image/jpeg" }));
  await add("starbucks", { vendor: "Starbucks", date: "2026-11-05", total: "14.27", accounts: [["5603", null]], files: [await img("#ffffff")], purpose: "Coffee with a visitor’s family – “welcome” meeting" });
  await add("costco", { vendor: "Costco", date: "2026-11-12", total: "100.00", accounts: [["5603", "60"], ["5651", "40"]], files: [await img("#eeeeee"), await img("#dddddd", 1600, 900, "slip.jpg")], status: "submitted" });
  await add("invoice", { vendor: "Pixel Painters", date: "2026-11-30", total: "590.00", accounts: [["5420", null]], files: [new File([new Uint8Array(await pdf(2))], "inv.pdf", { type: "application/pdf" })], pm: "Visa 3121", reimbursable: false });
  await add("nofile", { vendor: "Jewel-Osco", date: "2026-12-02", total: "32.10", accounts: [["5603", null]], status: "reimbursed", purpose: "=SUM(A1) injection test" });
});

describe("searchAccounts", () => {
  const list = [
    { id: "1", number: "5603", name: "Hospitality & Hospitality Events", groupName: "5600 Hospitality", archivedAt: null },
    { id: "2", number: "5607", name: "Relational Ministry - Pastor for Discipleship", groupName: "5600 Hospitality", archivedAt: null },
    { id: "3", number: "5651", name: "Group Materials", groupName: "5650 Adult Discipleship Expenses", archivedAt: null },
    { id: "4", number: "5999", name: "Old Thing", groupName: null, archivedAt: "2026-01-01" },
  ];
  it("matches by number prefix, words in any order, and group", () => {
    expect(searchAccounts(list, "56").map((a) => a.id)).toEqual(["1", "2", "3"]);
    expect(searchAccounts(list, "5603").map((a) => a.id)).toEqual(["1"]);
    expect(searchAccounts(list, "disciple").map((a) => a.id)).toEqual(["2", "3"]); // name match ranks above group-only match
    expect(searchAccounts(list, "pastor discipleship").map((a) => a.id)).toEqual(["2"]);
    expect(searchAccounts(list, "zzz")).toEqual([]);
  });
  it("sinks header accounts below real ones unless their exact number is typed", () => {
    const withHeader = [{ id: "h", number: "5600", name: "Hospitality & Relational Expense", groupName: null, archivedAt: null }, ...list];
    expect(searchAccounts(withHeader, "56").map((a) => a.id)).toEqual(["1", "2", "3", "h"]);
    expect(searchAccounts(withHeader, "hospitality").map((a) => a.id)).toEqual(["1", "2", "h"]);
    expect(searchAccounts(withHeader, "5600").map((a) => a.id)[0]).toBe("h");
  });
  it("hides archived accounts unless currently selected", () => {
    expect(searchAccounts(list, "").map((a) => a.id)).toEqual(["1", "2", "3"]);
    expect(searchAccounts(list, "", ["4"]).map((a) => a.id)).toContain("4");
  });
});

describe("filters", () => {
  it("round-trips and ignores junk", () => {
    const f = parseFilter(new URLSearchParams("from=2026-11-01&to=2026-11-30&status=submitted&reimbursable=no&min=10&max=1,000.50&q=foo&status=bogus&from=nope"));
    expect(f).toMatchObject({ from: "2026-11-01", to: "2026-11-30", status: "submitted", reimbursable: false, minCents: 1000, maxCents: 100050, q: "foo" });
    expect(parseFilter(filterToParams(f))).toEqual(f);
    expect(parseFilter(new URLSearchParams("status=bogus&from=11/1/2026"))).toEqual({});
    const n = parseFilter(new URLSearchParams("noaccount=1"));
    expect(n).toEqual({ noAccount: true });
    expect(parseFilter(filterToParams(n))).toEqual(n);
    expect(parseFilter(new URLSearchParams("noaccount=0"))).toEqual({});
    expect(describeFilter(n)).toBe("no account");
  });
  it("describes in plain English", () => {
    expect(describeFilter({})).toBe("All expenses");
    expect(describeFilter({ from: "2026-11-01", to: "2026-11-30", accountId: "x" }, "5603 Hospitality")).toBe("Nov 1, 2026 – Nov 30, 2026; account 5603 Hospitality");
  });
  it("has month presets", () => {
    expect(datePreset("last_month", new Date(2026, 11, 3))).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(datePreset("this_month", new Date(2026, 1, 10))).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
  const ids = (q: string, sort?: "date_asc" | "account") => m.query.queryExpenses(U, parseFilter(new URLSearchParams(q)), sort).map((e) => e.vendor);
  it("filters by date range (inclusive)", () => {
    expect(ids("from=2026-11-01&to=2026-11-30", "date_asc")).toEqual(["Starbucks", "Costco", "Pixel Painters"]);
    expect(ids("from=2026-11-12&to=2026-11-12")).toEqual(["Costco"]);
  });
  it("filters by account, including accounts used in a split", () => {
    expect(ids(`account=${acct["5651"]}`)).toEqual(["Costco"]);
    expect(ids(`account=${acct["5603"]}&from=2026-11-01&to=2026-11-30`, "date_asc")).toEqual(["Starbucks", "Costco"]);
  });
  it("filters by status, reimbursable, amount, payment method, vendor and text", () => {
    expect(ids("status=submitted")).toEqual(["Costco"]);
    expect(ids("reimbursable=no")).toEqual(["Pixel Painters"]);
    expect(ids("min=100&max=600", "date_asc")).toEqual(["Costco", "Pixel Painters"]);
    expect(ids("pm=3121")).toEqual(["Pixel Painters"]);
    expect(ids("vendor=jewel")).toEqual(["Jewel-Osco"]);
    expect(ids("q=welcome visitor")).toEqual(["Starbucks"]);
    expect(ids("q=100%")).toEqual([]); // % is literal, not a wildcard
  });
  it("filters to expenses with no account", () => {
    expect(ids("noaccount=1")).toEqual([]);
    const id = m.expenses.createDraft(U);
    const r = m.expenses.saveExpense(U, id, {
      name: "Office Depot", vendor: "Office Depot", date: "2026-11-20", total: "9.99", paymentMethod: null, purpose: "",
      reimbursable: true, status: "unsubmitted", allocations: [], suggestedAccountId: null,
    });
    expect(r.ok).toBe(true);
    try {
      expect(ids("noaccount=1")).toEqual(["Office Depot"]);
      expect(ids("noaccount=1&status=submitted")).toEqual([]);
    } finally {
      m.expenses.deleteExpense(U, id);
    }
  });
  it("never returns unsaved drafts", () => {
    const d = m.expenses.createDraft(U);
    expect(m.query.queryExpenses(U, {}).some((e) => e.id === d)).toBe(false);
  });
  it("sorts by account number then date", () => {
    expect(ids("", "account")).toEqual(["Pixel Painters", "Starbucks", "Costco", "Jewel-Osco"]); // 5420, then 5603 by date
  });
});

describe("packet pdf", () => {
  it("makes one Letter page per receipt image, repeats the header on continuation pages", async () => {
    const list = m.query.queryExpenses(U, {}, "date_asc", { withFiles: true });
    const bytes = await m.packet.buildPacket(list, { summary: true, personName: "Justin Wilke", filterDescription: "All expenses" });
    const out = path.join(tmp, "packet.pdf");
    fs.writeFileSync(out, bytes);
    const doc = await PDFDocument.load(bytes);
    // 1 summary + starbucks(1) + costco(2) + pixel(2 pdf pages) + jewel(1, no image)
    expect(doc.getPageCount()).toBe(1 + 1 + 2 + 2 + 1);
    for (const p of doc.getPages()) expect(p.getSize()).toEqual({ width: 612, height: 792 });

    const text = execFileSync("pdftotext", ["-layout", out, "-"], { encoding: "utf8" });
    expect(text).toContain("5603 Hospitality & Hospitality Events");
    expect(text).toContain("Costco, $100.00 (page 1 of 2)");
    expect(text).toContain("Costco, $100.00 (page 2 of 2)");
    expect(text).toContain("Pixel Painters, $590.00 (page 2 of 2)");
    expect(text).toContain("Invoice page 2"); // vector PDF page embedded, not rasterized
    expect(text).toContain("5603 Hospitality & Hospitality Events ($60.00)");
    expect(text).toContain("No receipt image attached.");
    expect(text).toContain("Justin Wilke");
    expect(text).toContain("Grand total");
    expect(text).toContain("$736.37");
    expect(text).not.toMatch(/\(page 1 of 1\)/);
  });
  it("can skip the summary page and refuses an empty packet", async () => {
    const list = m.query.queryExpenses(U, parseFilter(new URLSearchParams("vendor=starbucks")), "date_asc", { withFiles: true });
    const doc = await PDFDocument.load(await m.packet.buildPacket(list, { summary: false, personName: "", filterDescription: "" }));
    expect(doc.getPageCount()).toBe(1);
    await expect(m.packet.buildPacket([], { summary: false, personName: "", filterDescription: "" })).rejects.toThrow();
  });
  it("renders pages to images for a visual check", () => {
    execFileSync("pdftoppm", ["-png", "-r", "50", path.join(tmp, "packet.pdf"), path.join(tmp, "pg")]);
    fs.copyFileSync(path.join(tmp, "pg-1.png"), path.join(process.env.PACKET_PREVIEW_DIR ?? tmp, "summary.png"));
    fs.copyFileSync(path.join(tmp, "pg-3.png"), path.join(process.env.PACKET_PREVIEW_DIR ?? tmp, "costco1.png"));
    expect(fs.existsSync(path.join(tmp, "pg-2.png"))).toBe(true);
  });
  it("fits images inside the box without cropping or distortion", () => {
    const a = m.packet.fitRect(1000, 2000, 540, 500);
    expect(a.h).toBeCloseTo(500);
    expect(a.w / a.h).toBeCloseTo(0.5);
    const b = m.packet.fitRect(2000, 1000, 540, 500);
    expect(b.w).toBeCloseTo(540);
    expect(b.h).toBeCloseTo(270);
    expect(m.packet.fitRect(0, 10, 5, 5)).toEqual({ w: 0, h: 0 });
  });
  it("subtotals by account use split amounts and the grand total matches", () => {
    const list = m.query.queryExpenses(U, {}, "account");
    const { rows, grandTotalCents } = m.packet.subtotalsByAccount(list);
    expect(rows.map((r) => [r.key, r.cents])).toEqual([["5420", 59000], ["5603", 1427 + 6000 + 3210], ["5651", 4000]]);
    expect(grandTotalCents).toBe(1427 + 10000 + 59000 + 3210);
  });
});

describe("csv / xlsx", () => {
  it("quotes properly and neutralizes spreadsheet formulas", () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("-12.50")).toBe("-12.50");
    expect(csvCell(14.2)).toBe("14.20");
  });
  it("writes one row per allocation", () => {
    const csv = m.tab.toCsv(m.query.queryExpenses(U, {}, "date_asc"));
    const lines = csv.replace("﻿", "").trim().split("\r\n");
    expect(lines).toHaveLength(1 + 5); // header + starbucks + costco x2 + pixel + jewel
    expect(lines[2]).toContain("5603,Hospitality & Hospitality Events,60.00,100.00");
    expect(lines[3]).toContain("5651,Group Materials,40.00,100.00");
  });
  it("produces a readable xlsx with numeric amounts", async () => {
    const buf = await m.tab.toXlsx(m.query.queryExpenses(U, {}, "date_asc"));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Expenses")!;
    expect(ws.rowCount).toBe(6);
    expect(ws.getRow(2).getCell(6).value).toBe(14.27);
    expect(ws.getRow(1).getCell(1).value).toBe("Date");
  });
});

describe("bulk actions and export bookkeeping", () => {
  it("recording an export stamps the date but does not change status", () => {
    m.query.recordExport(U, "packet", "test", [exp.starbucks], false);
    const e = m.expenses.getExpense(U, exp.starbucks)!;
    expect(e.lastExportedAt).toBeTruthy();
    expect(e.status).toBe("unsubmitted");
  });
  it("bulk-marks the filtered set submitted, keeping the earlier submitted date", () => {
    const before = m.expenses.getExpense(U, exp.costco)!.submittedAt;
    const ids = m.query.queryExpenses(U, parseFilter(new URLSearchParams("from=2026-11-01&to=2026-11-30"))).map((e) => e.id);
    expect(m.query.bulkSetStatus(U, ids, "submitted")).toBe(3);
    const s = m.expenses.getExpense(U, exp.starbucks)!;
    expect(s.status).toBe("submitted");
    expect(s.submittedAt).toBeTruthy();
    expect(m.expenses.getExpense(U, exp.costco)!.submittedAt).toBe(before);
    expect(m.expenses.getExpense(U, exp.nofile)!.status).toBe("reimbursed"); // outside the filter: untouched
  });
  it("marking reimbursed sets the reimbursed date; un-submitting clears dates", () => {
    m.query.bulkSetStatus(U, [exp.starbucks], "reimbursed");
    expect(m.expenses.getExpense(U, exp.starbucks)!.reimbursedAt).toBeTruthy();
    m.query.bulkSetStatus(U, [exp.starbucks], "unsubmitted");
    const e = m.expenses.getExpense(U, exp.starbucks)!;
    expect([e.status, e.submittedAt, e.reimbursedAt]).toEqual(["unsubmitted", null, null]);
  });
});
