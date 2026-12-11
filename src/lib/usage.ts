import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { mileageRates, mileageTrips, settings, users } from "@/db/schema";
import { datePreset } from "./date-presets";
import type { UsagePeriod } from "./usage-periods";
import { effectiveMilesX100, rateForDate, summarizeTrips } from "./mileage";

/**
 * Usage by person (read-only, admin only). Every query joins `users` and filters by the ADMIN's `orgId`
 * (INV-1), never through `orgIdOf()`. One grouped query per measure, then people are assembled in memory.
 */

export { parsePeriod, USAGE_PERIODS, type UsagePeriod } from "./usage-periods";

export interface UsageRow {
  userId: string;
  name: string;
  admin: boolean;
  disabled: boolean;
  receiptCount: number;
  receiptCents: number;
  waitingCount: number;
  waitingCents: number;
  waitingNoAccount: number;
  /** Date (YYYY-MM-DD) of the latest hand-in, or null. */
  lastHandedIn: string | null;
  trips: number;
  milesX100: number;
  mileageCents: number;
  /** ISO timestamp of the latest receipt (drafts included) or trip created, or null. */
  lastActive: string | null;
}
export interface UsageReport {
  period: UsagePeriod;
  from: string;
  to: string;
  rows: UsageRow[];
  totals: { receiptCents: number; waitingCents: number; mileageCents: number };
  /** Anyone with a receipt or trip in the period. */
  anyActivity: boolean;
}

const later = (a: string | null, b: string | null) => (a && b ? (a > b ? a : b) : a ?? b);

export function getUsage(orgId: string, period: UsagePeriod = "this_month", today = new Date()): UsageReport {
  const db = getDb();
  const { from, to } = datePreset(period, today);

  const people = db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, disabledAt: users.disabledAt, displayName: settings.displayName })
    .from(users).leftJoin(settings, eq(settings.userId, users.id)).where(eq(users.orgId, orgId)).orderBy(asc(users.createdAt)).all();

  // Receipts: one grouped query over this org's people. Drafts only count toward "last active".
  const inPeriod = sql`expenses.is_draft = 0 and expenses.date >= ${from} and expenses.date <= ${to}`;
  const waiting = sql`expenses.is_draft = 0 and expenses.status = 'unsubmitted'`;
  const receipts = new Map(
    db.all<{ userId: string; n: number; cents: number; wn: number; wcents: number; wnone: number; handed: string | null; created: string | null }>(sql`
      select expenses.user_id as userId,
        sum(case when ${inPeriod} then 1 else 0 end) as n,
        coalesce(sum(case when ${inPeriod} then coalesce(expenses.total_cents, 0) else 0 end), 0) as cents,
        sum(case when ${waiting} then 1 else 0 end) as wn,
        coalesce(sum(case when ${waiting} then coalesce(expenses.total_cents, 0) else 0 end), 0) as wcents,
        sum(case when ${waiting} and not exists (select 1 from expense_allocations a where a.expense_id = expenses.id and a.account_id is not null) then 1 else 0 end) as wnone,
        max(case when expenses.is_draft = 0 then expenses.submitted_at end) as handed,
        max(expenses.created_at) as created
      from expenses join users on users.id = expenses.user_id
      where users.org_id = ${orgId}
      group by expenses.user_id`).map((r) => [r.userId, r]),
  );

  // Mileage: the org's rates once; trips in the period (rates apply by date, as on the Mileage tab); latest trip per person.
  const rates = db.select().from(mileageRates).where(eq(mileageRates.orgId, orgId)).all().sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  const trips = db
    .select({ userId: mileageTrips.userId, date: mileageTrips.date, milesX100: mileageTrips.milesX100, roundTrip: mileageTrips.roundTrip })
    .from(mileageTrips).innerJoin(users, eq(users.id, mileageTrips.userId))
    .where(sql`${users.orgId} = ${orgId} and ${mileageTrips.date} >= ${from} and ${mileageTrips.date} <= ${to}`).all();
  const tripsBy = new Map<string, { totalMilesX100: number; rateX10000: number | null }[]>();
  for (const t of trips) {
    const list = tripsBy.get(t.userId) ?? [];
    list.push({ totalMilesX100: effectiveMilesX100(t), rateX10000: rateForDate(rates, t.date)?.rateX10000 ?? null });
    tripsBy.set(t.userId, list);
  }
  const tripCreated = new Map(
    db.all<{ userId: string; created: string | null }>(sql`
      select mileage_trips.user_id as userId, max(mileage_trips.created_at) as created
      from mileage_trips join users on users.id = mileage_trips.user_id
      where users.org_id = ${orgId} group by mileage_trips.user_id`).map((r) => [r.userId, r.created]),
  );

  const rows: UsageRow[] = [];
  const everyone: UsageRow[] = []; // totals count everyone in the organization, even people hidden from the list
  for (const p of people) {
    const r = receipts.get(p.id);
    const m = summarizeTrips(tripsBy.get(p.id) ?? []);
    const row: UsageRow = {
      userId: p.id,
      name: p.displayName?.trim() || p.name?.trim() || p.email || "Unknown",
      admin: p.role === "admin",
      disabled: !!p.disabledAt,
      receiptCount: r?.n ?? 0,
      receiptCents: r?.cents ?? 0,
      waitingCount: r?.wn ?? 0,
      waitingCents: r?.wcents ?? 0,
      waitingNoAccount: r?.wnone ?? 0,
      lastHandedIn: r?.handed ?? null,
      trips: m.trips,
      milesX100: m.totalMilesX100,
      mileageCents: m.cents,
      lastActive: later(r?.created ?? null, tripCreated.get(p.id) ?? null),
    };
    // A person who never set up a login and has no activity is not a person yet; a disabled one shows only with activity in the period.
    everyone.push(row);
    const active = row.receiptCount > 0 || row.trips > 0;
    if (row.disabled && !active) continue;
    if (!p.email && !row.lastActive) continue;
    rows.push(row);
  }
  rows.sort((a, b) => b.waitingCents - a.waitingCents || a.name.localeCompare(b.name));

  return {
    period, from, to, rows,
    totals: {
      receiptCents: everyone.reduce((s, r) => s + r.receiptCents, 0),
      waitingCents: everyone.reduce((s, r) => s + r.waitingCents, 0),
      mileageCents: everyone.reduce((s, r) => s + r.mileageCents, 0),
    },
    anyActivity: rows.some((r) => r.receiptCount > 0 || r.trips > 0),
  };
}
