import Link from "next/link";
import { currentUserId } from "@/lib/api";
import { listExpenses } from "@/lib/expenses";
import { formatCents } from "@/lib/money";

export const dynamic = "force-dynamic";

const badge: Record<string, string> = {
  unsubmitted: "bg-slate-100 text-slate-700",
  submitted: "bg-blue-100 text-blue-800",
  reimbursed: "bg-green-100 text-green-800",
};

export default function ExpensesPage() {
  const rows = listExpenses(currentUserId());
  return (
    <main className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Expenses</h1>
        <Link href="/add" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add</Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-slate-500">No expenses yet. Tap Add to snap a receipt.</p>
      ) : (
        <ul className="divide-y rounded-xl bg-white ring-1 ring-slate-200">
          {rows.map((e) => (
            <li key={e.id}>
              <Link href={`/expenses/${e.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{e.name || e.vendor || "Untitled"}</p>
                  <p className="text-sm text-slate-500">{e.date ?? "No date"}</p>
                  {e.accountLabel && <p className="truncate text-xs text-slate-400">{e.accountLabel}</p>}
                </div>
                <div className="text-right">
                  <p className="font-medium">{formatCents(e.totalCents)}</p>
                  <span className={`rounded px-2 py-0.5 text-xs ${badge[e.status]}`}>{e.status}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
