import Link from "next/link";
import { redirect } from "next/navigation";
import { Chevron, SettingsGroup } from "@/components/SettingsRow";
import { listChartYears } from "@/lib/accounts";
import { currentUser } from "@/lib/api";
import { listMembers } from "@/lib/auth";
import { getCheckMonths, getRateCheckedAt, listRates, rateForDate, rateReminder, todayIso } from "@/lib/mileage";
import { getChurch, orgIdOf } from "@/lib/org";
import { getSettings } from "@/lib/settings";
import { hubModel, type HubInput } from "@/lib/settings-hub";
import { hasShareKey } from "@/lib/share-key";
import { getStatus, statusProblems } from "@/lib/status";

export const dynamic = "force-dynamic";

const initials = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** The Settings hub (SM-1, SM-3): one grouped list with each setting's current value, rendered on the server. */
export default async function Settings() {
  const me = await currentUser();
  if (!me) redirect("/login");
  const admin = me.role === "admin";
  const s = getSettings(me.id);
  const today = todayIso();
  const rates = listRates(me.id);
  const current = rateForDate(rates, today) ?? rates[0] ?? null;

  const input: HubInput = {
    admin,
    home: { label: s.homeLabel, lat: s.homeLat, lon: s.homeLon, precision: s.homePrecision },
    reportEmails: s.reportEmails ?? "",
    shareKey: hasShareKey(me.id),
    rate: current?.rateX10000 ?? null,
    rateDue: admin && rateReminder(getRateCheckedAt(me.id), rates.length > 0, today, getCheckMonths(me.id)).due,
  };
  if (admin) {
    const status = getStatus(me.id);
    const { members, invites } = listMembers(me.orgId);
    const newest = listChartYears(me.id)[0];
    Object.assign(input, {
      church: getChurch(orgIdOf(me.id)),
      people: { members: members.filter((m) => !m.disabledAt).length, invites: invites.length },
      chart: newest ? { year: newest.year, active: newest.active } : null,
      backup: { lastBackupAt: status.lastBackupAt, hasData: status.counts.expenses + status.counts.trips > 0 },
      problems: statusProblems(status),
    } satisfies Partial<HubInput>);
  }
  const groups = hubModel(input);

  const name = s.displayName?.trim() || me.name?.trim() || me.email;
  const sub = [s.roleTitle?.trim(), admin ? "Admin" : me.email].filter(Boolean).join(" · ");
  return (
    <main className="space-y-5">
      <div>
        <Link href="/" className="inline-flex min-h-[44px] items-center text-base font-medium text-brand">‹ Home</Link>
        <h1 className="page-title">Settings</h1>
      </div>
      <Link href="/settings/profile" className="card flex min-h-[72px] items-center gap-4 hover:bg-alabaster-50">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-terracotta-10 font-display text-lg font-bold text-terracotta-dark" aria-hidden>{initials(name)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-ink">{name}</span>
          <span className="block text-sm text-slate-500">{sub || "Add your name and role"}</span>
        </span>
        <Chevron />
      </Link>
      {groups.map((g) => <SettingsGroup key={g.id} group={g} />)}
    </main>
  );
}
