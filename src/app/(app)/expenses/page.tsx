import PageTitle from "@/components/PageTitle";
import Link from "next/link";
import { Suspense } from "react";
import ExpensesToolbar from "@/components/ExpensesToolbar";
import { currentUserId } from "@/lib/api";
import DraftList from "@/components/DraftList";
import { listDrafts } from "@/lib/expenses";
import { queryExpenses, summarize } from "@/lib/expense-query";
import { filterToParams, parseFilter } from "@/lib/filters";
import { formatCents } from "@/lib/money";
import { stripTotalSuffix } from "@/lib/dates";
import ExpenseRow from "@/components/ExpenseRow";
import { PlusIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filter = parseFilter(await searchParams);
  const userId = await currentUserId();
  const rows = queryExpenses(userId, filter, "date_desc");
  const { count, totalCents } = summarize(rows);
  const unsub = summarize(rows.filter((e) => e.status === "unsubmitted"));
  // Expenses with no account print a packet page headed "No account"; the report panel warns about them.
  const noAccount = rows.filter((e) => !e.allocations.some((a) => a.accountId));
  const noAccountCount = { list: noAccount.length, unsubmitted: noAccount.filter((e) => e.status === "unsubmitted").length };
  const filtered = Object.keys(filter).length > 0;
  // Drafts have no date/account/status yet, so a filter would hide them anyway; show them only on the unfiltered list.
  const drafts = filtered ? [] : listDrafts(userId);

  return (
    <main className="space-y-4">
      <div className="flex items-center justify-between">
        <PageTitle>Expenses</PageTitle>
        <Link href="/add" className="btn btn-primary btn-sm"><PlusIcon /> Add</Link>
      </div>
      <Suspense fallback={null}>
        <ExpensesToolbar count={count} totalLabel={formatCents(totalCents)} unsubmitted={{ count: unsub.count, totalLabel: formatCents(unsub.totalCents) }} noAccount={noAccountCount} />
      </Suspense>
      <DraftList drafts={drafts} />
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
            <p className="font-medium">No expenses yet</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Snap a photo of a receipt and we’ll fill in the details.</p>
            <Link href="/add" className="btn btn-primary mt-4">Add your first receipt</Link>
          </div>
        )
      ) : (
        <ul className="list">
          {rows.map((e) => {
            const a = e.allocations;
            const label = a.length === 0 ? null : a.length === 1 ? `${a[0].number} ${a[0].name}` : `Split: ${a.map((x) => x.number).join(", ")}`;
            return (
              <li key={e.id}>
                <ExpenseRow e={{ id: e.id, title: stripTotalSuffix(e.name || e.vendor || "Untitled", e.totalCents), date: e.date, label, total: formatCents(e.totalCents), status: e.status, reimbursable: e.reimbursable }} />
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
