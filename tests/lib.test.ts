import { beforeAll, describe, expect, it, vi } from "vitest";

// Before any import opens the database: point it at a throwaway folder (the db module reads DATA_DIR on load).
await vi.hoisted(async () => {
  const [{ default: f }, { default: o }, { default: p }] = await Promise.all([import("node:fs"), import("node:os"), import("node:path")]);
  process.env.DATA_DIR = f.mkdtempSync(p.join(o.tmpdir(), "rt-lib-"));
});
import { centsToInput, formatCents, parseCents } from "@/lib/money";
import { checkTotals } from "@/lib/totals";
import { normalizeVendor } from "@/lib/vendor";
import { extractWithRetry, parseToolInput, mockExtractor } from "@/lib/extract";
import { detectKind } from "@/lib/files";
import { MAX_FILTER_IDS, describeFilter, filterToParams, parseFilter, parseIds } from "@/lib/filters";

describe("money", () => {
  it("parses and formats", () => {
    expect(parseCents("$1,234.5")).toBe(123450);
    expect(parseCents("14.27")).toBe(1427);
    expect(parseCents(14.27)).toBe(1427);
    expect(parseCents("abc")).toBeNull();
    expect(parseCents("")).toBeNull();
    expect(formatCents(123456)).toBe("$1,234.56");
    expect(centsToInput(5)).toBe("0.05");
  });
});

describe("normalizeVendor", () => {
  it.each([
    ["STARBUCKS #2231", "starbucks"],
    ["Starbucks", "starbucks"],
    ["STARBUCKS #2231 CHICAGO IL", "starbucks"],
    ["Jewel-Osco 3344", "jewel osco"],
    ["The Home Depot, Inc.", "home depot"],
  ])("%s -> %s", (a, b) => expect(normalizeVendor(a)).toBe(b));
});

describe("checkTotals", () => {
  it("passes when items + tax + tip match", () => {
    const r = checkTotals({ lineItemsCents: [970, 350], taxCents: 107, tipCents: null, totalCents: 1427 });
    expect(r.mismatch).toBe(false);
  });
  it("tolerates a few cents of rounding", () => {
    expect(checkTotals({ lineItemsCents: [1000], taxCents: 0, tipCents: null, totalCents: 1001 }).mismatch).toBe(false);
  });
  it("flags real mismatches and reports the difference", () => {
    const r = checkTotals({ lineItemsCents: [1000], taxCents: 100, tipCents: null, totalCents: 2000 });
    expect(r.mismatch).toBe(true);
    expect(r.diffCents).toBe(-900);
  });
  it("is unchecked when data is missing", () => {
    expect(checkTotals({ lineItemsCents: [], taxCents: null, tipCents: null, totalCents: 500 }).checked).toBe(false);
  });
  it("uses subtotal when there are no line items", () => {
    expect(checkTotals({ lineItemsCents: [], subtotalCents: 1320, taxCents: 107, tipCents: null, totalCents: 1427 }).mismatch).toBe(false);
  });
});

describe("extraction", () => {
  it("validates the tool output", async () => {
    const good = await mockExtractor({ files: [] });
    expect(parseToolInput(good).vendor).toBe("Starbucks");
    expect(() => parseToolInput(null)).toThrow();
  });
  it("tolerates sloppy model output", () => {
    const x = parseToolInput({
      vendor: "Pixel Painters", date: "2026-11-30", subtotal: "$590.00", tax: null, tip: undefined, total: "590",
      currency: "USD", payment_method: "Visa", card_last4: 3121,
      line_items: [{ description: "Unlimited Graphics PRO", qty: "1", amount: "$590.00" }], suggested_name: null,
    });
    expect(x.total).toBe(590);
    expect(x.subtotal).toBe(590);
    expect(x.card_last4).toBe("3121");
    expect(x.line_items[0].amount).toBe(590);
    expect(x.confidence.total).toBe("low");
  });
  it("retries then succeeds", async () => {
    let n = 0;
    const flaky = async () => { if (++n < 3) throw new Error("timeout"); return mockExtractor({ files: [] }); };
    const out = await extractWithRetry({ files: [] }, flaky, 3, 1);
    expect(out.attempts).toBe(3);
  });
  it("throws after the last attempt", async () => {
    await expect(extractWithRetry({ files: [] }, async () => { throw new Error("x"); }, 2, 1)).rejects.toThrow("x");
  });
});

describe("detectKind", () => {
  it("detects by magic bytes, not extension", () => {
    expect(detectKind("a.txt", "", Buffer.from("%PDF-1.4....."))?.kind).toBe("pdf");
    expect(detectKind("a.png", "", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))?.ext).toBe("jpg");
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic"), Buffer.alloc(4)]);
    expect(detectKind("IMG_1.HEIC", "", heic)?.ext).toBe("heic");
    expect(detectKind("x.exe", "", Buffer.from("MZ..........."))).toBeNull();
  });
});

describe("ids filter", () => {
  const a = "0b6f2a4e-1111-4c4c-9a9a-000000000001";
  const b = "0b6f2a4e-1111-4c4c-9a9a-000000000002";
  it("parses a comma list, dropping bad and repeated ids", () => {
    expect(parseIds(` ${a},${b},${a},,bad id,'; drop table,x/y`)).toEqual([a, b]);
    expect(parseFilter(new URLSearchParams(`status=unsubmitted&ids=${a},${b}`))).toEqual({ status: "unsubmitted", ids: [a, b] });
    expect(parseFilter({ ids: `${a}` }).ids).toEqual([a]);
  });
  it("caps the list", () => {
    const many = Array.from({ length: MAX_FILTER_IDS + 50 }, (_, i) => `id-${i}`).join(",");
    expect(parseIds(many)).toHaveLength(MAX_FILTER_IDS);
  });
  it("an ids param with nothing valid matches nothing rather than everything", () => {
    expect(parseFilter(new URLSearchParams("ids=")).ids).toEqual([]);
    expect(parseFilter(new URLSearchParams("ids=%3B%3B")).ids).toEqual([]);
    expect(parseFilter(new URLSearchParams("status=unsubmitted")).ids).toBeUndefined();
  });
  it("round-trips and describes", () => {
    expect(filterToParams({ ids: [a, b] }).get("ids")).toBe(`${a},${b}`);
    expect(describeFilter({ status: "unsubmitted", ids: [a, b] })).toBe("status unsubmitted; 2 selected expenses");
  });

  describe("against the database", () => {
    let E: typeof import("@/lib/expenses");
    let Q: typeof import("@/lib/expense-query");
    const save = (user: string, vendor: string) => {
      const id = E.createDraft(user);
      const r = E.saveExpense(user, id, { name: vendor, vendor, date: "2026-12-01", total: "10", paymentMethod: null, purpose: "", reimbursable: false, status: "unsubmitted", allocations: [], suggestedAccountId: null });
      expect(r.ok).toBe(true);
      return id;
    };
    beforeAll(async () => {
      E = await import("@/lib/expenses");
      Q = await import("@/lib/expense-query");
      const { getDb } = await import("@/db");
      const { organizations, users } = await import("@/db/schema");
      getDb().insert(organizations).values({ id: "other-org", name: "Other" }).run();
      getDb().insert(users).values({ id: "someone-else", orgId: "other-org", email: "else@other.org", passwordHash: "h", role: "user" }).run();
    });
    it("returns only the ticked expenses and ignores another person's id", () => {
      const mine = ["A", "B", "C", "D", "E"].map((v) => save("me", v));
      const theirs = save("someone-else", "Theirs");
      const f = parseFilter(new URLSearchParams(`status=unsubmitted&ids=${[mine[0], mine[2], mine[4], theirs].join(",")}`));
      expect(Q.queryExpenses("me", f).map((e) => e.id).sort()).toEqual([mine[0], mine[2], mine[4]].sort());
      expect(Q.queryExpenses("me", parseFilter(new URLSearchParams("ids=;"))).length).toBe(0);
    });
  });
});

describe("hand-in query", () => {
  it("lists the ticked ids under the limit", async () => {
    const { handInQuery } = await import("@/lib/hand-in");
    expect(handInQuery(["a", "b"], ["a", "b", "c"])).toEqual({ query: "status=unsubmitted&ids=a,b" });
    expect(parseFilter(new URLSearchParams((handInQuery(["a", "b"], ["a", "b", "c"]) as { query: string }).query)).ids).toEqual(["a", "b"]);
  });
  it("falls back to all unsubmitted only when every one is ticked", async () => {
    const { handInQuery } = await import("@/lib/hand-in");
    const all = ["a", "b", "c"];
    expect(handInQuery(all, all, 2)).toEqual({ query: "status=unsubmitted" });
    expect(handInQuery(["a", "b", "c"], [...all, "d"], 2)).toEqual({ error: "Hand in up to 2 at a time." });
    expect(handInQuery([], all)).toHaveProperty("error");
  });
  it("splits church card and pay-me-back", async () => {
    const { handInTotals } = await import("@/lib/hand-in");
    expect(handInTotals([{ totalCents: 1427, reimbursable: false }, { totalCents: 4188, reimbursable: true }, { totalCents: null, reimbursable: true }])).toEqual({ cardCents: 1427, ownCents: 4188, totalCents: 5615 });
  });
});
