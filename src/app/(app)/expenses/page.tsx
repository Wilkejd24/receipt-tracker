import Link from "next/link";
import { currentUserId } from "@/lib/api";
import { listExpenses } from "@/lib/expenses";
import { formatCents } from "@/lib/money";
import { ChevronIcon, PlusIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default function ExpensesPage() {
  const rows = listExpenses(currentUserId());
  return (
    <main className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title">Expenses</h1>
        <Link href="/add" className="btn btn-primary btn-sm"><PlusIcon /> Add</Link>
      </div>
      {rows.length === 0 ? (
        <div className="card py-10 text-center">
          <p className="font-medium">No expenses yet</p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Snap a photo of a receipt and we’ll fill in the details.</p>
          <Link href="/add" className="btn btn-primary mt-4">Add your first receipt</Link>
        </div>
      ) : (
        <ul className="list">
          {rows.map((e) => (
            <li key={e.id}>
              <Link href={`/expenses/${e.id}`} className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                <div className="min-w-0">
                  <p className="truncate font-medium">{e.name || e.vendor || "Untitled"}</p>
                  <p className="text-sm text-slate-500">{e.date ?? "No date"}</p>
                  {e.accountLabel && <p className="truncate text-xs text-slate-500">{e.accountLabel}</p>}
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
          ))}
        </ul>
      )}
    </main>
  );
}
