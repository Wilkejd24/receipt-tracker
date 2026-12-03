import { describe, expect, it } from "vitest";
import { centsToInput, formatCents, parseCents } from "@/lib/money";
import { checkTotals } from "@/lib/totals";
import { normalizeVendor } from "@/lib/vendor";
import { extractWithRetry, parseToolInput, mockExtractor } from "@/lib/extract";
import { detectKind } from "@/lib/files";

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
    expect(() => parseToolInput({ vendor: 5 })).toThrow();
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
