import { z } from "zod";
import type { AccountRef, ExampleExpense, ReceiptFacts } from "./types";

export function buildPrompt(receipt: ReceiptFacts, accounts: AccountRef[], examples: ExampleExpense[], userRole = ""): string {
  const list = accounts.filter((a) => !a.archived).map((a) => `${a.number} | ${a.name}`).join("\n");
  const ex = examples.length
    ? examples
        .map((e) => `- ${e.vendor || e.name} ${e.totalCents != null ? `($${(e.totalCents / 100).toFixed(2)})` : ""} -> ${e.accountNumber} ${e.accountName}`)
        .join("\n")
    : "(none yet)";
  const items = receipt.lineItems.length ? receipt.lineItems.slice(0, 15).join("; ") : "(not available)";
  return [
    "You help a pastor file ministry expenses under their church's chart of accounts.",
    "Pick the 3 most likely accounts for this receipt, best first. Use ONLY account numbers from the list.",
    "Give each a one-line reason (max ~14 words). Prefer the pastor's own past choices when similar.",
    ...(userRole
      ? [
          `The pastor's role is "${userRole}". Accounts named for that role (salary, mileage, cell phone, continuing education, relational ministry, etc.) are far likelier than accounts named for other staff positions.`,
          "Never suggest another staff member's personal accounts (their salary, mileage, phone, etc.) unless the receipt clearly belongs to them.",
        ]
      : []),
    "",
    `Receipt: vendor "${receipt.vendor}", name "${receipt.name}", total ${receipt.totalCents != null ? `$${(receipt.totalCents / 100).toFixed(2)}` : "unknown"}`,
    `Line items: ${items}`,
    "",
    "Similar past expenses (already filed):",
    ex,
    "",
    "Chart of accounts (number | name):",
    list,
    "",
    "Respond by calling the suggest_accounts tool exactly once.",
  ].join("\n");
}

export const llmToolSchema = {
  name: "suggest_accounts",
  description: "Return the 3 most likely accounts, best first.",
  input_schema: {
    type: "object" as const,
    required: ["suggestions"],
    properties: {
      suggestions: {
        type: "array",
        maxItems: 3,
        items: {
          type: "object",
          required: ["account_number", "reason"],
          properties: { account_number: { type: "string" }, reason: { type: "string" } },
        },
      },
    },
  },
};

const out = z.object({
  suggestions: z.array(z.object({ account_number: z.preprocess((v) => (v == null ? "" : String(v)), z.string()), reason: z.preprocess((v) => (v == null ? "" : String(v)), z.string()) })),
});

/** Maps the model's answer to real, active account ids; drops unknown numbers and duplicates. */
export function parseLlmSuggestions(input: unknown, accounts: AccountRef[]): { accountId: string; reason: string }[] {
  const parsed = out.safeParse(input);
  if (!parsed.success) return [];
  const byNumber = new Map(accounts.filter((a) => !a.archived).map((a) => [a.number.trim(), a]));
  const seen = new Set<string>();
  const result: { accountId: string; reason: string }[] = [];
  for (const s of parsed.data.suggestions) {
    const a = byNumber.get(s.account_number.trim());
    if (!a || seen.has(a.id)) continue;
    seen.add(a.id);
    result.push({ accountId: a.id, reason: s.reason.trim() || "Suggested by Claude" });
    if (result.length === 3) break;
  }
  return result;
}
