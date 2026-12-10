import { and, eq, gte, lte, or, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { expenses } from "@/db/schema";
import { parseCents } from "./money";

export type SortKey = "date_desc" | "date_asc" | "account" | "amount_desc";
export type Status = "unsubmitted" | "submitted" | "reimbursed";

export interface ExpenseFilter {
  from?: string; // YYYY-MM-DD inclusive
  to?: string;
  accountId?: string;
  vendor?: string;
  status?: Status;
  reimbursable?: boolean;
  minCents?: number;
  maxCents?: number;
  paymentMethod?: string;
  q?: string;
  /** Only expenses with no account picked (their packet page reads "No account"). */
  noAccount?: boolean;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES: Status[] = ["unsubmitted", "submitted", "reimbursed"];

/** Reads a filter from URL query params (unknown/invalid values are ignored). */
export function parseFilter(p: URLSearchParams | Record<string, string | string[] | undefined>): ExpenseFilter {
  const get = (k: string): string | undefined => {
    const v = p instanceof URLSearchParams ? p.get(k) : p[k];
    const s = Array.isArray(v) ? v[0] : v;
    return s && s.trim() ? s.trim() : undefined;
  };
  const f: ExpenseFilter = {};
  const from = get("from");
  const to = get("to");
  if (from && DATE.test(from)) f.from = from;
  if (to && DATE.test(to)) f.to = to;
  const account = get("account");
  if (account) f.accountId = account;
  const vendor = get("vendor");
  if (vendor) f.vendor = vendor;
  const status = get("status") as Status | undefined;
  if (status && STATUSES.includes(status)) f.status = status;
  const r = get("reimbursable");
  if (r === "yes") f.reimbursable = true;
  if (r === "no") f.reimbursable = false;
  const min = parseCents(get("min"));
  const max = parseCents(get("max"));
  if (min !== null) f.minCents = min;
  if (max !== null) f.maxCents = max;
  const pm = get("pm");
  if (pm) f.paymentMethod = pm;
  const q = get("q");
  if (q) f.q = q;
  if (get("noaccount") === "1") f.noAccount = true;
  return f;
}

/** Inverse of parseFilter, for links and saved filters. */
export function filterToParams(f: ExpenseFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.accountId) p.set("account", f.accountId);
  if (f.vendor) p.set("vendor", f.vendor);
  if (f.status) p.set("status", f.status);
  if (f.reimbursable !== undefined) p.set("reimbursable", f.reimbursable ? "yes" : "no");
  if (f.minCents !== undefined) p.set("min", (f.minCents / 100).toFixed(2));
  if (f.maxCents !== undefined) p.set("max", (f.maxCents / 100).toFixed(2));
  if (f.paymentMethod) p.set("pm", f.paymentMethod);
  if (f.q) p.set("q", f.q);
  if (f.noAccount) p.set("noaccount", "1");
  return p;
}

export function parseSort(v: string | null | undefined): SortKey {
  return v === "date_asc" || v === "account" || v === "amount_desc" ? v : "date_desc";
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const contains = (col: SQL | AnyColumn, s: string) => sql`${col} LIKE ${"%" + likeEscape(s) + "%"} ESCAPE '\\'`;

/** SQL conditions for a filter. Drafts (unsaved receipts) are always excluded. */
export function buildWhere(userId: string, f: ExpenseFilter): SQL {
  const c: (SQL | undefined)[] = [eq(expenses.userId, userId), eq(expenses.isDraft, false)];
  if (f.from) c.push(gte(expenses.date, f.from));
  if (f.to) c.push(lte(expenses.date, f.to));
  if (f.status) c.push(eq(expenses.status, f.status));
  if (f.reimbursable !== undefined) c.push(eq(expenses.reimbursable, f.reimbursable));
  if (f.minCents !== undefined) c.push(gte(expenses.totalCents, f.minCents));
  if (f.maxCents !== undefined) c.push(lte(expenses.totalCents, f.maxCents));
  if (f.paymentMethod) c.push(contains(expenses.paymentMethod, f.paymentMethod));
  if (f.vendor) c.push(or(contains(expenses.vendor, f.vendor), contains(expenses.vendorNormalized, f.vendor.toLowerCase())));
  if (f.accountId) {
    // Match by account NUMBER so "5603" finds receipts from every year's chart.
    c.push(sql`exists (
      select 1 from expense_allocations ea
      join accounts a on a.id = ea.account_id
      where ea.expense_id = ${expenses.id}
        and a.user_id = ${userId}
        and a.number = (select number from accounts where id = ${f.accountId} and user_id = ${userId})
    )`);
  }
  if (f.noAccount) {
    c.push(sql`not exists (select 1 from expense_allocations ea where ea.expense_id = ${expenses.id} and ea.account_id is not null)`);
  }
  if (f.q) {
    // every word must appear in at least one of these fields
    for (const w of f.q.split(/\s+/).filter(Boolean)) {
      c.push(or(contains(expenses.name, w), contains(expenses.vendor, w), contains(expenses.purpose, w), contains(expenses.paymentMethod, w)));
    }
  }
  return and(...c.filter((x): x is SQL => !!x))!;
}

const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
};

/** Plain-English description of a filter, for the packet summary page. */
export function describeFilter(f: ExpenseFilter, accountLabel?: string): string {
  const parts: string[] = [];
  if (f.from && f.to) parts.push(`${fmtDate(f.from)} – ${fmtDate(f.to)}`);
  else if (f.from) parts.push(`from ${fmtDate(f.from)}`);
  else if (f.to) parts.push(`through ${fmtDate(f.to)}`);
  if (f.accountId) parts.push(`account ${accountLabel ?? "(selected)"}`);
  if (f.vendor) parts.push(`vendor contains “${f.vendor}”`);
  if (f.status) parts.push(`status ${f.status}`);
  if (f.reimbursable !== undefined) parts.push(f.reimbursable ? "reimbursable only" : "non-reimbursable only");
  if (f.minCents !== undefined) parts.push(`at least $${(f.minCents / 100).toFixed(2)}`);
  if (f.maxCents !== undefined) parts.push(`at most $${(f.maxCents / 100).toFixed(2)}`);
  if (f.paymentMethod) parts.push(`paid by ${f.paymentMethod}`);
  if (f.q) parts.push(`matching “${f.q}”`);
  if (f.noAccount) parts.push("no account");
  return parts.length ? parts.join("; ") : "All expenses";
}

export { datePreset } from "./date-presets";
