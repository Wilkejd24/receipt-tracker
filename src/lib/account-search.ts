export interface SearchableAccount {
  id: string;
  number: string;
  name: string;
  groupName: string | null;
  archivedAt: string | null;
}

/**
 * Filters accounts by what the user typed. Every word must appear somewhere in
 * "number name group" (case-insensitive). A number typed at the start ranks first,
 * then matches in the name, then matches only in the group. Empty query = everything in order.
 * Header accounts (like 5600, the parent of 5601, 5603...) sink to the bottom unless their exact number is typed.
 */
export function searchAccounts<T extends SearchableAccount>(list: T[], query: string, keepIds: string[] = []): T[] {
  const keep = new Set(keepIds);
  const visible = list.filter((a) => !a.archivedAt || keep.has(a.id));
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return visible;

  const headers = new Set(list.map((a) => (a.groupName ?? "").split(" ")[0]).filter(Boolean));
  const scored: { a: T; s: number }[] = [];
  for (const a of visible) {
    const num = a.number.toLowerCase();
    const name = a.name.toLowerCase();
    const group = (a.groupName ?? "").toLowerCase();
    let score = 0;
    let ok = true;
    for (const w of words) {
      if (num.startsWith(w)) score += 100;
      else if (num.includes(w)) score += 40;
      else if (name.startsWith(w)) score += 30;
      else if (name.includes(w)) score += 20;
      else if (group.includes(w)) score += 5;
      else { ok = false; break; }
    }
    if (ok && headers.has(a.number) && !words.includes(num)) score -= 1000;
    if (ok) scored.push({ a, s: score });
  }
  // stable: keep the original (numeric) order within equal scores
  return scored.map((x, i) => ({ ...x, i })).sort((x, y) => y.s - x.s || x.i - y.i).map((x) => x.a);
}
