import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accounts, exportBatches } from "@/db/schema";
import { queryExpenses } from "./expense-query";
import { newId } from "./expenses";
import { describeFilter, parseFilter, parseSort } from "./filters";
import { queryTrips } from "./mileage";
import { buildMileageReport } from "./mileage-report";
import { buildPacket } from "./packet";
import { getSettings } from "./settings";

const stamp = () => new Date().toISOString().slice(0, 10);

/** The expense packet PDF for a filter (as in the URL), or null if nothing matches. */
export async function expensePacket(userId: string, q: URLSearchParams) {
  const filter = parseFilter(q);
  const list = queryExpenses(userId, filter, parseSort(q.get("sort") ?? "date_asc"), { withFiles: true });
  if (list.length === 0) return null;
  const acct = filter.accountId ? getDb().select().from(accounts).where(eq(accounts.id, filter.accountId)).get() : undefined;
  const description = describeFilter(filter, acct ? `${acct.number} ${acct.name}` : undefined);
  const bytes = await buildPacket(list, { summary: q.get("summary") !== "0", personName: getSettings(userId).displayName, filterDescription: description });
  const totalCents = list.reduce((s, e) => s + (e.totalCents ?? 0), 0);
  return { bytes, filename: `expense-packet-${stamp()}.pdf`, ids: list.map((e) => e.id), description, count: list.length, totalCents };
}

export function periodLabelFor(from?: string, to?: string) {
  const nice = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return from || to ? `${from ? nice(from) : "the start"} to ${to ? nice(to) : "today"}` : "All dates";
}

/** The mileage report PDF for a period, or null if there are no trips. */
export async function mileagePdf(userId: string, from?: string, to?: string) {
  const trips = queryTrips(userId, { from, to }, "asc");
  if (trips.length === 0) return null;
  const periodLabel = periodLabelFor(from, to);
  const bytes = await buildMileageReport(trips, { personName: getSettings(userId).displayName, periodLabel });
  return { bytes, filename: `mileage-report-${stamp()}.pdf`, count: trips.length, periodLabel };
}

export function recordMileageExport(userId: string, what: string, periodLabel: string, count: number) {
  getDb().insert(exportBatches).values({ id: newId(), userId, kind: "mileage", filterDescription: `${what}: ${periodLabel}`, expenseCount: count }).run();
}
