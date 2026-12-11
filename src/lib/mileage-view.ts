/** How the Mileage tab shows trips, periods and rates. Client-safe: no database. */

/** 7000 -> "0.70", 6550 -> "0.655" (at least two decimals, no useless trailing zeros). */
export function formatRate(x: number): string {
  let s = (x / 10000).toFixed(4);
  while (s.endsWith("0") && /\.\d{3,}$/.test(s)) s = s.slice(0, -1);
  return s;
}

interface RowTrip { roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null }
const hasRoute = (t: RowTrip) => !!(t.startLocation?.trim() && t.endLocation?.trim());

/**
 * The line under a trip row's title: "Hospital visit · round trip". With no route the title is already the
 * purpose, so the meta is only "round trip" (or nothing).
 */
export function rowMeta(t: RowTrip): string {
  const parts = hasRoute(t) ? [t.description.trim()] : [];
  if (t.roundTrip) parts.push("round trip");
  return parts.filter(Boolean).join(" · ");
}

/** What one row pays, in cents, rounded per trip for display; null when no rate covers its date. */
export const rowCents = (t: { totalMilesX100: number; rateX10000: number | null }): number | null =>
  t.rateX10000 === null ? null : Math.round((t.totalMilesX100 * t.rateX10000) / 10000);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const parts = (d: string) => ({ y: Number(d.slice(0, 4)), m: MONTHS[Number(d.slice(5, 7)) - 1], day: Number(d.slice(8, 10)) });

/**
 * The period's dates for the summary line: "Dec 1 – 11", "Jan 1 – Dec 31, 2025", "Dec 5, 2025 – Jan 3".
 * The end is clamped to today (a month that's still going ends today). With no from/to (All), the range is
 * the first to last trip date, and "" when there are no trips. The year shows only when it isn't today's.
 */
export function rangeLabel(from: string, to: string, today: string, trips: { date: string }[] = []): string {
  let a = from, b = to;
  if (!a || !b) {
    if (!trips.length) return "";
    const dates = trips.map((t) => t.date).sort();
    a = a || dates[0];
    b = b || dates[dates.length - 1];
  }
  if (b > today && today >= a) b = today;
  const x = parts(a), y = parts(b);
  const thisYear = Number(today.slice(0, 4));
  if (a === b) return `${x.m} ${x.day}${x.y === thisYear ? "" : `, ${x.y}`}`;
  if (x.y !== y.y) return `${x.m} ${x.day}, ${x.y} – ${y.m} ${y.day}${y.y === thisYear ? "" : `, ${y.y}`}`;
  const yr = x.y === thisYear ? "" : `, ${x.y}`;
  return x.m === y.m ? `${x.m} ${x.day} – ${y.day}${yr}` : `${x.m} ${x.day} – ${y.m} ${y.day}${yr}`;
}
