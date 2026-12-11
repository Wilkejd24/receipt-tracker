import PageTitle from "@/components/PageTitle";
import Link from "next/link";
import { AuthError, currentUser } from "@/lib/api";
import { listDrafts, listExpenses } from "@/lib/expenses";
import { formatCents } from "@/lib/money";
import SetupChecklist from "@/components/SetupChecklist";
import { setupChecklist } from "@/lib/setup-checklist";
import { shortDate, stripTotalSuffix } from "@/lib/dates";
import DraftList from "@/components/DraftList";
import { ChevronIcon, GearIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await currentUser();
  if (!me) throw new AuthError();
  const userId = me.id;
  const checklist = me.role === "admin" ? setupChecklist(userId) : null;
  const rows = listExpenses(userId);
  const drafts = listDrafts(userId);
  const pending = rows.filter((r) => r.status === "unsubmitted");
  const pendingCents = pending.reduce((s, r) => s + (r.totalCents ?? 0), 0);
  const pendingNoAccount = pending.filter((r) => !r.accountLabel).length;
  const owedCents = rows.filter((r) => r.reimbursable && r.status === "submitted").reduce((s, r) => s + (r.totalCents ?? 0), 0);
  const recent = rows.slice(0, 3);

  return (
    <main className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <PageTitle>Receipts &amp; Mileage</PageTitle>
        <Link href="/settings" aria-label="Settings"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-porcelain-50 text-ink ring-1 ring-espresso/10 hover:bg-white">
          <GearIcon />
        </Link>
      </div>

      {checklist && <SetupChecklist items={checklist} />}

      {pending.length > 0 ? (
        <section aria-labelledby="ready" className="card !bg-espresso !ring-espresso text-porcelain">
          <h2 id="ready" className="text-sm font-semibold text-terracotta-50">Ready to hand in</h2>
          <p className="mt-1 font-display text-4xl font-extrabold tabular-nums tracking-tight">{formatCents(pendingCents)}</p>
          <p className="text-base text-terracotta-50">{pending.length} {pending.length === 1 ? "receipt" : "receipts"}</p>
          {pendingNoAccount > 0 && (
            <p className="alert alert-warn mt-3">⚠ {pendingNoAccount} {pendingNoAccount === 1 ? "receipt still needs" : "receipts still need"} an account</p>
          )}
          <Link href="/expenses/hand-in" className="btn btn-primary btn-lg mt-3">Hand in now</Link>
          {owedCents > 0 && <p className="mt-3 text-sm text-terracotta-50">{formatCents(owedCents)} handed in and waiting to be paid back to you.</p>}
        </section>
      ) : rows.length > 0 ? (
        <section aria-label="Summary" className="card">
          <p className="font-semibold">Nothing to hand in</p>
          <p className="text-sm text-slate-500">
            {owedCents > 0 ? `${formatCents(owedCents)} handed in and waiting to be paid back to you.` : "Everything you’ve added has been handed in."}
          </p>
        </section>
      ) : null}

      <DraftList drafts={drafts} />

      <section aria-labelledby="recent" className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 id="recent" className="font-display text-lg font-bold">Recent</h2>
          {rows.length > 0 && <Link href="/expenses?status=all" className="text-sm font-medium text-brand underline underline-offset-2">View all</Link>}
        </div>
        {recent.length === 0 ? (
          <div className="card py-8 text-center">
            <p className="font-medium">No expenses yet</p>
            <p className="mt-1 text-sm text-slate-500">Tap the + button below to snap a photo of a receipt. We’ll fill in the details.</p>
          </div>
        ) : (
          <ul className="list">
            {recent.map((e) => (
              <li key={e.id}>
                <Link href={`/expenses/${e.id}`} className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{stripTotalSuffix(e.name || e.vendor || "Untitled", e.totalCents)}</p>
                    <p className="truncate text-sm text-slate-500">{shortDate(e.date)}{e.accountLabel ? ` · ${e.accountLabel}` : ""}</p>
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
