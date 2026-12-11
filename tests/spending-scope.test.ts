import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { parseChart } from "@/lib/accounts-import";

let m: { accounts: typeof import("@/lib/accounts"); expenses: typeof import("@/lib/expenses"); spending: typeof import("@/lib/spending") };
const ids: Record<string, Record<string, string>> = {};

function save(userId: string, vendor: string, date: string, total: string, allocs: { n: string; amount?: string }[]) {
  const id = m.expenses.createDraft(userId);
  const r = m.expenses.saveExpense(userId, id, {
    name: vendor, vendor, date, total, paymentMethod: null, purpose: "", reimbursable: true, status: "unsubmitted",
    allocations: allocs.map((a) => ({ accountId: ids[userId][a.n], amount: a.amount ?? null })), suggestedAccountId: null,
  });
  expect(r.ok).toBe(true);
  return id;
}

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-spend-scope-"));
  const db = (await import("@/db")).getDb();
  const { organizations, users } = await import("@/db/schema");
  db.insert(organizations).values({ id: "org-b", name: "Other Church" }).run();
  db.insert(users).values([
    { id: "alice", name: "Alice A", orgId: "default-org", email: "a@x.org" },
    { id: "bob", name: "", orgId: "default-org", email: "bob@x.org" },
    { id: "carol", name: "Carol C", orgId: "org-b", email: "c@y.org" },
  ]).run();
  m = { accounts: await import("@/lib/accounts"), expenses: await import("@/lib/expenses"), spending: await import("@/lib/spending") };
  for (const u of ["alice", "bob", "carol"]) {
    m.accounts.applyImport(u, parseChart("5420,,Office Supplies\n5603,,Hospitality\n5800,,Youth").accounts, 2026);
    ids[u] = Object.fromEntries(m.accounts.listAccounts(u).map((a) => [a.number, a.id]));
  }
  save("alice", "Costco", "2026-03-01", "100.00", [{ n: "5603", amount: "60" }, { n: "5420", amount: "40" }]); // split
  save("alice", "Aldi", "2026-03-05", "25.00", [{ n: "5603" }]);
  save("bob", "Staples", "2026-03-10", "10.00", [{ n: "5420" }]);
  save("bob", "Youth Camp", "2026-04-10", "50.00", [{ n: "5800" }]);
  save("carol", "Secret", "2026-03-10", "999.00", [{ n: "5603" }]);
  m.expenses.createDraft("alice"); // never counted
});

const ORG = { kind: "org", orgId: "default-org" } as const;
const totalOf = (s: { lines: { number: string; totalCents: number }[] }, n: string) => s.lines.find((l) => l.number === n)?.totalCents;

describe("organization scope", () => {
  it("totals every person in the organization, equal to the sum of each person's own total", () => {
    const all = m.spending.getSpending(ORG, {});
    const mine = (u: string) => m.spending.getSpending({ kind: "user", userId: u }, {});
    expect(all.totalCents).toBe(mine("alice").totalCents + mine("bob").totalCents);
    expect(all.totalCents).toBe(18500);
    expect(all.expenseCount).toBe(4);
    expect(totalOf(all, "5603")).toBe(8500);
  });

  it("never shows another organization's people or dollars", () => {
    const b = m.spending.getSpending({ kind: "org", orgId: "org-b" }, {});
    expect(b.totalCents).toBe(99900);
    expect(b.lines.flatMap((l) => l.items.map((i) => i.person))).toEqual(["Carol C"]);
    expect(JSON.stringify(m.spending.getSpending(ORG, {}))).not.toContain("Secret");
  });

  it("names each receipt's owner (email when no name) and its userId, and honours the date range", () => {
    const s = m.spending.getSpending(ORG, { from: "2026-03-08", to: "2026-04-30" });
    const items = s.lines.flatMap((l) => l.items);
    expect(items.map((i) => [i.vendor, i.person, i.userId]).sort()).toEqual([["Staples", "bob@x.org", "bob"], ["Youth Camp", "bob@x.org", "bob"]]);
    expect(m.spending.getSpending({ kind: "user", userId: "alice" }, {}).lines[0].items[0].person).toBeUndefined();
  });
});

describe("organization scope limited to accounts", () => {
  it("counts only allocations to the listed accounts, with a split receipt across an included and an excluded account", () => {
    const s = m.spending.getSpending({ ...ORG, accountNumbers: ["5420"] }, {});
    expect(s.lines.map((l) => [l.number, l.totalCents, l.count])).toEqual([["5420", 5000, 2]]); // Costco's 40.00 share + Staples 10.00
    expect(s.totalCents).toBe(5000);
    expect(s.expenseCount).toBe(2);
    expect(s.lines[0].items.find((i) => i.vendor === "Costco")).toMatchObject({ amountCents: 4000, splitOfCents: 10000 });
  });

  it("returns nothing for an empty list or accounts nobody used, and never drafts", () => {
    expect(m.spending.getSpending({ ...ORG, accountNumbers: [] }, {})).toEqual({ totalCents: 0, expenseCount: 0, lines: [] });
    expect(m.spending.getSpending({ ...ORG, accountNumbers: ["9999"] }, {}).expenseCount).toBe(0);
    expect(m.spending.getSpending({ ...ORG, accountNumbers: ["5603", "5800"] }, {}).expenseCount).toBe(3);
  });
});
