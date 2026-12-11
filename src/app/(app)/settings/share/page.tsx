import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SubPage } from "@/components/SettingsRow";
import ShareKeyCard from "@/components/ShareKeyCard";
import { currentUser } from "@/lib/api";
import { hasShareKey } from "@/lib/share-key";

export const dynamic = "force-dynamic";

export default async function SharePage() {
  const me = await currentUser();
  if (!me) redirect("/login");
  return (
    <SubPage title="Send from the Share menu">
      <ShareKeyCard hasKey={hasShareKey(me.id)} origin={await publicOrigin()} />
    </SubPage>
  );
}

async function publicOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}
