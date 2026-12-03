import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { accounts } from "@/db/schema";
import type { ParsedAccount } from "./accounts-import";
import { newId } from "./expenses";

const num = (s: string) => parseFloat(s);

export function listAccounts(userId: string, includeArchived = true) {
  const rows = getDb()
    .select()
    .from(accounts)
    .where(includeArchived ? eq(accounts.userId, userId) : and(eq(accounts.userId, userId), isNull(accounts.archivedAt)))
    .orderBy(asc(accounts.sort), asc(accounts.createdAt))
    .all();
  // numeric order (5050 < 5050.1 < 5060), then name
  return rows.sort((a, b) => num(a.number) - num(b.number) || a.name.localeCompare(b.name));
}

export function createAccount(userId: string, number: string, name: string, group: string | null = null) {
  const n = number.trim();
  const nm = name.trim();
  if (!n || !nm) return { error: "Both a number and a name are required." } as const;
  const dup = getDb().select({ id: accounts.id }).from(accounts).where(and(eq(accounts.userId, userId), eq(accounts.number, n))).get();
  if (dup) return { error: `Account ${n} already exists.` } as const;
  const id = newId();
  getDb().insert(accounts).values({ id, userId, number: n, name: nm, groupName: group }).run();
  return { id } as const;
}

export function updateAccount(userId: string, id: string, patch: { number?: string; name?: string; archived?: boolean }) {
  const db = getDb();
  const cur = db.select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId))).get();
  if (!cur) return { error: "Not found" } as const;
  const set: Partial<typeof accounts.$inferInsert> = {};
  if (patch.name !== undefined) {
    if (!patch.name.trim()) return { error: "Name can't be empty." } as const;
    set.name = patch.name.trim();
  }
  if (patch.number !== undefined && patch.number.trim() !== cur.number) {
    const n = patch.number.trim();
    if (!n) return { error: "Number can't be empty." } as const;
    const dup = db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.userId, userId), eq(accounts.number, n))).get();
    if (dup) return { error: `Account ${n} already exists.` } as const;
    set.number = n;
  }
  if (patch.archived !== undefined) set.archivedAt = patch.archived ? new Date().toISOString() : null;
  if (Object.keys(set).length) db.update(accounts).set(set).where(eq(accounts.id, id)).run();
  return { ok: true } as const;
}

export function planImport(userId: string, parsed: ParsedAccount[]) {
  const existing = new Map(listAccounts(userId).map((a) => [a.number, a]));
  const fresh = parsed.filter((p) => !existing.has(p.number));
  const present = parsed.filter((p) => existing.has(p.number));
  const renamed = present.filter((p) => existing.get(p.number)!.name !== p.name);
  return { fresh, present: present.length, renamed: renamed.map((p) => ({ number: p.number, current: existing.get(p.number)!.name, incoming: p.name })) };
}

/** Adds accounts that are new; existing numbers are left untouched (your renames are never overwritten). */
export function applyImport(userId: string, parsed: ParsedAccount[]) {
  const plan = planImport(userId, parsed);
  const db = getDb();
  const base = listAccounts(userId).length;
  db.transaction((tx) => {
    plan.fresh.forEach((p, i) =>
      tx.insert(accounts).values({ id: newId(), userId, number: p.number, name: p.name, groupName: p.group, sort: base + i }).run(),
    );
  });
  return { added: plan.fresh.length, alreadyPresent: plan.present };
}
