import PageTitle from "@/components/PageTitle";
import SpendingView from "@/components/SpendingView";
import { currentUserId } from "@/lib/api";
import { datePreset } from "@/lib/date-presets";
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
  const data = getSpending(await currentUserId(), { from, to });
  return (
    <main className="space-y-4">
      <PageTitle>Spending</PageTitle>
      <SpendingView key={`${preset}|${from}|${to}`} data={data} preset={preset} from={from} to={to} />
    </main>
  );
}
