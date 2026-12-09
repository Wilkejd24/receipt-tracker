import PageTitle from "@/components/PageTitle";
import Link from "next/link";
import { currentUserId } from "@/lib/api";
import { listDrafts, listExpenses } from "@/lib/expenses";
import { formatCents } from "@/lib/money";
import QuickCapture from "@/components/QuickCapture";
import { CarIcon, ChevronIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function Home() {
  const userId = await currentUserId();
  const rows = listExpenses(userId);
  const drafts = listDrafts(userId);
  const owed = rows.filter((r) => r.reimbursable && r.status !== "reimbursed");
  const owedCents = owed.reduce((s, r) => s + (r.totalCents ?? 0), 0);
  const toSubmit = rows.filter((r) => r.status === "unsubmitted").length;
  const recent = rows.slice(0, 3);

  return (
    <main className="space-y-6">
      <PageTitle>Receipts &amp; Mileage</PageTitle>

      <QuickCapture />
      <Link href="/mileage?add=1" className="btn btn-dark btn-lg !min-h-[72px] !rounded-2xl text-xl">
        <CarIcon /> Add mileage
      </Link>

      {drafts.length > 0 && (
        <section aria-label="Waiting for review" className="space-y-2">
          <h2 className="font-display text-lg font-bold">Waiting for review</h2>
          <ul className="list">
            {drafts.map((d) => (
              <li key={d.id}>
                <Link href={`/expenses/${d.id}/review`} className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                  <span className="min-w-0 truncate font-medium">{d.vendor || "New receipt"}</span>
                  <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-sm font-medium text-brand">Review <ChevronIcon /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {rows.length > 0 && (
        <section aria-label="Summary" className="grid grid-cols-2 gap-3">
          <div className="card !bg-espresso !ring-espresso text-porcelain">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-terracotta-50">Awaiting reimbursement</p>
            <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{formatCents(owedCents)}</p>
          </div>
          <div className="card">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Not yet submitted</p>
            <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{toSubmit}</p>
          </div>
        </section>
      )}

      <section aria-labelledby="recent" className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 id="recent" className="font-display text-lg font-bold">Recent</h2>
          {rows.length > 0 && <Link href="/expenses" className="text-sm font-medium text-brand underline underline-offset-2">View all</Link>}
        </div>
        {recent.length === 0 ? (
          <div className="card py-8 text-center">
            <p className="font-medium">No expenses yet</p>
            <p className="mt-1 text-sm text-slate-500">Snap a photo of a receipt and we’ll fill in the details.</p>
          </div>
        ) : (
          <ul className="list">
            {recent.map((e) => (
              <li key={e.id}>
                <Link href={`/expenses/${e.id}`} className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{e.name || e.vendor || "Untitled"}</p>
                    <p className="text-sm text-slate-500">{e.date ?? "No date"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium tabular-nums">{formatCents(e.totalCents)}</span>
                    <span className="text-slate-400"><ChevronIcon /></span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
