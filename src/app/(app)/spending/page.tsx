import PageTitle from "@/components/PageTitle";
import SpendingView from "@/components/SpendingView";
import { AuthError, currentUser } from "@/lib/api";
import { datePreset } from "@/lib/date-presets";
import { getOrgName } from "@/lib/org";
import { getSpending } from "@/lib/spending";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
type Preset = "this_month" | "last_month" | "this_year" | "last_year" | "all" | "custom";
const PRESETS: Preset[] = ["this_month", "last_month", "this_year", "last_year", "all", "custom"];

export default async function Spending({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => { const v = sp[k]; return Array.isArray(v) ? v[0] : v; };
  const rawPreset = one("preset") as Preset | undefined;
  let preset: Preset = rawPreset && PRESETS.includes(rawPreset) ? rawPreset : "this_year";
  let from = one("from") && DATE.test(one("from")!) ? one("from") : undefined;
  let to = one("to") && DATE.test(one("to")!) ? one("to") : undefined;
  if (!rawPreset) { // first visit: this year
    const r = datePreset("this_year");
    from = r.from; to = r.to; preset = "this_year";
  }
  if (preset === "all") { from = undefined; to = undefined; }
  const user = await currentUser();
  if (!user) throw new AuthError();
  const isAdmin = user.role === "admin";
  const everyone = isAdmin && one("who") === "everyone"; // staff asking for everyone get Mine
  const data = getSpending(everyone ? { kind: "org", orgId: user.orgId } : { kind: "user", userId: user.id }, { from, to });
  return (
    <main className="space-y-4">
      <PageTitle>Spending</PageTitle>
      {everyone && <p className="text-sm text-slate-500">Everyone at {getOrgName(user.orgId)}</p>}
      <SpendingView key={`${preset}|${from}|${to}|${everyone}`} data={data} preset={preset} from={from} to={to} isAdmin={isAdmin} everyone={everyone} viewerId={user.id} />
    </main>
  );
}
