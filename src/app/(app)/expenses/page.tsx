import Link from "next/link";
import { Suspense } from "react";
import ExpensesToolbar from "@/components/ExpensesToolbar";
import { currentUserId } from "@/lib/api";
import { queryExpenses, summarize } from "@/lib/expense-query";
import { parseFilter } from "@/lib/filters";
import { formatCents } from "@/lib/money";

export const dynamic = "force-dynamic";

const badge: Record<string, string> = {
  unsubmitted: "bg-slate-100 text-slate-700",
  submitted: "bg-blue-100 text-blue-800",
  reimbursed: "bg-green-100 text-green-800",
};

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filter = parseFilter(await searchParams);
  const rows = queryExpenses(currentUserId(), filter, "date_desc");
  const { count, totalCents } = summarize(rows);
  const filtered = Object.keys(filter).length > 0;

  return (
    <main className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Expenses</h1>
        <Link href="/add" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add</Link>
      </div>
      <Suspense fallback={null}>
        <ExpensesToolbar count={count} totalLabel={formatCents(totalCents)} />
      </Suspense>
      {rows.length === 0 ? (
        <p className="text-slate-500">{filtered ? "No expenses match these filters." : "No expenses yet. Tap Add to snap a receipt."}</p>
      ) : (
        <ul className="divide-y rounded-xl bg-white ring-1 ring-slate-200">
          {rows.map((e) => {
            const a = e.allocations;
            const label = a.length === 0 ? null : a.length === 1 ? `${a[0].number} ${a[0].name}` : `Split: ${a.map((x) => x.number).join(", ")}`;
            return (
              <li key={e.id}>
                <Link href={`/expenses/${e.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{e.name || e.vendor || "Untitled"}</p>
                    <p className="text-sm text-slate-500">{e.date ?? "No date"}</p>
                    {label && <p className="truncate text-xs text-slate-400">{label}</p>}
                  </div>
                  <div className="text-right">
                    <p className="font-medium">{formatCents(e.totalCents)}</p>
                    <span className={`rounded px-2 py-0.5 text-xs ${badge[e.status]}`}>{e.status}</span>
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
