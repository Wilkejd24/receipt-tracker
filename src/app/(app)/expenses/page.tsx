import PageTitle from "@/components/PageTitle";
import Link from "next/link";
import { Suspense } from "react";
import ExpensesToolbar from "@/components/ExpensesToolbar";
import { currentUserId } from "@/lib/api";
import { queryExpenses, summarize } from "@/lib/expense-query";
import { parseFilter } from "@/lib/filters";
import { formatCents } from "@/lib/money";
import { ChevronIcon, PlusIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filter = parseFilter(await searchParams);
  const rows = queryExpenses(await currentUserId(), filter, "date_desc");
  const { count, totalCents } = summarize(rows);
  const filtered = Object.keys(filter).length > 0;

  return (
    <main className="space-y-4">
      <div className="flex items-center justify-between">
        <PageTitle>Expenses</PageTitle>
        <Link href="/add" className="btn btn-primary btn-sm"><PlusIcon /> Add</Link>
      </div>
      <Suspense fallback={null}>
        <ExpensesToolbar count={count} totalLabel={formatCents(totalCents)} />
      </Suspense>
      {rows.length === 0 ? (
        filtered ? (
          <div className="card py-8 text-center">
            <p className="font-medium">No expenses match these filters</p>
            <p className="mt-1 text-sm text-slate-500">Try removing a filter or widening the date range.</p>
          </div>
        ) : (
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
                <Link href={`/expenses/${e.id}`} className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{e.name || e.vendor || "Untitled"}</p>
                    <p className="text-sm text-slate-500">{e.date ?? "No date"}</p>
                    {label && <p className="truncate text-xs text-slate-500">{label}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <p className="font-medium tabular-nums">{formatCents(e.totalCents)}</p>
                      <span className={`pill pill-${e.status}`}>{e.status}</span>
                    </div>
                    <span className="text-slate-400"><ChevronIcon /></span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
