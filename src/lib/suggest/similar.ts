import type { ExampleExpense } from "./types";

const tokens = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2));

export function similarity(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Past categorized expenses most similar (by vendor + name words) to this receipt. */
export function pickExamples(
  past: (ExampleExpense & { text?: string })[],
  vendor: string,
  name: string,
  limit = 8,
): ExampleExpense[] {
  const q = `${vendor} ${name}`;
  return past
    .map((p) => ({ p, s: similarity(q, p.text ?? `${p.vendor} ${p.name}`) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .filter((x, i) => x.s > 0 || i < 3) // always include a few so the model sees the user's habits
    .map((x) => ({ vendor: x.p.vendor, name: x.p.name, accountNumber: x.p.accountNumber, accountName: x.p.accountName, totalCents: x.p.totalCents }));
}
