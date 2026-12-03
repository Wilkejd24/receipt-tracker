import { queryExpenses } from "./expense-query";
import { aggregateSpending, type Spending } from "./spending-core";

/** Spending per account line for one person's saved expenses between two dates (either may be open). */
export function getSpending(userId: string, range: { from?: string; to?: string }): Spending {
  return aggregateSpending(queryExpenses(userId, { from: range.from, to: range.to }, "date_desc"));
}
