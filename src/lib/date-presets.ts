/** Shortcuts used by the filter UI ("this month", "last month", ...). Dates are local-time YYYY-MM-DD. */
export function datePreset(kind: "this_month" | "last_month" | "this_year" | "last_year", today = new Date()): { from: string; to: string } {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const y = today.getFullYear();
  const m = today.getMonth();
  if (kind === "last_year") return { from: iso(new Date(y - 1, 0, 1)), to: iso(new Date(y - 1, 11, 31)) };
  if (kind === "this_year") return { from: iso(new Date(y, 0, 1)), to: iso(new Date(y, 11, 31)) };
  const start = kind === "this_month" ? new Date(y, m, 1) : new Date(y, m - 1, 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
  return { from: iso(start), to: iso(end) };
}
