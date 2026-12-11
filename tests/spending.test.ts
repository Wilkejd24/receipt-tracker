import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { parseChart } from "@/lib/accounts-import";

const U = "me";
let m: { accounts: typeof import("@/lib/accounts"); expenses: typeof import("@/lib/expenses"); spending: typeof import("@/lib/spending"); core: typeof import("@/lib/spending-core") };
const ids: Record<string, string> = {};

function save(vendor: string, date: string | null, total: string, allocs: { n: string; amount?: string }[], year = 2026) {
  const id = m.expenses.createDraft(U);
  const r = m.expenses.saveExpense(U, id, {
    name: vendor, vendor, date: date ?? "", total, paymentMethod: null, purpose: "", reimbursable: true, status: "unsubmitted",
    allocations: allocs.map((a) => ({ accountId: ids[`${year}:${a.n}`] ?? "", amount: a.amount ?? null })).filter((a) => a.accountId), suggestedAccountId: null,
  });
  expect(r.ok).toBe(true);
  return id;
}

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-spend-"));
  (await import("@/db")).getDb();
  m = { accounts: await import("@/lib/accounts"), expenses: await import("@/lib/expenses"), spending: await import("@/lib/spending"), core: await import("@/lib/spending-core") };
  m.accounts.applyImport(U, parseChart("5420,,Office Supplies\n5603,,Hospitality\n5607,,Relational Ministry").accounts, 2026);
  m.accounts.applyImport(U, parseChart("5603,,Hospitality and Events\n5800,,Youth").accounts, 2027);
  for (const a of m.accounts.listAccounts(U)) ids[`${a.chartYear}:${a.number}`] = a.id;
});

describe("spending by account line", () => {
  it("totals each line, splits count each line's share, and lines sort biggest first", () => {
    save("Costco", "2026-03-01", "100.00", [{ n: "5603", amount: "60" }, { n: "5420", amount: "40" }]);
    save("Aldi", "2026-03-05", "25.50", [{ n: "5603" }]);
    save("Staples", "2026-04-01", "10.00", [{ n: "5420" }]);
    const s = m.spending.getSpending({ kind: "user", userId: U }, {});
    expect(s.lines.map((l) => [l.number, l.totalCents, l.count])).toEqual([["5603", 8550, 2], ["5420", 5000, 2]]);
    expect(s.totalCents).toBe(13550);
    expect(s.expenseCount).toBe(3);
    const split = s.lines[0].items.find((i) => i.vendor === "Costco")!;
    expect(split).toMatchObject({ amountCents: 6000, splitOfCents: 10000 });
    expect(s.lines[0].items.find((i) => i.vendor === "Aldi")!.splitOfCents).toBeNull();
  });

  it("filters by time frame", () => {
    const s = m.spending.getSpending({ kind: "user", userId: U }, { from: "2026-04-01", to: "2026-04-30" });
    expect(s.lines.map((l) => [l.number, l.totalCents])).toEqual([["5420", 1000]]);
    expect(m.spending.getSpending({ kind: "user", userId: U }, { from: "2030-01-01" }).lines).toEqual([]);
  });

  it("puts expenses with no account under 'No account'", () => {
    save("Mystery", "2026-05-01", "7.00", []);
    const s = m.spending.getSpending({ kind: "user", userId: U }, { from: "2026-05-01", to: "2026-05-31" });
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0]).toMatchObject({ key: "~none", name: "No account", totalCents: 700 });
  });

  it("adds the same account number across years and shows the newest name", () => {
    save("Kroger", "2027-02-01", "40.00", [{ n: "5603" }], 2027);
    const s = m.spending.getSpending({ kind: "user", userId: U }, { from: "2026-03-01", to: "2027-12-31" });
    const line = s.lines.find((l) => l.number === "5603")!;
    expect(line.totalCents).toBe(8550 + 4000);
    expect(line.name).toBe("Hospitality and Events");
    expect(s.lines.filter((l) => l.number === "5603")).toHaveLength(1);
  });

  it("never includes drafts or other users' data", () => {
    m.expenses.createDraft(U); // an unsaved draft
    const before = m.spending.getSpending({ kind: "user", userId: U }, {}).expenseCount;
    expect(before).toBe(5);
    expect(m.spending.getSpending({ kind: "user", userId: "someone-else" }, {}).lines).toEqual([]);
  });
});

describe("pie slices", () => {
  const line = (key: string, cents: number) => ({ key, number: key, name: `Line ${key}`, totalCents: cents, count: 1, items: [] });
  it("gives each line a color in order, with shares that add to 1", () => {
    const s = m.core.pieSlices([line("1", 600), line("2", 300), line("3", 100)]);
    expect(s.map((x) => x.color)).toEqual([0, 1, 2]);
    expect(s.map((x) => x.share)).toEqual([0.6, 0.3, 0.1]);
  });
  it("folds everything past the 7th largest into a single Other slice (8 slices max)", () => {
    const lines = Array.from({ length: 12 }, (_, i) => line(String(i), 1200 - i * 10));
    const s = m.core.pieSlices(lines);
    expect(s).toHaveLength(8);
    expect(s[7]).toMatchObject({ key: "~other", color: "other", label: "Other (5 lines)" });
    expect(s.reduce((t, x) => t + x.share, 0)).toBeCloseTo(1, 10);
    expect(m.core.colorFor(lines, "0")).toBe(0);
    expect(m.core.colorFor(lines, "11")).toBe("other");
  });
  it("leaves refunds and zero lines out of the wheel", () => {
    const s = m.core.pieSlices([line("a", 500), line("b", -100), line("c", 0)]);
    expect(s.map((x) => x.key)).toEqual(["a"]);
    expect(m.core.pieSlices([line("b", -100)])).toEqual([]);
  });
  it("describes ranges", () => {
    expect(m.core.describeRange()).toBe("All time");
    expect(m.core.describeRange("2026-01-01", "2026-12-31")).toBe("Jan 1, 2026 – Dec 31, 2026");
  });
});
