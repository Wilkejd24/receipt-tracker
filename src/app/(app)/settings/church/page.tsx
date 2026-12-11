import { redirect } from "next/navigation";
import SavedPlacePage from "@/components/SavedPlacePage";
import { SubPage } from "@/components/SettingsRow";
import { currentUser } from "@/lib/api";
import { getChurch } from "@/lib/org";

export const dynamic = "force-dynamic";

/** Church address: the organization's shared saved place, admins only (SM-4, TD-2). */
export default async function ChurchAddressPage() {
  const me = await currentUser();
  if (me?.role !== "admin") redirect("/settings");
  const church = getChurch(me.orgId);
  return (
    <SubPage title="Church address">
      <SavedPlacePage kind="church" current={church ? { label: church.label, precision: "address" } : null} saved={{ church, home: null }} />
    </SubPage>
  );
}
