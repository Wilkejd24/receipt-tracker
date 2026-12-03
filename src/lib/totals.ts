export interface TotalsInput {
  lineItemsCents: (number | null)[];
  taxCents: number | null;
  tipCents: number | null;
  totalCents: number | null;
  subtotalCents?: number | null;
}

export interface TotalsCheck {
  checked: boolean;
  mismatch: boolean;
  computedCents: number | null;
  diffCents: number | null;
}

/**
 * Flags (never alters) a receipt whose line items + tax + tip differ from the total
 * by more than max($0.02, 1%). Uses the subtotal when there are no line items.
 */
export function checkTotals(i: TotalsInput): TotalsCheck {
  const items = i.lineItemsCents.filter((c): c is number => c !== null);
  const base = items.length > 0 ? items.reduce((a, b) => a + b, 0) : (i.subtotalCents ?? null);
  if (base === null || i.totalCents === null) {
    return { checked: false, mismatch: false, computedCents: null, diffCents: null };
  }
  const computed = base + (i.taxCents ?? 0) + (i.tipCents ?? 0);
  const diff = computed - i.totalCents;
  const tolerance = Math.max(2, Math.round(Math.abs(i.totalCents) * 0.01));
  return { checked: true, mismatch: Math.abs(diff) > tolerance, computedCents: computed, diffCents: diff };
}
