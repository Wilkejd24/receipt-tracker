import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { frequentTrips, mileageRates, mileageTrips, organizations } from "@/db/schema";
import { newId } from "./expenses";
import { orgIdOf } from "./org";
import { getSettings } from "./settings";
import { formatRate } from "./mileage-view";

/**
 * Mileage rules
 * - Miles are stored in hundredths (12.40 -> 1240). The miles you enter are ONE WAY;
 *   "round trip" doubles them.
 * - Rates are dollars per mile stored in ten-thousandths (0.70 -> 7000, 0.655 -> 6550)
 *   and apply by date range. Nothing is hardcoded: no rate for a date = no amount.
 * - Money is rounded ONCE, on the total, never per trip.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (s: unknown): s is string =>
  typeof s === "string" && DATE.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;

export function parseMilesX100(input: unknown): number | null {
  const s = String(input ?? "").replace(/[,\s]/g, "");
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const v = Math.round(parseFloat(s) * 100);
  return v > 0 && v <= 10_000_000 ? v : null;
}
export const formatMiles = (x100: number) => (x100 / 100).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

/** "0.70", "$0.655", ".67" -> ten-thousandths. Up to 4 decimals, must be > 0 and < $10. */
export function parseRateX10000(input: unknown): number | null {
  const s = String(input ?? "").replace(/[$\s]/g, "");
  if (!/^\d*\.?\d{1,4}$|^\d+$/.test(s)) return null;
  const v = Math.round(parseFloat(s) * 10000);
  return v > 0 && v < 100000 ? v : null;
}
// formatRate lives with the client-safe view helpers; re-exported for the server code that already uses it.
export { formatRate };

export interface Rate { id: string; effectiveFrom: string; effectiveTo: string | null; rateX10000: number }
export function rateForDate(rates: Rate[], date: string): Rate | null {
  return rates.find((r) => r.effectiveFrom <= date && (r.effectiveTo === null || date <= r.effectiveTo)) ?? null;
}
export function rangesOverlap(a: { from: string; to: string | null }, b: { from: string; to: string | null }): boolean {
  return a.from <= (b.to ?? "9999-12-31") && b.from <= (a.to ?? "9999-12-31");
}

export interface TripView {
  id: string; date: string; milesX100: number; roundTrip: boolean; totalMilesX100: number;
  description: string; startLocation: string | null; endLocation: string | null;
  startLat: number | null; startLon: number | null; endLat: number | null; endLon: number | null;
  rateX10000: number | null;
}
export interface MileageSummary { trips: number; totalMilesX100: number; unrated: number; cents: number }

export const effectiveMilesX100 = (t: { milesX100: number; roundTrip: boolean }) => t.milesX100 * (t.roundTrip ? 2 : 1);

/** Sum miles x rate exactly in integers, then round to cents once. Trips with no rate are excluded and counted. */
export function summarizeTrips(trips: Pick<TripView, "totalMilesX100" | "rateX10000">[]): MileageSummary {
  let units = 0;
  let miles = 0;
  let unrated = 0;
  for (const t of trips) {
    miles += t.totalMilesX100;
    if (t.rateX10000 === null) unrated++;
    else units += t.totalMilesX100 * t.rateX10000; // hundredths of a mile x ten-thousandths of $ = 1e-6 $
  }
  return { trips: trips.length, totalMilesX100: miles, unrated, cents: Math.round(units / 10000) };
}

/** Value of one trip in dollars-cents, for display only (the report total is rounded once, not summed from these). */
export const tripCents = (t: Pick<TripView, "totalMilesX100" | "rateX10000">) =>
  t.rateX10000 === null ? null : (t.totalMilesX100 * t.rateX10000) / 10000;

// ---------- rates ----------
export function listRates(userId: string): Rate[] {
  return getDb().select().from(mileageRates).where(eq(mileageRates.orgId, orgIdOf(userId))).orderBy(desc(mileageRates.effectiveFrom)).all();
}

export function saveRate(userId: string, input: { id?: string; from: string; to: string | null; rate: string }): { ok: true; id: string } | { error: string } {
  const rate = parseRateX10000(input.rate);
  if (rate === null) return { error: "Enter the rate in dollars per mile, like 0.70 or 0.655." };
  if (!isDate(input.from)) return { error: "Enter the date the rate starts." };
  if (input.to !== null && !isDate(input.to)) return { error: "The end date isn't a valid date." };
  if (input.to !== null && input.to < input.from) return { error: "The end date is before the start date." };
  for (const r of listRates(userId)) {
    if (r.id === input.id) continue;
    if (rangesOverlap({ from: input.from, to: input.to }, { from: r.effectiveFrom, to: r.effectiveTo }))
      return { error: `That overlaps the rate of $${formatRate(r.rateX10000)} (${r.effectiveFrom} to ${r.effectiveTo ?? "no end"}). Change that one first.` };
  }
  const values = { effectiveFrom: input.from, effectiveTo: input.to, rateX10000: rate };
  if (input.id) {
    const res = getDb().update(mileageRates).set(values).where(and(eq(mileageRates.id, input.id), eq(mileageRates.orgId, orgIdOf(userId)))).run();
    if (res.changes === 0) return { error: "Rate not found." };
    confirmRateChecked(userId);
    return { ok: true, id: input.id };
  }
  const id = newId();
  getDb().insert(mileageRates).values({ id, userId, orgId: orgIdOf(userId), ...values }).run();
  confirmRateChecked(userId);
  return { ok: true, id };
}
export function removeRate(userId: string, id: string) {
  getDb().delete(mileageRates).where(and(eq(mileageRates.id, id), eq(mileageRates.orgId, orgIdOf(userId)))).run();
}

// ---------- trips ----------
export type SavedEnd = "home" | "church" | null;
export interface TripInput {
  date: string; miles: string; roundTrip: boolean; description: string;
  startLocation?: string | null; endLocation?: string | null;
  /** Coordinates of a picked end. Null or missing for a place typed by hand. */
  startLat?: number | null; startLon?: number | null; endLat?: number | null; endLon?: number | null;
  /** Set when the end is a saved place: "home" stores the label "Home", never the street (TD-5). */
  startSaved?: SavedEnd; endSaved?: SavedEnd;
}
interface CleanTrip {
  date: string; milesX100: number; roundTrip: boolean; description: string;
  startLocation: string | null; endLocation: string | null;
  startLat: number | null; startLon: number | null; endLat: number | null; endLon: number | null;
}

/** A coordinate rounded to 5 decimals (about 1 m), or null when missing or out of range. */
function coord(v: unknown, max: number): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > max) return null;
  return Math.round(v * 1e5) / 1e5;
}
/** One end of a trip: its label and coordinates, with the Home and Church rules applied. */
function end(label: string | null | undefined, lat: unknown, lon: unknown, saved: unknown, homeLabel: string | null): { label: string | null; lat: number | null; lon: number | null } {
  let l = label?.trim() ? label.trim().slice(0, 200) : null;
  // Home stays private: a saved Home end, or a label equal to the person's home address, is stored as "Home".
  if (saved === "home" || (l && homeLabel?.trim() && l.toLowerCase() === homeLabel.trim().toLowerCase())) l = "Home";
  else if (saved === "church") l = "Church";
  const la = coord(lat, 90), lo = coord(lon, 180);
  return l && la !== null && lo !== null ? { label: l, lat: la, lon: lo } : { label: l, lat: null, lon: null };
}
function clean(userId: string, userInput: TripInput): { ok: true; v: CleanTrip } | { error: string } {
  if (!isDate(userInput.date)) return { error: "Pick the date of the trip." };
  const miles = parseMilesX100(userInput.miles);
  if (miles === null) return { error: "Enter the miles as a number greater than zero." };
  // Only a street-address Home is private; a city or ZIP home area ("Peoria, IL") is an ordinary place name.
  const s = getSettings(userId);
  const homeLabel = s.homePrecision === "address" ? s.homeLabel : null;
  const a = end(userInput.startLocation, userInput.startLat, userInput.startLon, userInput.startSaved, homeLabel);
  const b = end(userInput.endLocation, userInput.endLat, userInput.endLon, userInput.endSaved, homeLabel);
  return { ok: true, v: {
    date: userInput.date, milesX100: miles, roundTrip: !!userInput.roundTrip, description: (userInput.description ?? "").trim().slice(0, 500),
    startLocation: a.label, endLocation: b.label, startLat: a.lat, startLon: a.lon, endLat: b.lat, endLon: b.lon,
  } };
}

export function createTrip(userId: string, input: TripInput): { ok: true; id: string } | { error: string } {
  const c = clean(userId, input);
  if ("error" in c) return c;
  const id = newId();
  getDb().insert(mileageTrips).values({ id, userId, ...c.v }).run();
  return { ok: true, id };
}
export function updateTrip(userId: string, id: string, input: TripInput): { ok: true } | { error: string } {
  const c = clean(userId, input);
  if ("error" in c) return c;
  const r = getDb().update(mileageTrips).set(c.v).where(and(eq(mileageTrips.id, id), eq(mileageTrips.userId, userId))).run();
  return r.changes ? { ok: true } : { error: "Trip not found." };
}
export function removeTrip(userId: string, id: string) {
  getDb().delete(mileageTrips).where(and(eq(mileageTrips.id, id), eq(mileageTrips.userId, userId))).run();
}

/** Whether the person has logged any trip at all, whatever the period shown. */
export function hasTrips(userId: string): boolean {
  return !!getDb().select({ id: mileageTrips.id }).from(mileageTrips).where(eq(mileageTrips.userId, userId)).limit(1).get();
}

export interface TripFilter { from?: string; to?: string }
export function queryTrips(userId: string, f: TripFilter = {}, order: "asc" | "desc" = "desc"): TripView[] {
  const conds = [eq(mileageTrips.userId, userId)];
  if (f.from && isDate(f.from)) conds.push(gte(mileageTrips.date, f.from));
  if (f.to && isDate(f.to)) conds.push(lte(mileageTrips.date, f.to));
  const rows = getDb().select().from(mileageTrips).where(and(...conds))
    .orderBy(order === "asc" ? asc(mileageTrips.date) : desc(mileageTrips.date), asc(mileageTrips.createdAt)).all();
  const rates = listRates(userId);
  return rows.map((r) => ({
    id: r.id, date: r.date, milesX100: r.milesX100, roundTrip: r.roundTrip, totalMilesX100: effectiveMilesX100(r),
    description: r.description, startLocation: r.startLocation, endLocation: r.endLocation,
    startLat: r.startLat, startLon: r.startLon, endLat: r.endLat, endLon: r.endLon,
    rateX10000: rateForDate(rates, r.date)?.rateX10000 ?? null,
  }));
}

// ---------- frequent trips ----------
export function listFrequent(userId: string) {
  return getDb().select().from(frequentTrips).where(eq(frequentTrips.userId, userId)).orderBy(asc(frequentTrips.label)).all();
}
export function saveFrequent(userId: string, label: string, input: TripInput): { ok: true } | { error: string } {
  if (!label.trim()) return { error: "Give the frequent trip a name." };
  const c = clean(userId, { ...input, date: "2000-01-01" });
  if ("error" in c) return c;
  const { date: _d, ...rest } = c.v;
  void _d;
  const existing = listFrequent(userId).find((f) => f.label.toLowerCase() === label.trim().toLowerCase());
  if (existing) getDb().update(frequentTrips).set(rest).where(eq(frequentTrips.id, existing.id)).run();
  else getDb().insert(frequentTrips).values({ id: newId(), userId, label: label.trim().slice(0, 60), ...rest }).run();
  return { ok: true };
}
export function removeFrequent(userId: string, id: string) {
  getDb().delete(frequentTrips).where(and(eq(frequentTrips.id, id), eq(frequentTrips.userId, userId))).run();
}

// ---------- keeping the rate current ----------
export const IRS_RATES_URL = "https://www.irs.gov/tax-professionals/standard-mileage-rates";
export const CHECK_MONTH_CHOICES = [1, 3, 6] as const;
export const DEFAULT_CHECK_MONTHS = 1;

const dayNumber = (iso: string) => Math.floor(Date.parse(iso + "T00:00:00Z") / 86_400_000);

function addMonths(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

/**
 * The IRS sometimes changes the rate mid-year, and the app can't look it up itself. So we ask the user to
 * re-confirm it against the IRS on the schedule the user chose (1, 3 or 6 months), plus every December/January.
 */
export function rateReminder(checkedAt: string | null, hasRates: boolean, today: string, months: number = DEFAULT_CHECK_MONTHS): { due: boolean; daysSince: number | null; newYear: boolean } {
  if (!hasRates) return { due: false, daysSince: null, newYear: false }; // the "no rate set" notice covers this
  const month = Number(today.slice(5, 7));
  const year = Number(today.slice(0, 4));
  // The IRS announces the next year's rate in December: from Dec 1 through Jan 31, ask again until it has been checked since Dec 1.
  const windowStart = month === 12 ? `${year}-12-01` : month === 1 ? `${year - 1}-12-01` : null;
  const valid = !!checkedAt && isDate(checkedAt);
  const daysSince = valid ? dayNumber(today) - dayNumber(checkedAt!) : null;
  const newYear = windowStart !== null && (!valid || checkedAt! < windowStart);
  const next = valid ? addMonths(checkedAt!, months) : null;
  return { due: newYear || !valid || today >= next!, daysSince, newYear };
}

export const todayIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function getRateCheckedAt(userId: string): string | null {
  return getDb().select({ v: organizations.mileageRateCheckedAt }).from(organizations).where(eq(organizations.id, orgIdOf(userId))).get()?.v ?? null;
}
export function confirmRateChecked(userId: string, today = todayIso()) {
  getDb().update(organizations).set({ mileageRateCheckedAt: today }).where(eq(organizations.id, orgIdOf(userId))).run();
}

export function getCheckMonths(userId: string): number {
  return getDb().select({ v: organizations.mileageCheckMonths }).from(organizations).where(eq(organizations.id, orgIdOf(userId))).get()?.v ?? DEFAULT_CHECK_MONTHS;
}
export function setCheckMonths(userId: string, months: number): { ok: true } | { error: string } {
  if (!(CHECK_MONTH_CHOICES as readonly number[]).includes(months)) return { error: "Choose 1, 3 or 6 months." };
  getDb().update(organizations).set({ mileageCheckMonths: months }).where(eq(organizations.id, orgIdOf(userId))).run();
  return { ok: true };
}
