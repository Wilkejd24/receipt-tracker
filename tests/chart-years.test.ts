import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { pickChartYear, yearOfDate } from "@/lib/chart-year";
import { parseChart } from "@/lib/accounts-import";
import { parseFilter } from "@/lib/filters";

const U = "me";
const CHART_2026 = `Expenses,,
5420,,General Office Supplies
5603,,Hospitality & Hospitality Events
5607,,Relational Ministry - Pastor for Discipleship
5720,,Vacation Bible School
`;
// 2027: 5603 renamed, 5720 dropped, 5800 new
const CHART_2027 = `Expenses,,
5420,,General Office Supplies
5603,,Hospitality and Events
5607,,Relational Ministry - Pastor for Discipleship
5800,,Youth Ministry
`;

let m: {
  accounts: typeof import("@/lib/accounts");
  expenses: typeof import("@/lib/expenses");
  query: typeof import("@/lib/expense-query");
  suggest: typeof import("@/lib/suggestions-service");
};
const byYearNumber = (year: number, number: string) => m.accounts.listAccounts(U, true, year).find((a) => a.number === number)!;

function save(vendor: string, date: string, accountId: string, suggested: string | null = null) {
  const id = m.expenses.createDraft(U);
  const r = m.expenses.saveExpense(U, id, {
    name: vendor, vendor, date, total: "20.00", paymentMethod: null, purpose: "", reimbursable: true, status: "unsubmitted",
    allocations: [{ accountId, amount: null }], suggestedAccountId: suggested,
  });
  expect(r.ok).toBe(true);
  return id;
}

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-years-"));
  m = {
    accounts: await import("@/lib/accounts"),
    expenses: await import("@/lib/expenses"),
    query: await import("@/lib/expense-query"),
    suggest: await import("@/lib/suggestions-service"),
  };
  (await import("@/db")).getDb();
  m.accounts.applyImport(U, parseChart(CHART_2026).accounts, 2026);
});

describe("pickChartYear", () => {
  it("uses the exact year, else the closest earlier, else the earliest later", () => {
    expect(pickChartYear([2026, 2027], 2027)).toBe(2027);
    expect(pickChartYear([2026, 2027], 2026)).toBe(2026);
    expect(pickChartYear([2026], 2027)).toBe(2026); // new year, chart not imported yet
    expect(pickChartYear([2026, 2028], 2027)).toBe(2026);
    expect(pickChartYear([2026, 2027], 2024)).toBe(2026);
    expect(pickChartYear([], 2026)).toBeNull();
    expect(pickChartYear([0, 2026], 2025)).toBe(2026); // year 0 = unmigrated, ignored
  });
  it("reads the year from a date, falling back to today", () => {
    expect(yearOfDate("2027-03-04")).toBe(2027);
    expect(yearOfDate("", new Date(2030, 0, 1))).toBe(2030);
    expect(yearOfDate("garbage", new Date(2030, 0, 1))).toBe(2030);
  });
});

describe("adding a new year", () => {
  it("copies last year's active accounts, and refuses to copy over an existing year", () => {
    m.accounts.updateAccount(U, byYearNumber(2026, "5720").id, { archived: true });
    expect(m.accounts.copyYear(U, 2026, 2027)).toEqual({ copied: 3 }); // archived 5720 is not copied
    expect(m.accounts.copyYear(U, 2026, 2027)).toHaveProperty("error");
    expect(m.accounts.copyYear(U, 2019, 2028)).toHaveProperty("error");
    m.accounts.updateAccount(U, byYearNumber(2026, "5720").id, { archived: false });
    expect(m.accounts.listChartYears(U).map((y) => [y.year, y.total])).toEqual([[2027, 3], [2026, 4]]);
  });
  it("allows the same number in different years", () => {
    expect(m.accounts.createAccount(U, "5999", "Misc", null, 2026)).toHaveProperty("id");
    expect(m.accounts.createAccount(U, "5999", "Misc", null, 2027)).toHaveProperty("id");
    expect(m.accounts.createAccount(U, "5999", "Misc", null, 2027)).toHaveProperty("error");
  });
});

describe("replacing a year", () => {
  let oldHospitality: string;
  let oldVbs: string;
  beforeAll(() => {
    oldHospitality = byYearNumber(2026, "5603").id;
    oldVbs = byYearNumber(2026, "5720").id;
  });

  it("previews without changing anything", () => {
    const plan = m.accounts.planImport(U, parseChart(CHART_2027).accounts, 2027, "replace");
    expect(plan.fresh.map((a) => a.number)).toEqual(["5800"]);
    expect(plan.renamed).toEqual([{ number: "5603", current: "Hospitality & Hospitality Events", incoming: "Hospitality and Events" }]);
    expect(plan.toArchive.map((a) => a.number).sort()).toEqual(["5999"]); // 5999 is not in the file
    expect(byYearNumber(2027, "5603").name).toBe("Hospitality & Hospitality Events");
  });

  it("'add' mode only adds new numbers", () => {
    const r = m.accounts.applyImport(U, parseChart("5801 Kids\n5603 Something Else").accounts, 2027, "add");
    expect(r).toMatchObject({ added: 1, archived: 0, updated: 0 });
    expect(byYearNumber(2027, "5603").name).toBe("Hospitality & Hospitality Events");
    m.accounts.updateAccount(U, byYearNumber(2027, "5801").id, { archived: true });
  });

  it("'replace' mode updates names, adds, archives the rest, restores returning accounts", () => {
    const r = m.accounts.applyImport(U, parseChart(CHART_2027 + "5801,,Kids\n").accounts, 2027, "replace");
    expect(r).toMatchObject({ added: 1, updated: 1, archived: 1, restored: 1 });
    expect(byYearNumber(2027, "5603").name).toBe("Hospitality and Events");
    expect(byYearNumber(2027, "5800").name).toBe("Youth Ministry");
    expect(byYearNumber(2027, "5999").archivedAt).not.toBeNull();
    expect(byYearNumber(2027, "5801").archivedAt).toBeNull();
  });

  it("leaves last year's chart, and receipts filed under it, untouched", () => {
    expect(byYearNumber(2026, "5603").id).toBe(oldHospitality);
    expect(byYearNumber(2026, "5603").name).toBe("Hospitality & Hospitality Events");
    expect(byYearNumber(2026, "5720").id).toBe(oldVbs);
    expect(byYearNumber(2026, "5720").archivedAt).toBeNull();
    const id = save("Costco", "2026-06-01", oldHospitality);
    const e = m.query.queryExpenses(U, {}).find((x) => x.id === id)!;
    expect(e.allocations[0]).toMatchObject({ number: "5603", name: "Hospitality & Hospitality Events" });
  });
});

describe("across years", () => {
  it("filtering by an account matches the same number in every year", () => {
    const a = save("Aldi", "2026-05-01", byYearNumber(2026, "5603").id);
    const b = save("Aldi", "2027-05-01", byYearNumber(2027, "5603").id);
    const other = save("Aldi", "2027-05-02", byYearNumber(2027, "5420").id);
    for (const pick of [byYearNumber(2026, "5603").id, byYearNumber(2027, "5603").id]) {
      const ids = m.query.queryExpenses(U, parseFilter(new URLSearchParams({ account: pick, vendor: "aldi" }))).map((e) => e.id);
      expect(ids.sort()).toEqual([a, b].sort());
      expect(ids).not.toContain(other);
    }
  });

  it("learned history carries into the new year by account number", async () => {
    for (let i = 0; i < 4; i++) save("Starbucks", `2026-0${i + 1}-10`, byYearNumber(2026, "5607").id);
    const draft = m.expenses.createDraft(U);
    const s = await m.suggest.getSuggestions(U, draft, { vendor: "Starbucks", date: "2027-02-01" });
    expect(s![0]).toMatchObject({ number: "5607", source: "history", accountId: byYearNumber(2027, "5607").id });
    const old = await m.suggest.getSuggestions(U, draft, { vendor: "Starbucks", date: "2026-02-01" });
    expect(old![0].accountId).toBe(byYearNumber(2026, "5607").id);
  });

  it("history for an account missing from the new year is dropped, not mis-mapped", async () => {
    for (let i = 0; i < 4; i++) save("Peter's Paints", `2026-0${i + 1}-15`, byYearNumber(2026, "5720").id);
    const draft = m.expenses.createDraft(U);
    const s = await m.suggest.getSuggestions(U, draft, { vendor: "Peter's Paints", date: "2027-03-01" });
    expect(s!.every((x) => x.number !== "5720")).toBe(true); // 5720 is not in the 2027 chart
  });
});
