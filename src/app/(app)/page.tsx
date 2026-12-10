import PageTitle from "@/components/PageTitle";
import Link from "next/link";
import { AuthError, currentUser } from "@/lib/api";
import { listDrafts, listExpenses } from "@/lib/expenses";
import { formatCents } from "@/lib/money";
import QuickCapture from "@/components/QuickCapture";
import SetupChecklist from "@/components/SetupChecklist";
import { setupChecklist } from "@/lib/setup-checklist";
import { homeTiles, shortDate, stripTotalSuffix } from "@/lib/dates";
import DraftList from "@/components/DraftList";
import { CarIcon, ChevronIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await currentUser();
  if (!me) throw new AuthError();
  const userId = me.id;
  const checklist = me.role === "admin" ? setupChecklist(userId) : null;
  const rows = listExpenses(userId);
  const drafts = listDrafts(userId);
  const owed = rows.filter((r) => r.reimbursable && r.status !== "reimbursed");
  const owedCents = owed.reduce((s, r) => s + (r.totalCents ?? 0), 0);
  const pending = rows.filter((r) => r.status === "unsubmitted");
  const pendingCents = pending.reduce((s, r) => s + (r.totalCents ?? 0), 0);
  const tiles = homeTiles(rows);
  const recent = rows.slice(0, 3);

  return (
    <main className="space-y-6">
      <PageTitle>Receipts &amp; Mileage</PageTitle>

      <QuickCapture />
      <Link href="/mileage?add=1" className="btn btn-dark btn-lg !min-h-[72px] !rounded-2xl text-xl">
        <CarIcon /> Add mileage
      </Link>

      {checklist && <SetupChecklist items={checklist} />}

      <DraftList drafts={drafts} />

      {tiles.notSubmitted && (
        <section aria-label="Summary" className={`grid gap-3 ${tiles.awaiting ? "grid-cols-2" : "grid-cols-1"}`}>
          <div className="card !bg-espresso !ring-espresso text-porcelain">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-terracotta-50">Not yet submitted</p>
            <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{formatCents(pendingCents)}</p>
            <p className="mt-1 text-sm text-terracotta-50">{pending.length} {pending.length === 1 ? "expense" : "expenses"}</p>
          </div>
          {tiles.awaiting && (
            <div className="card">
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-slate-500">Awaiting reimbursement</p>
              <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{formatCents(owedCents)}</p>
            </div>
          )}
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
                    <p className="truncate font-medium">{stripTotalSuffix(e.name || e.vendor || "Untitled", e.totalCents)}</p>
                    <p className="text-sm text-slate-500">{shortDate(e.date)}</p>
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
