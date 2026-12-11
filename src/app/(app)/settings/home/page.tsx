import { redirect } from "next/navigation";
import SavedPlacePage from "@/components/SavedPlacePage";
import { SubPage } from "@/components/SettingsRow";
import { currentUser } from "@/lib/api";
import { getChurch, orgIdOf } from "@/lib/org";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Home address: each person's own, private saved place (SM-4, TD-4). Only ever the caller's own row (INV-2). */
export default async function HomeAddressPage() {
  const me = await currentUser();
  if (!me) redirect("/login");
  const s = getSettings(me.id);
  const has = !!s.homeLabel && s.homeLat !== null && s.homeLon !== null;
  const current = has ? { label: s.homeLabel!, precision: s.homePrecision === "address" ? "address" as const : "area" as const } : null;
  const home = has && s.homePrecision === "address" ? { label: s.homeLabel!, lat: s.homeLat!, lon: s.homeLon! } : null;
  return (
    <SubPage title="Home address">
      <SavedPlacePage kind="home" current={current} saved={{ church: getChurch(orgIdOf(me.id)), home }} />
    </SubPage>
  );
}
