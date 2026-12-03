import { rankFromHistory } from "./history";
import { pickExamples } from "./similar";
import { habitSuggestions, rankUsage, USAGE_MIN_ENTRIES } from "./usage";
import type { AccountRef, ExampleExpense, HistoryEntry, LlmRanker, ReceiptFacts, Suggestion, UsageEntry } from "./types";

export * from "./types";
export { rankFromHistory } from "./history";
export { buildPrompt, parseLlmSuggestions, llmToolSchema } from "./prompt";
export { pickExamples, similarity } from "./similar";
export { habitSuggestions, rankUsage, USAGE_MIN_ENTRIES } from "./usage";

export interface SuggestInput {
  receipt: ReceiptFacts;
  vendorNormalized: string;
  accounts: AccountRef[];
  history: HistoryEntry[];
  /** Past categorized expenses used as examples for Claude. */
  past: (ExampleExpense & { text?: string })[];
  llm?: LlmRanker | null;
  userRole?: string;
  /** Every receipt this person has filed (account + time): their personal habits. */
  usage?: UsageEntry[];
  /** Receipts filed by other people in the same role (account + time only). */
  peerUsage?: UsageEntry[];
  now?: number;
}

/**
 * 1. Strong history for this normalized vendor -> use it (no Claude call).
 * 2. Otherwise ask Claude (if available) with similar past expenses as examples,
 *    then fill any remaining slots with weaker history matches.
 * 3. If Claude is unavailable or fails, fall back to whatever history exists.
 * 4. Any empty slots are filled from the person's own most-used accounts, then from
 *    accounts people in the same role use, so every user's suggestions improve as they file.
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
      const byId = new Map(active.map((a) => [a.id, a]));
      const top = (u: UsageEntry[] | undefined, min: number) =>
        (u && u.length >= min ? rankUsage(u, active, input.now).slice(0, 5) : []).map((r) => byId.get(r.accountId)!).filter(Boolean);
      const habits = { mine: top(input.usage, USAGE_MIN_ENTRIES), role: top(input.peerUsage, 1) };
      const raw = await input.llm({ receipt: input.receipt, accounts: active, examples, userRole: input.userRole, habits });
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
  if (merged.length < 3) {
    merged.push(...habitSuggestions({
      own: input.usage ?? [], peers: input.peerUsage ?? [], accounts: input.accounts,
      exclude: new Set(merged.map((m) => m.accountId)), slots: 3 - merged.length, now: input.now,
    }));
  }
  return merged.slice(0, 3);
}
