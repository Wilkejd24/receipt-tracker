import { rankFromHistory } from "./history";
import { pickExamples } from "./similar";
import type { AccountRef, ExampleExpense, HistoryEntry, LlmRanker, ReceiptFacts, Suggestion } from "./types";

export * from "./types";
export { rankFromHistory } from "./history";
export { buildPrompt, parseLlmSuggestions, llmToolSchema } from "./prompt";
export { pickExamples, similarity } from "./similar";

export interface SuggestInput {
  receipt: ReceiptFacts;
  vendorNormalized: string;
  accounts: AccountRef[];
  history: HistoryEntry[];
  /** Past categorized expenses used as examples for Claude. */
  past: (ExampleExpense & { text?: string })[];
  llm?: LlmRanker | null;
  userRole?: string;
  now?: number;
}

/**
 * 1. Strong history for this normalized vendor -> use it (no Claude call).
 * 2. Otherwise ask Claude (if available) with similar past expenses as examples,
 *    then fill any remaining slots with weaker history matches.
 * 3. If Claude is unavailable or fails, fall back to whatever history exists.
 * Archived accounts are never suggested.
 */
export async function suggestAccounts(input: SuggestInput): Promise<Suggestion[]> {
  const active = input.accounts.filter((a) => !a.archived);
  if (active.length === 0) return [];
  const hist = rankFromHistory(input.history, input.vendorNormalized, input.accounts, input.now);
  if (hist.strong) return hist.ranked;

  let fromLlm: Suggestion[] = [];
  if (input.llm) {
    try {
      const examples = pickExamples(input.past, input.receipt.vendor, input.receipt.name);
      const raw = await input.llm({ receipt: input.receipt, accounts: active, examples, userRole: input.userRole });
      const ok = new Set(active.map((a) => a.id));
      fromLlm = raw
        .filter((r) => ok.has(r.accountId))
        .map((r, i): Suggestion => ({ accountId: r.accountId, reason: r.reason, source: "claude", score: 1 - i * 0.1 }));
    } catch {
      fromLlm = [];
    }
  }
  const merged: Suggestion[] = [...fromLlm];
  for (const h of hist.ranked) {
    if (merged.length >= 3) break;
    if (!merged.some((m) => m.accountId === h.accountId)) merged.push(h);
  }
  return merged.slice(0, 3);
}
