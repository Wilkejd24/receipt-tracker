import MileageRates from "@/components/MileageRates";
import { SubPage } from "@/components/SettingsRow";
import { currentUser } from "@/lib/api";
import { todayIso } from "@/lib/mileage";

export const dynamic = "force-dynamic";

/** The Mileage rate page (mockup 03). Fixed route: the Mileage tab's rate check links here. */
export default async function Page() {
  const admin = (await currentUser())?.role === "admin";
  return (
    <SubPage title="Mileage rate" back={admin ? { href: "/settings", label: "Settings" } : { href: "/mileage", label: "Mileage" }}>
      <MileageRates readOnly={!admin} today={todayIso()} />
    </SubPage>
  );
}
