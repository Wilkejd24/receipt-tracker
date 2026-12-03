import type { AccountRef, HistoryEntry, Suggestion } from "./types";

export const HALF_LIFE_DAYS = 90;
export const CORRECTION_WEIGHT = 2;
export const STRONG_MIN_WEIGHT = 3;
export const STRONG_MIN_SHARE = 0.7;
export const RECENT_WINDOW = 10;
const DAY = 86_400_000;

/** Recent decisions count more (exponential decay); corrections count double. */
export function entryWeight(e: HistoryEntry, now: number): number {
  const ageDays = Math.max(0, (now - e.at) / DAY);
  return Math.pow(0.5, ageDays / HALF_LIFE_DAYS) * (e.correction ? CORRECTION_WEIGHT : 1);
}

export interface HistoryResult {
  ranked: Suggestion[];
  strong: boolean;
  totalWeight: number;
}

const label = (a: AccountRef) => `${a.number} ${a.name}`;

/**
 * Rank accounts for a vendor from the user's own history.
 * "Strong" = enough weighted evidence (>= 3) AND the top account holds >= 70% of it.
 */
export function rankFromHistory(
  history: HistoryEntry[],
  vendorNormalized: string,
  accounts: AccountRef[],
  now = Date.now(),
): HistoryResult {
  const active = new Map(accounts.filter((a) => !a.archived).map((a) => [a.id, a]));
  const rows = history
    .filter((h) => vendorNormalized !== "" && h.vendorNormalized === vendorNormalized && active.has(h.accountId))
    .sort((a, b) => b.at - a.at);
  if (rows.length === 0) return { ranked: [], strong: false, totalWeight: 0 };

  const weights = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    const w = entryWeight(r, now);
    weights.set(r.accountId, (weights.get(r.accountId) ?? 0) + w);
    total += w;
  }

  const recent = rows.slice(0, RECENT_WINDOW);
  const vendorName = rows[0].vendorDisplay || vendorNormalized;
  const ranked = [...weights.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([accountId, score]): Suggestion => {
      const n = recent.filter((r) => r.accountId === accountId).length;
      const acct = active.get(accountId)!;
      const reason =
        recent.length === 1 && n === 1
          ? `You filed your last ${vendorName} receipt under ${label(acct)}`
          : `You filed ${n} of your last ${recent.length} ${vendorName} receipts under ${label(acct)}`;
      return { accountId, reason, source: "history", score: score / total };
    });

  const strong = total >= STRONG_MIN_WEIGHT && ranked[0].score >= STRONG_MIN_SHARE;
  return { ranked, strong, totalWeight: total };
}
