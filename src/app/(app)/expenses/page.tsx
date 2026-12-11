import PageTitle from "@/components/PageTitle";
import Link from "next/link";
import { Suspense } from "react";
import ExpensesToolbar from "@/components/ExpensesToolbar";
import { currentUserId } from "@/lib/api";
import DraftList from "@/components/DraftList";
import { listDrafts } from "@/lib/expenses";
import { queryExpenses, summarize } from "@/lib/expense-query";
import { filterToParams, parseFilter, type Status } from "@/lib/filters";
import { formatCents } from "@/lib/money";
import { stripTotalSuffix } from "@/lib/dates";
import ExpenseRow from "@/components/ExpenseRow";

export const dynamic = "force-dynamic";

const TABS: [Status, string][] = [["unsubmitted", "To hand in"], ["submitted", "Handed in"], ["reimbursed", "Paid back"]];

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const filter = parseFilter(sp);
  // The tabs follow a receipt's life. A bare /expenses opens the first tab. Other filters with no status (an old
  // saved filter or bookmark, which meant every status) and "status=all" show every status.
  if (!sp.status && Object.keys(filter).length === 0) filter.status = "unsubmitted";
  const userId = await currentUserId();
  const rows = queryExpenses(userId, filter, "date_desc");
  const { count, totalCents } = summarize(rows);
  const { status: _tab, ...others } = filter;
  void _tab;
  const tabCount = queryExpenses(userId, { ...others, status: "unsubmitted" }).length;
  // The hand-in bar counts everything not yet handed in, whatever the filters or tab.
  const waiting = queryExpenses(userId, { status: "unsubmitted" });
  const waitingSum = summarize(waiting);
  const waitingNoAccount = waiting.filter((e) => !e.allocations.some((a) => a.accountId)).length;
  const filtered = Object.keys(others).length > 0;
  // Drafts and queued photos have no date/account/status yet: show them only on the unfiltered "To hand in" view.
  const showDrafts = !filtered && filter.status === "unsubmitted";
  const drafts = showDrafts ? listDrafts(userId) : [];
  const effectiveQuery = filterToParams(filter).toString();
  const tabHref = (s: Status) => {
    const p = filterToParams({ ...others, status: s });
    return `/expenses?${p}`;
  };

  return (
    <main className="space-y-4">
      <PageTitle>Expenses</PageTitle>
      <nav aria-label="Status" className="flex rounded-[10px] bg-alabaster-50 p-[3px] ring-1 ring-inset ring-alabaster">
        {TABS.map(([s, label]) => {
          const on = filter.status === s;
          return (
            <Link key={s} href={tabHref(s)} aria-current={on ? "page" : undefined}
              className={`flex min-h-[44px] flex-1 items-center justify-center rounded-lg px-1 text-center text-sm font-semibold transition ${on ? "bg-white text-ink shadow-sm" : "text-slate-500 hover:text-ink"}`}>
              {label}{s === "unsubmitted" && tabCount > 0 ? ` · ${tabCount}` : ""}
            </Link>
          );
        })}
      </nav>
      {!filter.status && (
        <p role="status" className="alert alert-neutral">
          Showing every status. <Link href={tabHref("unsubmitted")} className="inline-flex min-h-[44px] items-center font-semibold underline">Back to the tabs</Link>
        </p>
      )}
      <Suspense fallback={null}>
        <ExpensesToolbar count={count} totalLabel={formatCents(totalCents)} listQuery={effectiveQuery} />
      </Suspense>
      {showDrafts && <DraftList drafts={drafts} />}
      {filter.noAccount && (
        <p role="status" className="alert alert-warn">
          Showing only expenses with no account.{" "}
          <Link href={(() => { const q = filterToParams({ ...filter, noAccount: undefined }).toString(); return q ? `/expenses?${q}` : "/expenses"; })()} className="font-semibold underline">Show all</Link>
        </p>
      )}
      {rows.length === 0 ? (
        filtered ? (
          <div className="card py-8 text-center">
            <p className="font-medium">No expenses match these filters</p>
            <p className="mt-1 text-sm text-slate-500">Try removing a filter or widening the date range.</p>
          </div>
        ) : drafts.length > 0 ? null : (
          <div className="card py-10 text-center">
            <p className="font-medium">{filter.status === "submitted" ? "Nothing handed in and waiting" : filter.status === "reimbursed" ? "Nothing paid back yet" : "Nothing to hand in"}</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Tap the + button below to snap a photo of a receipt. We’ll fill in the details.</p>
          </div>
        )
      ) : (
        <ul className="list">
          {rows.map((e) => {
            const a = e.allocations;
            const label = a.length === 0 ? null : a.length === 1 ? `${a[0].number} ${a[0].name}` : `Split: ${a.map((x) => x.number).join(", ")}`;
            return (
              <li key={e.id}>
                <ExpenseRow e={{ id: e.id, title: stripTotalSuffix(e.name || e.vendor || "Untitled", e.totalCents), date: e.date, label, total: formatCents(e.totalCents), status: e.status, reimbursable: e.reimbursable, hasAccount: a.some((x) => x.accountId) }} />
              </li>
            );
          })}
        </ul>
      )}

      {waitingSum.count > 0 && (
        <>
          <div aria-hidden className="h-16" />
          <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 px-3">
            <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-ink py-3 pl-4 pr-3 text-porcelain shadow-lg">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{waitingSum.count} to hand in · {formatCents(waitingSum.totalCents)}</p>
                {waitingNoAccount > 0 && <p className="text-[13px] text-terracotta-50">{waitingNoAccount} {waitingNoAccount === 1 ? "needs" : "need"} an account</p>}
              </div>
              <Link href="/expenses/hand-in" className="btn btn-primary shrink-0 px-5">Hand in</Link>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
