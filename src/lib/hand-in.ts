/** Most ids one expense filter may carry (the comma-separated `ids` param; see filters.ts). */
export const MAX_FILTER_IDS = 500;
/** Most ids the Hand in screen puts in one export URL (about 3,700 characters, under the 4,000 the endpoints accept). */
export const HAND_IN_MAX_IDS = 100;

/**
 * The filter query for handing in the ticked expenses: `status=unsubmitted&ids=a,b,c`.
 * Over the id limit it falls back to every unsubmitted expense, but only when every one is ticked.
 */
export function handInQuery(ticked: string[], all: string[], max = HAND_IN_MAX_IDS): { query: string } | { error: string } {
  if (ticked.length === 0) return { error: "Tick at least one expense to hand in." };
  if (ticked.length <= max) return { query: new URLSearchParams({ status: "unsubmitted", ids: ticked.join(",") }).toString().replace(/%2C/g, ",") };
  const chosen = new Set(ticked);
  if (all.length === ticked.length && all.every((id) => chosen.has(id))) return { query: "status=unsubmitted" };
  return { error: `Hand in up to ${max} at a time.` };
}

/** Church card and pay-me-back subtotals of the ticked expenses, in cents. */
export function handInTotals(items: { totalCents: number | null; reimbursable: boolean }[]) {
  let card = 0, own = 0;
  for (const e of items) {
    if (e.reimbursable) own += e.totalCents ?? 0;
    else card += e.totalCents ?? 0;
  }
  return { cardCents: card, ownCents: own, totalCents: card + own };
}
