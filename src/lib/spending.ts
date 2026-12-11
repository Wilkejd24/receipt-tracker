import { queryExpenses, queryOrgExpenses } from "./expense-query";
import { aggregateSpending, type Spending } from "./spending-core";

/**
 * Whose spending to total: one person, a whole organization, or an organization limited to some account numbers
 * (for a later Manager role). The caller is responsible for authorising the scope.
 */
export type SpendingScope =
  | { kind: "user"; userId: string }
  | { kind: "org"; orgId: string; accountNumbers?: string[] };

/** Spending per account line for saved expenses (never drafts) in a scope between two dates (either may be open). */
export function getSpending(scope: SpendingScope, range: { from?: string; to?: string }): Spending {
  const list = scope.kind === "user"
    ? queryExpenses(scope.userId, { from: range.from, to: range.to }, "date_desc")
    : queryOrgExpenses(scope.orgId, range, "date_desc");
  const all = aggregateSpending(list);
  if (scope.kind !== "org" || !scope.accountNumbers) return all;
  // Keep only the lines for the listed accounts; totals and counts follow the kept allocations.
  const keep = new Set(scope.accountNumbers);
  const lines = all.lines.filter((l) => keep.has(l.number));
  return {
    totalCents: lines.reduce((s, l) => s + l.totalCents, 0),
    expenseCount: new Set(lines.flatMap((l) => l.items.map((i) => i.expenseId))).size,
    lines,
  };
}
