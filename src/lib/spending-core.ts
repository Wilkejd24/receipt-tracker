import type { ExpenseView } from "./expense-query";

export interface SpendItem {
  expenseId: string;
  date: string | null;
  name: string;
  vendor: string;
  /** This account line's share of the expense (the whole total unless the expense is split). */
  amountCents: number;
  /** The receipt total when the expense is split across lines, else null. */
  splitOfCents: number | null;
  /** Owner of the expense, for admin views across people. */
  userId: string;
  /** Owner's display name; present only when the query carried it (organization scope). */
  person?: string;
}
export interface SpendLine {
  key: string; // account number, or "~none"
  number: string;
  name: string;
  totalCents: number;
  count: number;
  items: SpendItem[];
}
export interface Spending {
  totalCents: number;
  expenseCount: number;
  lines: SpendLine[];
}

/**
 * Totals per account line. Lines are grouped by account NUMBER, so the same line in different years' charts
 * adds up together (the newest name is shown). A split expense contributes each line's own share.
 * Expenses with no account go to "No account".
 */
export function aggregateSpending(list: ExpenseView[]): Spending {
  const map = new Map<string, SpendLine & { nameDate: string }>();
  let total = 0;
  for (const e of list) {
    total += e.totalCents ?? 0;
    const allocs = e.allocations.length ? e.allocations : [{ accountId: null, number: "", name: "", amountCents: e.totalCents }];
    const split = e.allocations.length > 1;
    for (const a of allocs) {
      const key = a.number ? a.number : "~none";
      const line = map.get(key) ?? { key, number: a.number, name: a.number ? a.name : "No account", totalCents: 0, count: 0, items: [], nameDate: "" };
      const amount = a.amountCents ?? 0;
      line.totalCents += amount;
      line.count += 1;
      line.items.push({ expenseId: e.id, userId: e.userId, person: e.ownerName, date: e.date, name: e.name, vendor: e.vendor, amountCents: amount, splitOfCents: split ? e.totalCents : null });
      if (a.number && (e.date ?? "") >= line.nameDate) { line.name = a.name; line.nameDate = e.date ?? ""; }
      map.set(key, line);
    }
  }
  const lines = [...map.values()].map(({ nameDate: _n, ...l }) => { void _n; return { ...l, items: l.items.sort((x, y) => (y.date ?? "").localeCompare(x.date ?? "")) }; });
  lines.sort((a, b) => b.totalCents - a.totalCents || a.key.localeCompare(b.key, undefined, { numeric: true }));
  return { totalCents: total, expenseCount: list.length, lines };
}

export const MAX_SLICES = 8;
export interface Slice { key: string; label: string; cents: number; share: number; color: number | "other" }

/**
 * Pie slices from the lines: only positive amounts (a pie can't show refunds), the biggest 8 get their own color
 * in fixed order and the rest fold into one "Other" slice. Shares are of the positive total.
 */
export function pieSlices(lines: SpendLine[]): Slice[] {
  const pos = lines.filter((l) => l.totalCents > 0);
  const sum = pos.reduce((s, l) => s + l.totalCents, 0);
  if (sum === 0) return [];
  const label = (l: SpendLine) => (l.number ? `${l.number} ${l.name}` : l.name);
  const keep = pos.length > MAX_SLICES ? MAX_SLICES - 1 : pos.length; // leave room for "Other"
  const slices: Slice[] = pos.slice(0, keep).map((l, i) => ({ key: l.key, label: label(l), cents: l.totalCents, share: l.totalCents / sum, color: i }));
  const rest = pos.slice(keep);
  if (rest.length) {
    const cents = rest.reduce((s, l) => s + l.totalCents, 0);
    slices.push({ key: "~other", label: `Other (${rest.length} lines)`, cents, share: cents / sum, color: "other" });
  }
  return slices;
}

/** Which color a list row's swatch uses: the same as its slice, or gray if folded into Other / not in the pie. */
export function colorFor(lines: SpendLine[], key: string): number | "other" {
  const s = pieSlices(lines).find((x) => x.key === key);
  return s ? s.color : "other";
}

export function describeRange(from?: string, to?: string): string {
  const f = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  if (!from && !to) return "All time";
  if (from && to) return `${f(from)} – ${f(to)}`;
  return from ? `Since ${f(from)}` : `Through ${f(to!)}`;
}
