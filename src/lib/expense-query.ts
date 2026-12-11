import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { accounts, expenseAllocations, expenseFiles, expenses, settings, users } from "@/db/schema";
import { buildWhere, type ExpenseFilter, type SortKey } from "./filters";

export interface AllocationView {
  accountId: string | null;
  number: string;
  name: string;
  amountCents: number | null; // resolved: a single allocation takes the whole total
}

export type ExpenseRow = typeof expenses.$inferSelect;
export interface ExpenseView extends ExpenseRow {
  allocations: AllocationView[];
  /** Display name of the owner; set only by `queryOrgExpenses`. */
  ownerName?: string;
  files: { id: string; kind: "image" | "pdf"; processedPath: string | null; originalPath: string; pageCount: number | null }[];
}

/** Sort key for "group by account": the first allocation's account number, numerically. */
function accountSortKey(e: ExpenseView): number {
  const n = parseFloat(e.allocations[0]?.number ?? "");
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

export function sortExpenses(list: ExpenseView[], sort: SortKey): ExpenseView[] {
  const byDateAsc = (a: ExpenseView, b: ExpenseView) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.createdAt.localeCompare(b.createdAt);
  const out = [...list];
  if (sort === "date_asc") out.sort(byDateAsc);
  else if (sort === "account") out.sort((a, b) => accountSortKey(a) - accountSortKey(b) || byDateAsc(a, b));
  else if (sort === "amount_desc") out.sort((a, b) => (b.totalCents ?? 0) - (a.totalCents ?? 0));
  else out.sort((a, b) => byDateAsc(b, a));
  return out;
}

/** Runs a filter and returns expenses with their (resolved) account allocations and files. */
export function queryExpenses(userId: string, f: ExpenseFilter, sort: SortKey = "date_desc", opts: { withFiles?: boolean } = {}): ExpenseView[] {
  const rows = getDb().select().from(expenses).where(buildWhere(userId, f)).orderBy(desc(expenses.date), desc(expenses.createdAt)).all();
  return hydrate(rows, sort, opts);
}

/**
 * Saved (non-draft) expenses of everyone in one organization, for admin read-only views. Filters by the owner's
 * `users.orgId`, so pass the signed-in admin's `currentUser().orgId`. Only a date range is supported; each view
 * carries `ownerName`.
 */
export function queryOrgExpenses(orgId: string, f: { from?: string; to?: string } = {}, sort: SortKey = "date_desc"): ExpenseView[] {
  const c = [eq(users.orgId, orgId), eq(expenses.isDraft, false)];
  if (f.from) c.push(gte(expenses.date, f.from));
  if (f.to) c.push(lte(expenses.date, f.to));
  const rows = getDb()
    .select({ e: expenses, name: users.name, email: users.email, displayName: settings.displayName })
    .from(expenses)
    .innerJoin(users, eq(users.id, expenses.userId))
    .leftJoin(settings, eq(settings.userId, users.id))
    .where(and(...c))
    .orderBy(desc(expenses.date), desc(expenses.createdAt))
    .all();
  const owner = new Map(rows.map((r) => [r.e.id, r.displayName?.trim() || r.name?.trim() || r.email || "Unknown"]));
  return hydrate(rows.map((r) => r.e), sort, {}).map((v) => ({ ...v, ownerName: owner.get(v.id) }));
}

function hydrate(rows: ExpenseRow[], sort: SortKey, opts: { withFiles?: boolean }): ExpenseView[] {
  const db = getDb();
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  // chunk to stay under SQLite's variable limit
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 500) chunks.push(ids.slice(i, i + 500));

  const allocBy = new Map<string, AllocationView[]>();
  const filesBy = new Map<string, ExpenseView["files"]>();
  for (const chunk of chunks) {
    const allocs = db
      .select({ expenseId: expenseAllocations.expenseId, accountId: expenseAllocations.accountId, amountCents: expenseAllocations.amountCents, number: accounts.number, name: accounts.name })
      .from(expenseAllocations)
      .leftJoin(accounts, eq(accounts.id, expenseAllocations.accountId))
      .where(inArray(expenseAllocations.expenseId, chunk))
      .orderBy(asc(expenseAllocations.position))
      .all();
    for (const a of allocs) {
      allocBy.set(a.expenseId, [...(allocBy.get(a.expenseId) ?? []), { accountId: a.accountId, number: a.number ?? "", name: a.name ?? "", amountCents: a.amountCents }]);
    }
    if (opts.withFiles) {
      const files = db
        .select({ expenseId: expenseFiles.expenseId, id: expenseFiles.id, kind: expenseFiles.kind, processedPath: expenseFiles.processedPath, originalPath: expenseFiles.originalPath, pageCount: expenseFiles.pageCount })
        .from(expenseFiles)
        .where(inArray(expenseFiles.expenseId, chunk))
        .orderBy(asc(expenseFiles.position))
        .all();
      for (const f2 of files) filesBy.set(f2.expenseId, [...(filesBy.get(f2.expenseId) ?? []), f2]);
    }
  }

  const views: ExpenseView[] = rows.map((r) => {
    const a = allocBy.get(r.id) ?? [];
    return {
      ...r,
      allocations: a.length === 1 ? [{ ...a[0], amountCents: r.totalCents }] : a,
      files: filesBy.get(r.id) ?? [],
    };
  });
  return sortExpenses(views, sort);
}

export function summarize(list: ExpenseView[]) {
  return { count: list.length, totalCents: list.reduce((s, e) => s + (e.totalCents ?? 0), 0) };
}

/** Marks every expense as part of an export (and optionally as submitted). Returns the batch id. */
export function recordExport(userId: string, kind: string, filterDescription: string, ids: string[], markSubmitted: boolean): void {
  const db = getDb();
  const ts = new Date().toISOString();
  db.transaction((tx) => {
    tx.run(sql`insert into export_batches (id, user_id, kind, filter_description, expense_count) values (${crypto.randomUUID()}, ${userId}, ${kind}, ${filterDescription}, ${ids.length})`);
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      tx.update(expenses).set({ lastExportedAt: ts }).where(inArray(expenses.id, chunk)).run();
      if (markSubmitted) {
        tx.run(sql`update expenses set status = 'submitted', submitted_at = coalesce(submitted_at, ${ts}), updated_at = ${ts} where status = 'unsubmitted' and id in (${sql.join(chunk.map((id) => sql`${id}`), sql`, `)})`);
      }
    }
  });
}

/** Bulk status change for a set of ids. */
export function bulkSetStatus(userId: string, ids: string[], status: "submitted" | "reimbursed" | "unsubmitted"): number {
  const db = getDb();
  const ts = new Date().toISOString();
  let n = 0;
  db.transaction((tx) => {
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const submittedAt = status === "unsubmitted" ? null : sql`coalesce(submitted_at, ${ts})`;
      const reimbursedAt = status === "reimbursed" ? sql`coalesce(reimbursed_at, ${ts})` : null;
      const r = tx.run(sql`update expenses set status = ${status}, submitted_at = ${submittedAt}, reimbursed_at = ${reimbursedAt}, updated_at = ${ts}
        where user_id = ${userId} and id in (${sql.join(chunk.map((id) => sql`${id}`), sql`, `)})`);
      n += r.changes;
    }
  });
  return n;
}

/** Quick change from a swipe: set the status and/or the reimbursable flag on one expense. */
export function quickUpdate(userId: string, id: string, patch: { status?: "submitted" | "reimbursed" | "unsubmitted"; reimbursable?: boolean }): boolean {
  const db = getDb();
  if (patch.status && !bulkSetStatus(userId, [id], patch.status)) return false;
  if (patch.reimbursable !== undefined) {
    const r = db.run(sql`update expenses set reimbursable = ${patch.reimbursable ? 1 : 0}, updated_at = ${new Date().toISOString()} where id = ${id} and user_id = ${userId}`);
    return r.changes > 0;
  }
  return true;
}
