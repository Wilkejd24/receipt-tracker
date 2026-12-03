import type { AccountRef, Suggestion, UsageEntry } from "./types";

export const USAGE_HALF_LIFE_DAYS = 180;
/** Own habits need this many filed receipts before they are trusted for suggestions. */
export const USAGE_MIN_ENTRIES = 3;
/** Only the most recent receipts shape a person's habits, so the app keeps adapting. */
export const USAGE_WINDOW = 60;
const DAY = 86_400_000;

export interface UsageRank { accountId: string; share: number; count: number; of: number }

/**
 * Which accounts this person uses most, with recent filings weighing more.
 * Works on the newest USAGE_WINDOW entries. Archived or unknown accounts are skipped.
 */
export function rankUsage(entries: UsageEntry[], accounts: AccountRef[], now = Date.now()): UsageRank[] {
  const active = new Set(accounts.filter((a) => !a.archived).map((a) => a.id));
  const recent = [...entries].sort((a, b) => b.at - a.at).slice(0, USAGE_WINDOW);
  const weights = new Map<string, number>();
  const counts = new Map<string, number>();
  let total = 0;
  for (const e of recent) {
    if (!active.has(e.accountId)) continue;
    const w = Math.pow(0.5, Math.max(0, now - e.at) / DAY / USAGE_HALF_LIFE_DAYS);
    weights.set(e.accountId, (weights.get(e.accountId) ?? 0) + w);
    counts.set(e.accountId, (counts.get(e.accountId) ?? 0) + 1);
    total += w;
  }
  if (total === 0) return [];
  const of = recent.length;
  return [...weights.entries()].sort((a, b) => b[1] - a[1]).map(([accountId, w]) => ({ accountId, share: w / total, count: counts.get(accountId) ?? 0, of }));
}

const label = (a?: AccountRef) => (a ? `${a.number} ${a.name}` : "");

/**
 * Fills suggestion slots from habits: this person's own most-used accounts first (once they
 * have enough history), then accounts others in the same role use (helps brand-new users).
 */
export function habitSuggestions(opts: {
  own: UsageEntry[]; peers: UsageEntry[]; accounts: AccountRef[]; exclude: Set<string>; slots: number; now?: number;
}): Suggestion[] {
  const byId = new Map(opts.accounts.map((a) => [a.id, a]));
  const out: Suggestion[] = [];
  if (opts.own.length >= USAGE_MIN_ENTRIES) {
    for (const u of rankUsage(opts.own, opts.accounts, opts.now)) {
      if (out.length >= opts.slots) break;
      if (opts.exclude.has(u.accountId)) continue;
      out.push({ accountId: u.accountId, reason: `One of your most-used accounts (${u.count} of your last ${u.of} receipts: ${label(byId.get(u.accountId))})`, source: "habit", score: u.share });
    }
  }
  if (out.length < opts.slots) {
    for (const u of rankUsage(opts.peers, opts.accounts, opts.now)) {
      if (out.length >= opts.slots) break;
      if (opts.exclude.has(u.accountId) || out.some((o) => o.accountId === u.accountId)) continue;
      out.push({ accountId: u.accountId, reason: `Often used by others in your role (${label(byId.get(u.accountId))})`, source: "role", score: u.share });
    }
  }
  return out;
}
