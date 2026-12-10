import { centsToInput, formatCents } from "@/lib/money";

/** "2026-12-10" gives "Dec 10"; a year other than the current one adds "’25". Parsed at noon so time zones can't shift the day. */
export function shortDate(iso: string | null | undefined, now = new Date()): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "No date";
  const dt = new Date(iso + "T12:00:00");
  if (Number.isNaN(dt.getTime())) return "No date";
  const base = dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return dt.getFullYear() === now.getFullYear() ? base : `${base} ’${String(dt.getFullYear()).slice(2)}`;
}

/** Old names looked like "Starbucks, $14.27". Drops that trailing total when it equals the row's total; otherwise leaves the name alone. */
export function stripTotalSuffix(name: string, totalCents: number | null): string {
  if (totalCents === null) return name;
  const suffix = `, ${formatCents(totalCents)}`;
  if (name.endsWith(suffix) && name.length > suffix.length) return name.slice(0, -suffix.length);
  const plain = `, $${centsToInput(totalCents)}`;
  return name.endsWith(plain) && name.length > plain.length ? name.slice(0, -plain.length) : name;
}

/** Which Home summary tiles show: "Not yet submitted" always (when there are expenses); "Awaiting reimbursement" only if something is reimbursable. */
export function homeTiles(rows: { reimbursable: boolean }[]): { notSubmitted: boolean; awaiting: boolean } {
  return { notSubmitted: rows.length > 0, awaiting: rows.some((r) => r.reimbursable) };
}
