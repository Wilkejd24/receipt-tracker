import { redirect } from "next/navigation";
import { SubPage } from "@/components/SettingsRow";
import StatusCard from "@/components/StatusCard";
import { currentUser } from "@/lib/api";
import { getStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

export default async function StatusPage() {
  const me = await currentUser();
  if (me?.role !== "admin") redirect("/settings");
  return (
    <SubPage title="App status">
      <StatusCard s={getStatus(me.id)} />
    </SubPage>
  );
}
