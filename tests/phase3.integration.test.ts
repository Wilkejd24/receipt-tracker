import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const CHART = `Expenses,,
,,
5600,,Hospitality & Relational Expense
5603,,Hospitality & Hospitality Events
5607,,Relational Ministry - Pastor for Discipleship
5650,,Adult Discipleship Expenses
5651,,Group Materials
`;

let m: {
  accounts: typeof import("@/lib/accounts");
  expenses: typeof import("@/lib/expenses");
  suggest: typeof import("@/lib/suggestions-service");
  parse: typeof import("@/lib/accounts-import");
  db: typeof import("@/db");
  schema: typeof import("@/db/schema");
};
const U = "me";
const ids: Record<string, string> = {};

function save(over: Partial<import("@/lib/expenses").SaveInput> & { vendor: string }) {
  const id = m.expenses.createDraft(U);
  const r = m.expenses.saveExpense(U, id, {
    name: over.vendor, date: "2026-12-01", total: "20.00", paymentMethod: null, purpose: "", reimbursable: true,
    status: "unsubmitted", allocations: [], suggestedAccountId: null, ...over,
  });
  return { id, r };
}

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-test-"));
  m = {
    accounts: await import("@/lib/accounts"),
    expenses: await import("@/lib/expenses"),
    suggest: await import("@/lib/suggestions-service"),
    parse: await import("@/lib/accounts-import"),
    db: await import("@/db"),
    schema: await import("@/db/schema"),
  };
  m.db.getDb(); // runs migrations + seeds the user
  m.accounts.applyImport(U, m.parse.parseChart(CHART).accounts, 2026);
  for (const a of m.accounts.listAccounts(U)) ids[a.number] = a.id;
});

describe("accounts", () => {
  it("imports once and never overwrites existing accounts", () => {
    expect(Object.keys(ids)).toHaveLength(5);
    m.accounts.updateAccount(U, ids["5603"], { name: "My renamed account" });
    const again = m.accounts.applyImport(U, m.parse.parseChart(CHART).accounts, 2026);
    expect(again.added).toBe(0);
    expect(m.accounts.listAccounts(U).find((a) => a.number === "5603")?.name).toBe("My renamed account");
  });
  it("rejects duplicate numbers and empty names", () => {
    expect(m.accounts.createAccount(U, "5603", "x", null, 2026)).toHaveProperty("error");
    expect(m.accounts.updateAccount(U, ids["5603"], { name: " " })).toHaveProperty("error");
  });
});

describe("saving with allocations", () => {
  it("accepts a single account without needing an amount", () => {
    expect(save({ vendor: "Solo", allocations: [{ accountId: ids["5603"], amount: null }] }).r.ok).toBe(true);
  });
  it("accepts a split that adds up and stores the amounts", () => {
    const { id, r } = save({ vendor: "Costco", total: "100.00", allocations: [{ accountId: ids["5603"], amount: "60" }, { accountId: ids["5651"], amount: "40.00" }] });
    expect(r.ok).toBe(true);
    expect(m.expenses.getExpense(U, id)!.allocations.map((a) => a.amountCents)).toEqual([6000, 4000]);
  });
  it("rejects a split that does not add up, with a clear message", () => {
    const r = save({ vendor: "Costco", total: "100.00", allocations: [{ accountId: ids["5603"], amount: "60" }, { accountId: ids["5651"], amount: "30" }] }).r;
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect((r as { error: string }).error).toContain("$90.00");
  });
  it("rejects the same account twice, unknown accounts, and splits with no total", () => {
    expect(save({ vendor: "x", total: "10", allocations: [{ accountId: ids["5603"], amount: "5" }, { accountId: ids["5603"], amount: "5" }] }).r.ok).toBe(false);
    expect(save({ vendor: "x", allocations: [{ accountId: "nope", amount: null }] }).r.ok).toBe(false);
    expect(save({ vendor: "x", total: "", allocations: [{ accountId: ids["5603"], amount: "5" }, { accountId: ids["5651"], amount: "5" }] }).r.ok).toBe(false);
  });
  it("shows the account (or split) on the list", () => {
    const labels = m.expenses.listExpenses(U).map((e) => e.accountLabel);
    expect(labels).toContain("5603 My renamed account");
    expect(labels).toContain("Split: 5603, 5651");
  });
});

describe("learning", () => {
  it("after a few Starbucks receipts filed to 5607, suggests it from history without Claude", async () => {
    for (let i = 0; i < 4; i++) {
      save({ vendor: `STARBUCKS #22${i}`, allocations: [{ accountId: ids["5607"], amount: null }] });
    }
    const draft = m.expenses.createDraft(U);
    const s = await m.suggest.getSuggestions(U, draft, { vendor: "Starbucks" });
    expect(s![0]).toMatchObject({ accountId: ids["5607"], source: "history", number: "5607" });
    expect(s![0].reason).toMatch(/4 of your last 4/);
  });
  it("records accept vs change, and re-saving does not double count", () => {
    const { id } = save({ vendor: "Jewel", allocations: [{ accountId: ids["5603"], amount: null }], suggestedAccountId: ids["5603"] });
    const rows = () => m.db.getDb().select().from(m.schema.accountChoices).all().filter((c) => c.expenseId === id);
    expect(rows().map((c) => c.accepted)).toEqual([true]);
    m.expenses.saveExpense(U, id, {
      name: "Jewel", vendor: "Jewel", date: "2026-12-01", total: "20", paymentMethod: null, purpose: "", reimbursable: true,
      status: "unsubmitted", allocations: [{ accountId: ids["5651"], amount: null }], suggestedAccountId: ids["5603"],
    });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ chosenAccountId: ids["5651"], accepted: false });
  });
  it("never suggests an archived account", async () => {
    m.accounts.updateAccount(U, ids["5607"], { archived: true });
    const draft = m.expenses.createDraft(U);
    const s = await m.suggest.getSuggestions(U, draft, { vendor: "Starbucks" });
    expect(s!.some((x) => x.accountId === ids["5607"])).toBe(false);
  });
});
