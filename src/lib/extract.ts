import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

export const DEFAULT_MODEL = "claude-sonnet-5-5";
export const EXTRACT_TIMEOUT_MS = 60_000;
export const EXTRACT_ATTEMPTS = 3;

// Be forgiving about the model's output: numbers may arrive as "$14.27", confidences may be missing.
const conf = z.enum(["high", "medium", "low"]).catch("low");
const num = z.preprocess((v) => {
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/[$,\s]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return v === undefined || (typeof v === "number" && !Number.isFinite(v)) ? null : v;
}, z.number().nullable());
const str = z.preprocess((v) => (v === undefined || v === "" ? null : typeof v === "number" ? String(v) : v), z.string().nullable());

export const extractionSchema = z.object({
  vendor: str,
  date: str, // YYYY-MM-DD
  subtotal: num,
  tax: num,
  tip: num,
  total: num,
  currency: str,
  payment_method: str,
  card_last4: str,
  line_items: z.array(z.object({ description: z.preprocess((v) => (v == null ? "" : String(v)), z.string()), qty: num, amount: num })).catch([]),
  suggested_name: str,
  confidence: z
    .object({
      vendor: conf, date: conf, subtotal: conf, tax: conf, tip: conf, total: conf,
      payment_method: conf, card_last4: conf, line_items: conf,
    })
    .catch({ vendor: "low", date: "low", subtotal: "low", tax: "low", tip: "low", total: "low", payment_method: "low", card_last4: "low", line_items: "low" }),
});
export type Extraction = z.infer<typeof extractionSchema>;

export const TOOL = {
  name: "record_receipt",
  description: "Record the data read from the receipt. Use null for anything not visible. Never guess.",
  input_schema: {
    type: "object" as const,
    required: ["vendor", "date", "subtotal", "tax", "tip", "total", "currency", "payment_method", "card_last4", "line_items", "suggested_name", "confidence"],
    properties: {
      vendor: { type: ["string", "null"], description: "Merchant name as a person would write it (e.g. 'Starbucks')" },
      date: { type: ["string", "null"], description: "Transaction date, YYYY-MM-DD" },
      subtotal: { type: ["number", "null"], description: "Dollars" },
      tax: { type: ["number", "null"] },
      tip: { type: ["number", "null"] },
      total: { type: ["number", "null"], description: "Final amount charged" },
      currency: { type: ["string", "null"], description: "ISO code, e.g. USD" },
      payment_method: { type: ["string", "null"], description: "e.g. Visa, Mastercard, Cash, Amex" },
      card_last4: { type: ["string", "null"], description: "Last 4 digits of card if visible" },
      line_items: {
        type: "array",
        items: {
          type: "object",
          required: ["description", "qty", "amount"],
          properties: { description: { type: "string" }, qty: { type: ["number", "null"] }, amount: { type: ["number", "null"] } },
        },
      },
      suggested_name: { type: ["string", "null"], description: "Short expense name: the vendor only, e.g. 'Starbucks' (no amount)" },
      confidence: {
        type: "object",
        description: "high = clearly legible, medium = somewhat unsure, low = hard to read or inferred; use low for null fields",
        required: ["vendor", "date", "subtotal", "tax", "tip", "total", "payment_method", "card_last4", "line_items"],
        properties: Object.fromEntries(
          ["vendor", "date", "subtotal", "tax", "tip", "total", "payment_method", "card_last4", "line_items"].map((k) => [k, { type: "string", enum: ["high", "medium", "low"] }]),
        ),
      },
    },
  },
};

export interface ExtractInput {
  files: { mime: string; data: Buffer }[]; // JPEG/PNG images or a PDF
}

export interface Extractor {
  (input: ExtractInput): Promise<Extraction>;
}

export function getModel() {
  return process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
}

export function extractionAvailable() {
  return Boolean(process.env.ANTHROPIC_API_KEY) || process.env.EXTRACT_MOCK === "1";
}

/** Parse + validate the tool input. Throws on a malformed response. */
export function parseToolInput(input: unknown): Extraction {
  return extractionSchema.parse(input);
}

export function buildContent(input: ExtractInput): Anthropic.ContentBlockParam[] {
  const blocks: Anthropic.ContentBlockParam[] = input.files.map((f) =>
    f.mime === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: f.data.toString("base64") } }
      : { type: "image", source: { type: "base64", media_type: f.mime as "image/jpeg" | "image/png", data: f.data.toString("base64") } },
  );
  blocks.push({
    type: "text",
    text:
      "These are pages/images of ONE purchase receipt (possibly an itemized receipt plus a card slip). " +
      "You MUST respond by calling the record_receipt tool exactly once, with no other text. Amounts are plain dollar numbers. " +
      "Use null for anything not visible; do not guess or compute missing values. " +
      "Dates must be YYYY-MM-DD (assume the current year only if the year is missing). " +
      "The vendor is the seller/merchant, never the \"Bill to\" customer. The transaction date is the date paid/purchased, not a service period or due date. " +
      "The total is the amount actually paid. For invoices/receipts, ignore invoice and receipt numbers.",
  });
  return blocks;
}

async function callClaude(input: ExtractInput): Promise<Extraction> {
  const client = new Anthropic({ timeout: EXTRACT_TIMEOUT_MS, maxRetries: 0 });
  const res = await client.messages.create({
    model: getModel(),
    max_tokens: 2000,
    tools: [TOOL],
    // Some models reject forced tool use; "auto" plus an explicit instruction works everywhere.
    tool_choice: { type: "auto" },
    messages: [{ role: "user", content: buildContent(input) }],
  });
  const block = res.content.find((b) => b.type === "tool_use");
  if (!block || block.type !== "tool_use") throw new Error("No structured result from model");
  return parseToolInput(block.input);
}

/** Deterministic fixture used when EXTRACT_MOCK=1 (tests, demos without an API key). */
export const mockExtractor: Extractor = async () => ({
  vendor: "Starbucks", date: new Date().toISOString().slice(0, 10), subtotal: 13.2, tax: 1.07, tip: null, total: 14.27,
  currency: "USD", payment_method: "Visa", card_last4: "4242",
  line_items: [{ description: "Latte", qty: 2, amount: 9.7 }, { description: "Croissant", qty: 1, amount: 3.5 }],
  suggested_name: "Starbucks",
  confidence: { vendor: "high", date: "high", subtotal: "high", tax: "high", tip: "low", total: "high", payment_method: "medium", card_last4: "medium", line_items: "high" },
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Retries with backoff; the last error is thrown. */
export async function extractWithRetry(
  input: ExtractInput,
  extractor: Extractor = process.env.EXTRACT_MOCK === "1" ? mockExtractor : callClaude,
  attempts = EXTRACT_ATTEMPTS,
  backoffMs = 1000,
): Promise<{ result: Extraction; attempts: number }> {
  let lastErr: unknown;
  for (let n = 1; n <= attempts; n++) {
    try {
      return { result: await extractor(input), attempts: n };
    } catch (e) {
      lastErr = e;
      if (n < attempts) await sleep(backoffMs * n);
    }
  }
  throw lastErr;
}
