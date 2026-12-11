import Link from "next/link";
import { redirect } from "next/navigation";
import PageTitle from "@/components/PageTitle";
import UsagePeriodSelect from "@/components/UsagePeriod";
import { currentUser } from "@/lib/api";
import { formatMiles } from "@/lib/mileage";
import { formatCents } from "@/lib/money";
import { getUsage, parsePeriod } from "@/lib/usage";

export const dynamic = "force-dynamic";

const day = (iso: string | null, none: string) =>
  iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : none;

export default async function Page({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const me = await currentUser();
  if (me?.role !== "admin") redirect("/settings");
  const period = parsePeriod((await searchParams).period);
  const u = getUsage(me.orgId, period);
  return (
    <main className="space-y-4">
      <Link href="/settings" className="inline-flex min-h-[44px] items-center text-sm font-medium text-brand">← Settings</Link>
      <PageTitle>Usage</PageTitle>
      <UsagePeriodSelect value={period} />
      <section className="card grid grid-cols-3 gap-2 text-center" aria-label="Church totals">
        <div><div className="text-xs text-slate-500">Receipts</div><div className="text-base font-semibold text-ink">{formatCents(u.totals.receiptCents)}</div></div>
        <div><div className="text-xs text-slate-500">Waiting</div><div className="text-base font-semibold text-ink">{formatCents(u.totals.waitingCents)}</div></div>
        <div><div className="text-xs text-slate-500">Mileage</div><div className="text-base font-semibold text-ink">{formatCents(u.totals.mileageCents)}</div></div>
      </section>
      {!u.anyActivity && <p className="text-sm text-slate-500">No receipts or trips in this period.</p>}
      <ul className="space-y-3">
        {u.rows.map((r) => (
          <li key={r.userId} className="card space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-base font-semibold text-ink">{r.name}</span>
              <span className="shrink-0 text-xs text-slate-500">{[r.admin && "Admin", r.disabled && "Disabled"].filter(Boolean).join(" · ")}</span>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <div><dt className="text-xs text-slate-500">Receipts</dt><dd className="text-ink">{r.receiptCount} · {formatCents(r.receiptCents)}</dd></div>
              <div><dt className="text-xs text-slate-500">Waiting to hand in</dt><dd className="text-ink">{r.waitingCount} · {formatCents(r.waitingCents)}{r.waitingNoAccount > 0 && <span className="block text-xs text-slate-500">{r.waitingNoAccount} with no account</span>}</dd></div>
              <div><dt className="text-xs text-slate-500">Last hand-in</dt><dd className="text-ink">{day(r.lastHandedIn, "Never")}</dd></div>
              <div><dt className="text-xs text-slate-500">Mileage</dt><dd className="text-ink">{r.trips} {r.trips === 1 ? "trip" : "trips"} · {formatMiles(r.milesX100)} mi · {formatCents(r.mileageCents)}</dd></div>
              <div className="col-span-2"><dt className="text-xs text-slate-500">Last active</dt><dd className="text-ink">{day(r.lastActive, "No activity")}</dd></div>
            </dl>
          </li>
        ))}
      </ul>
    </main>
  );
}
