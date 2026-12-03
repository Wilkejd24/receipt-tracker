import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { accountChoices, accounts as accountsTable, expenseAllocations, expenses } from "@/db/schema";
import { listAccounts } from "./accounts";
import { pickChartYear, yearOfDate } from "./chart-year";
import { getExpense } from "./expenses";
import { getSettings } from "./settings";
import { normalizeVendor } from "./vendor";
import { suggestAccounts, type HistoryEntry } from "./suggest";
import { claudeRanker, llmAvailable } from "./suggest/llm";

/** Values typed on the review screen that are not saved yet. */
export interface Overrides { vendor?: string; name?: string; totalCents?: number | null; date?: string }

/**
 * Loads the user's history + the right year's chart and runs the pure suggestion module.
 * History from earlier years carries over by account NUMBER, so a new year's chart
 * starts out with everything the app has already learned.
 */
export async function getSuggestions(userId: string, expenseId: string, o: Overrides = {}) {
  const exp = getExpense(userId, expenseId);
  if (!exp) return null;
  const db = getDb();
  const allAccounts = listAccounts(userId, true);
  const year = pickChartYear(allAccounts.map((a) => a.chartYear), yearOfDate(o.date ?? exp.date));
  const accts = allAccounts.filter((a) => a.chartYear === year);
  const refs = accts.map((a) => ({ id: a.id, number: a.number, name: a.name, archived: a.archivedAt !== null }));
  const numberById = new Map(allAccounts.map((a) => [a.id, a.number]));
  const targetByNumber = new Map(accts.map((a) => [a.number, a.id]));

  const history: HistoryEntry[] = db
    .select({ vendorNormalized: accountChoices.vendorNormalized, vendor: expenses.vendor, accountId: accountChoices.chosenAccountId, at: accountChoices.createdAt, accepted: accountChoices.accepted, suggested: accountChoices.suggestedAccountId })
    .from(accountChoices)
    .leftJoin(expenses, eq(expenses.id, accountChoices.expenseId))
    .where(eq(accountChoices.userId, userId))
    .all()
    .flatMap((r) => {
      // translate the account chosen back then to the same number in this year's chart
      const target = targetByNumber.get(numberById.get(r.accountId) ?? "");
      if (!target) return [];
      return [{
        vendorNormalized: r.vendorNormalized,
        vendorDisplay: r.vendor ?? r.vendorNormalized,
        accountId: target,
        at: Date.parse(r.at),
        // a "correction" = a suggestion existed and the user chose something else
        correction: !r.accepted && r.suggested !== null,
      }];
    });

  const past = db
    .select({ vendor: expenses.vendor, name: expenses.name, totalCents: expenses.totalCents, number: accountsTable.number, accountName: accountsTable.name })
    .from(expenseAllocations)
    .innerJoin(expenses, eq(expenses.id, expenseAllocations.expenseId))
    .innerJoin(accountsTable, eq(accountsTable.id, expenseAllocations.accountId))
    .where(and(eq(expenses.userId, userId), eq(expenses.isDraft, false), isNotNull(expenseAllocations.accountId)))
    .limit(500)
    .all()
    .map((r) => ({ vendor: r.vendor, name: r.name, accountNumber: r.number, accountName: r.accountName, totalCents: r.totalCents }));

  const suggestions = await suggestAccounts({
    receipt: {
      vendor: o.vendor ?? exp.vendor,
      name: o.name ?? exp.name,
      totalCents: o.totalCents === undefined ? exp.totalCents : o.totalCents,
      lineItems: exp.lineItems.map((l) => l.description),
    },
    vendorNormalized: o.vendor !== undefined ? normalizeVendor(o.vendor) : exp.vendorNormalized,
    accounts: refs,
    history,
    past,
    llm: llmAvailable() ? claudeRanker : null,
    userRole: getSettings(userId).roleTitle,
  });
  const byId = new Map(accts.map((a) => [a.id, a]));
  return suggestions.map((s) => ({ ...s, number: byId.get(s.accountId)!.number, name: byId.get(s.accountId)!.name }));
}
