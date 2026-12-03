import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { accounts } from "@/db/schema";
import type { ParsedAccount } from "./accounts-import";
import { orgIdOf } from "./org";
import { newId } from "./expenses";

const num = (s: string) => parseFloat(s);

/** Accounts for one year's chart (or all years when `year` is omitted), in numeric order. */
export function listAccounts(userId: string, includeArchived = true, year?: number) {
  const conds = [eq(accounts.orgId, orgIdOf(userId))];
  if (!includeArchived) conds.push(isNull(accounts.archivedAt));
  if (year !== undefined) conds.push(eq(accounts.chartYear, year));
  const rows = getDb().select().from(accounts).where(and(...conds)).orderBy(asc(accounts.sort), asc(accounts.createdAt)).all();
  return rows.sort((a, b) => b.chartYear - a.chartYear || num(a.number) - num(b.number) || a.name.localeCompare(b.name));
}

export function listChartYears(userId: string): { year: number; total: number; active: number }[] {
  const rows = getDb()
    .select({ year: accounts.chartYear, total: sql<number>`count(*)`, active: sql<number>`sum(case when ${accounts.archivedAt} is null then 1 else 0 end)` })
    .from(accounts)
    .where(eq(accounts.orgId, orgIdOf(userId)))
    .groupBy(accounts.chartYear)
    .all();
  return rows.sort((a, b) => b.year - a.year);
}

export function createAccount(userId: string, number: string, name: string, group: string | null, year: number) {
  const n = number.trim();
  const nm = name.trim();
  if (!n || !nm) return { error: "Both a number and a name are required." } as const;
  const dup = getDb().select({ id: accounts.id }).from(accounts).where(and(eq(accounts.orgId, orgIdOf(userId)), eq(accounts.chartYear, year), eq(accounts.number, n))).get();
  if (dup) return { error: `Account ${n} already exists in the ${year} chart.` } as const;
  const id = newId();
  getDb().insert(accounts).values({ id, userId, orgId: orgIdOf(userId), chartYear: year, number: n, name: nm, groupName: group }).run();
  return { id } as const;
}

export function updateAccount(userId: string, id: string, patch: { number?: string; name?: string; archived?: boolean }) {
  const db = getDb();
  const cur = db.select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.orgId, orgIdOf(userId)))).get();
  if (!cur) return { error: "Not found" } as const;
  const set: Partial<typeof accounts.$inferInsert> = {};
  if (patch.name !== undefined) {
    if (!patch.name.trim()) return { error: "Name can't be empty." } as const;
    set.name = patch.name.trim();
  }
  if (patch.number !== undefined && patch.number.trim() !== cur.number) {
    const n = patch.number.trim();
    if (!n) return { error: "Number can't be empty." } as const;
    const dup = db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.orgId, orgIdOf(userId)), eq(accounts.chartYear, cur.chartYear), eq(accounts.number, n))).get();
    if (dup) return { error: `Account ${n} already exists in the ${cur.chartYear} chart.` } as const;
    set.number = n;
  }
  if (patch.archived !== undefined) set.archivedAt = patch.archived ? new Date().toISOString() : null;
  if (Object.keys(set).length) db.update(accounts).set(set).where(eq(accounts.id, id)).run();
  return { ok: true } as const;
}

/**
 * "add": only accounts whose number is not yet in this year's chart are added; nothing else changes.
 * "replace": make this year's chart match the file. New numbers are added, existing numbers take the
 * file's name/group (and are restored if archived), and numbers missing from the file are archived.
 * Nothing is ever deleted, so receipts already filed keep their account.
 */
export type ImportMode = "add" | "replace";

export function planImport(userId: string, parsed: ParsedAccount[], year: number, mode: ImportMode = "add") {
  const existing = new Map(listAccounts(userId, true, year).map((a) => [a.number, a]));
  const inFile = new Set(parsed.map((p) => p.number));
  const fresh = parsed.filter((p) => !existing.has(p.number));
  const present = parsed.filter((p) => existing.has(p.number));
  const changed = present.filter((p) => existing.get(p.number)!.name !== p.name);
  const restored = present.filter((p) => existing.get(p.number)!.archivedAt !== null);
  const toArchive = mode === "replace" ? [...existing.values()].filter((a) => !a.archivedAt && !inFile.has(a.number)) : [];
  return {
    fresh,
    present: present.length,
    renamed: changed.map((p) => ({ number: p.number, current: existing.get(p.number)!.name, incoming: p.name })),
    restored: mode === "replace" ? restored.length : 0,
    toArchive: toArchive.map((a) => ({ number: a.number, name: a.name })),
  };
}

export function applyImport(userId: string, parsed: ParsedAccount[], year: number, mode: ImportMode = "add") {
  const plan = planImport(userId, parsed, year, mode);
  const db = getDb();
  const existing = new Map(listAccounts(userId, true, year).map((a) => [a.number, a]));
  const base = existing.size;
  const archiveIds = plan.toArchive.map((a) => existing.get(a.number)!.id);
  const ts = new Date().toISOString();
  db.transaction((tx) => {
    plan.fresh.forEach((p, i) =>
      tx.insert(accounts).values({ id: newId(), userId, orgId: orgIdOf(userId), chartYear: year, number: p.number, name: p.name, groupName: p.group, sort: base + i }).run(),
    );
    if (mode === "replace") {
      for (const p of parsed) {
        const cur = existing.get(p.number);
        if (cur) tx.update(accounts).set({ name: p.name, groupName: p.group, archivedAt: null }).where(eq(accounts.id, cur.id)).run();
      }
      if (archiveIds.length) tx.update(accounts).set({ archivedAt: ts }).where(inArray(accounts.id, archiveIds)).run();
    }
  });
  return {
    added: plan.fresh.length,
    alreadyPresent: plan.present,
    updated: mode === "replace" ? plan.renamed.length : 0,
    restored: plan.restored,
    archived: archiveIds.length,
  };
}

/** Start a new year from last year's active accounts (then import or edit as needed). */
export function copyYear(userId: string, fromYear: number, toYear: number) {
  const db = getDb();
  if (listAccounts(userId, true, toYear).length > 0) return { error: `The ${toYear} chart already has accounts.` } as const;
  const src = listAccounts(userId, false, fromYear);
  if (src.length === 0) return { error: `There is no ${fromYear} chart to copy.` } as const;
  db.transaction((tx) => {
    src.forEach((a, i) =>
      tx.insert(accounts).values({ id: newId(), userId, orgId: orgIdOf(userId), chartYear: toYear, number: a.number, name: a.name, groupName: a.groupName, sort: i }).run(),
    );
  });
  return { copied: src.length } as const;
}
