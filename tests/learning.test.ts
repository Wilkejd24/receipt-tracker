import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { habitSuggestions, rankUsage, buildPrompt, suggestAccounts, type AccountRef, type LlmRanker, type UsageEntry } from "@/lib/suggest";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 1);
const A = (id: string, number: string, name: string, archived = false): AccountRef => ({ id, number, name, archived });
const ACCTS = [A("yth", "5700", "Youth Events"), A("off", "5420", "Office Supplies"), A("cel", "5110", "Cell Phone"), A("old", "5999", "Retired", true)];
const u = (accountId: string, daysAgo: number): UsageEntry => ({ accountId, at: NOW - daysAgo * DAY });

describe("usage ranking", () => {
  it("ranks the accounts someone files under most, and recent habits beat old ones", () => {
    const entries = [u("yth", 1), u("yth", 2), u("off", 3), u("off", 400), u("off", 410), u("off", 420)];
    expect(rankUsage(entries, ACCTS, NOW)[0].accountId).toBe("yth"); // old office receipts have faded
    expect(rankUsage(entries, ACCTS, NOW).map((r) => r.accountId)).toEqual(["yth", "off"]);
  });
  it("skips archived accounts and uses only the newest receipts", () => {
    expect(rankUsage([u("old", 1)], ACCTS, NOW)).toEqual([]);
    const many = [...Array.from({ length: 60 }, (_, i) => u("yth", i)), ...Array.from({ length: 30 }, (_, i) => u("off", 100 + i))];
    expect(rankUsage(many, ACCTS, NOW).some((r) => r.accountId === "off")).toBe(false);
  });
});

describe("habit suggestions", () => {
  it("needs a few receipts before trusting personal habits, then falls back to the role's habits", () => {
    const peers = [u("cel", 5), u("cel", 6), u("off", 7)];
    const few = habitSuggestions({ own: [u("yth", 1)], peers, accounts: ACCTS, exclude: new Set(), slots: 3, now: NOW });
    expect(few.map((s) => [s.accountId, s.source])).toEqual([["cel", "role"], ["off", "role"]]);
    const own = [u("yth", 1), u("yth", 2), u("off", 3)];
    const mixed = habitSuggestions({ own, peers, accounts: ACCTS, exclude: new Set(), slots: 3, now: NOW });
    expect(mixed.map((s) => [s.accountId, s.source])).toEqual([["yth", "habit"], ["off", "habit"], ["cel", "role"]]);
    expect(mixed[0].reason).toMatch(/2 of your last 3/);
  });
  it("never repeats an excluded account", () => {
    const r = habitSuggestions({ own: [u("yth", 1), u("yth", 2), u("off", 3)], peers: [], accounts: ACCTS, exclude: new Set(["yth"]), slots: 3, now: NOW });
    expect(r.map((s) => s.accountId)).toEqual(["off"]);
  });
  it("fills empty slots when there is no vendor history and no Claude", async () => {
    const r = await suggestAccounts({
      receipt: { vendor: "New Vendor", name: "", totalCents: 100, lineItems: [] }, vendorNormalized: "new vendor",
      accounts: ACCTS, history: [], past: [], usage: [u("yth", 1), u("yth", 2), u("off", 3)], now: NOW,
    });
    expect(r.map((s) => s.accountId)).toEqual(["yth", "off"]);
  });
  it("tells Claude about this person's habits and their role's", async () => {
    let seen: Parameters<LlmRanker>[0] | undefined;
    const llm: LlmRanker = async (i) => { seen = i; return []; };
    await suggestAccounts({
      receipt: { vendor: "X", name: "", totalCents: 1, lineItems: [] }, vendorNormalized: "x", accounts: ACCTS, history: [], past: [],
      usage: [u("yth", 1), u("yth", 2), u("off", 3)], peerUsage: [u("cel", 1)], llm, now: NOW,
    });
    expect(seen!.habits!.mine.map((a) => a.id)).toEqual(["yth", "off"]);
    expect(seen!.habits!.role.map((a) => a.id)).toEqual(["cel"]);
    const p = buildPrompt(seen!.receipt, ACCTS, [], "Youth Pastor", seen!.habits);
    expect(p).toMatch(/files most often under: 5700 Youth Events; 5420 Office Supplies/);
    expect(p).toMatch(/same role often use: 5110 Cell Phone/);
  });
});

describe("per-person learning (database)", () => {
  let m: { acc: typeof import("@/lib/accounts"); exp: typeof import("@/lib/expenses"); svc: typeof import("@/lib/suggestions-service"); db: typeof import("@/db"); schema: typeof import("@/db/schema"); settings: typeof import("@/lib/settings") };
  const ids: Record<string, string> = {};
  const file = (userId: string, vendor: string, number: string) => {
    const id = m.exp.createDraft(userId);
    const r = m.exp.saveExpense(userId, id, { name: vendor, vendor, date: "2026-11-01", total: "10.00", paymentMethod: null, purpose: "", reimbursable: true, status: "unsubmitted", allocations: [{ accountId: ids[number], amount: null }], suggestedAccountId: null });
    expect(r.ok).toBe(true);
  };
  beforeAll(async () => {
    process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-learn-"));
    m = { acc: await import("@/lib/accounts"), exp: await import("@/lib/expenses"), svc: await import("@/lib/suggestions-service"), db: await import("@/db"), schema: await import("@/db/schema"), settings: await import("@/lib/settings") };
    const db = m.db.getDb();
    for (const [n, name] of [["5700", "Youth Events"], ["5420", "Office Supplies"], ["5110", "Cell Phone"]]) m.acc.createAccount("me", n, name, null, 2026);
    for (const a of m.acc.listAccounts("me")) ids[a.number] = a.id;
    for (const id of ["newbie", "outsider"]) {
      db.insert(m.schema.users).values({ id, orgId: "default-org", name: id, email: `${id}@x.org`, passwordHash: "h" }).run();
      db.insert(m.schema.settings).values({ userId: id }).run();
    }
    m.settings.updateSettings("me", { roleTitle: "Youth Pastor" });
    m.settings.updateSettings("newbie", { roleTitle: "  youth  pastor " });
    m.settings.updateSettings("outsider", { roleTitle: "Worship Leader" });
    for (let i = 0; i < 5; i++) file("me", `Vendor ${i}`, "5700");
    file("me", "Staples", "5420");
  });

  it("a brand-new person in the same role starts with what their role files under", async () => {
    const draft = m.exp.createDraft("newbie");
    const r = (await m.svc.getSuggestionsWithFrequent("newbie", draft, { vendor: "Brand New Shop" }))!;
    expect(r.suggestions[0]).toMatchObject({ accountId: ids["5700"], source: "role", number: "5700" });
    expect(r.frequent).toEqual([]); // no personal habits yet
  });
  it("people in a different role do not get that guess", async () => {
    const draft = m.exp.createDraft("outsider");
    const r = (await m.svc.getSuggestionsWithFrequent("outsider", draft, { vendor: "Brand New Shop" }))!;
    expect(r.suggestions).toEqual([]);
  });
  it("each person's own filings take over and show in their most-used list", async () => {
    for (let i = 0; i < 4; i++) file("newbie", `Cell ${i}`, "5110");
    const draft = m.exp.createDraft("newbie");
    const r = (await m.svc.getSuggestionsWithFrequent("newbie", draft, { vendor: "Another New Shop" }))!;
    expect(r.suggestions[0]).toMatchObject({ accountId: ids["5110"], source: "habit" });
    expect(r.frequent[0]).toBe(ids["5110"]);
    const mine = (await m.svc.getSuggestionsWithFrequent("me", m.exp.createDraft("me"), { vendor: "Another New Shop" }))!;
    expect(mine.frequent[0]).toBe(ids["5700"]); // my list is unaffected by newbie's filings
  });
});
