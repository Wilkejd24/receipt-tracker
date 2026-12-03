import { describe, expect, it } from "vitest";
import {
  buildPrompt, parseLlmSuggestions, pickExamples, rankFromHistory, suggestAccounts,
  type AccountRef, type HistoryEntry, type LlmRanker,
} from "@/lib/suggest";
import { CORRECTION_WEIGHT, entryWeight, HALF_LIFE_DAYS } from "@/lib/suggest/history";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 1);
const acct = (id: string, number: string, name: string, archived = false): AccountRef => ({ id, number, name, archived });
const ACCOUNTS = [acct("h", "5603", "Hospitality & Hospitality Events"), acct("o", "5420", "General Office Supplies"), acct("k", "5315", "Kitchen Supplies"), acct("old", "5999", "Retired", true)];
const h = (accountId: string, daysAgo: number, correction = false, vendor = "jewel osco", display = "Jewel-Osco"): HistoryEntry => ({
  vendorNormalized: vendor, vendorDisplay: display, accountId, at: NOW - daysAgo * DAY, correction,
});

describe("entryWeight", () => {
  it("halves every half-life and doubles corrections", () => {
    expect(entryWeight(h("h", 0), NOW)).toBeCloseTo(1);
    expect(entryWeight(h("h", HALF_LIFE_DAYS), NOW)).toBeCloseTo(0.5);
    expect(entryWeight(h("h", 0, true), NOW)).toBeCloseTo(CORRECTION_WEIGHT);
  });
});

describe("rankFromHistory", () => {
  it("is strong with 9 of 10 under one account and writes the reason", () => {
    const hist = [...Array.from({ length: 9 }, (_, i) => h("h", i * 3)), h("o", 40)];
    const r = rankFromHistory(hist, "jewel osco", ACCOUNTS, NOW);
    expect(r.strong).toBe(true);
    expect(r.ranked[0].accountId).toBe("h");
    expect(r.ranked[0].reason).toBe("You filed 9 of your last 10 Jewel-Osco receipts under 5603 Hospitality & Hospitality Events");
  });
  it("is not strong with too little evidence", () => {
    expect(rankFromHistory([h("h", 1)], "jewel osco", ACCOUNTS, NOW).strong).toBe(false);
  });
  it("is not strong when the choices are split", () => {
    const hist = [h("h", 1), h("h", 2), h("o", 1), h("o", 2), h("k", 3)];
    expect(rankFromHistory(hist, "jewel osco", ACCOUNTS, NOW).strong).toBe(false);
  });
  it("lets recent corrections outweigh older habits", () => {
    const hist = [h("h", 300), h("h", 310), h("h", 320), h("o", 2, true), h("o", 5, true)];
    const r = rankFromHistory(hist, "jewel osco", ACCOUNTS, NOW);
    expect(r.ranked[0].accountId).toBe("o");
  });
  it("never suggests archived accounts and ignores other vendors", () => {
    const hist = [h("old", 1), h("old", 2), h("old", 3), h("h", 1, false, "starbucks", "Starbucks")];
    const r = rankFromHistory(hist, "jewel osco", ACCOUNTS, NOW);
    expect(r.ranked).toEqual([]);
  });
  it("returns nothing for an empty vendor", () => {
    expect(rankFromHistory([h("h", 1, false, "", "")], "", ACCOUNTS, NOW).ranked).toEqual([]);
  });
});

describe("parseLlmSuggestions", () => {
  it("maps numbers to ids, drops unknown/archived/duplicate ones, caps at 3", () => {
    const out = parseLlmSuggestions({ suggestions: [
      { account_number: "5603", reason: "Food for an event" }, { account_number: "9999", reason: "x" },
      { account_number: "5999", reason: "archived" }, { account_number: "5603", reason: "dup" },
      { account_number: " 5420 ", reason: "supplies" }, { account_number: 5315, reason: "kitchen" },
    ] }, ACCOUNTS);
    expect(out.map((o) => o.accountId)).toEqual(["h", "o", "k"]);
  });
  it("returns [] on garbage", () => {
    expect(parseLlmSuggestions({ nope: 1 }, ACCOUNTS)).toEqual([]);
    expect(parseLlmSuggestions(null, ACCOUNTS)).toEqual([]);
  });
});

describe("prompt + examples", () => {
  it("lists only active accounts and the examples", () => {
    const p = buildPrompt({ vendor: "Costco", name: "Costco, $50.00", totalCents: 5000, lineItems: ["Water"] }, ACCOUNTS,
      [{ vendor: "Costco", name: "n", accountNumber: "5603", accountName: "Hospitality", totalCents: 4000 }]);
    expect(p).toContain("5603 | Hospitality & Hospitality Events");
    expect(p).not.toContain("5999");
    expect(p).toContain("Costco ($40.00) -> 5603 Hospitality");
  });
  it("prefers similar vendors", () => {
    const past = [
      { vendor: "Office Depot", name: "paper", accountNumber: "5420", accountName: "Office", totalCents: 1 },
      { vendor: "Costco Wholesale", name: "snacks", accountNumber: "5603", accountName: "Hosp", totalCents: 1 },
    ];
    expect(pickExamples(past, "Costco", "Costco, $9", 1)[0].vendor).toBe("Costco Wholesale");
  });
});

describe("suggestAccounts", () => {
  const base = { receipt: { vendor: "Jewel-Osco", name: "n", totalCents: 100, lineItems: [] }, vendorNormalized: "jewel osco", accounts: ACCOUNTS, past: [], now: NOW };
  const strongHist = Array.from({ length: 6 }, (_, i) => h("h", i));

  it("skips Claude when history is strong", async () => {
    let called = false;
    const llm: LlmRanker = async () => { called = true; return []; };
    const r = await suggestAccounts({ ...base, history: strongHist, llm });
    expect(called).toBe(false);
    expect(r[0].source).toBe("history");
  });
  it("asks Claude when there is no history", async () => {
    const llm: LlmRanker = async () => [{ accountId: "k", reason: "Groceries for the kitchen" }];
    const r = await suggestAccounts({ ...base, history: [], llm });
    expect(r).toEqual([{ accountId: "k", reason: "Groceries for the kitchen", source: "claude", score: 1 }]);
  });
  it("fills remaining slots from weak history after Claude", async () => {
    const llm: LlmRanker = async () => [{ accountId: "k", reason: "kitchen" }];
    const r = await suggestAccounts({ ...base, history: [h("o", 1), h("h", 2)], llm });
    expect(r.map((s) => s.accountId)).toEqual(["k", "o", "h"]);
  });
  it("falls back to history when Claude throws, and to [] with nothing", async () => {
    const llm: LlmRanker = async () => { throw new Error("timeout"); };
    expect((await suggestAccounts({ ...base, history: [h("o", 1)], llm }))[0].accountId).toBe("o");
    expect(await suggestAccounts({ ...base, history: [], llm })).toEqual([]);
  });
  it("ignores Claude answers for unknown accounts", async () => {
    const llm: LlmRanker = async () => [{ accountId: "ghost", reason: "?" }];
    expect(await suggestAccounts({ ...base, history: [], llm })).toEqual([]);
  });
  it("returns [] when there are no accounts", async () => {
    expect(await suggestAccounts({ ...base, accounts: [], history: [] })).toEqual([]);
  });
});
