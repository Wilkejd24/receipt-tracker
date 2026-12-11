import { redirect } from "next/navigation";
import BackupCard from "@/components/BackupCard";
import { SubPage } from "@/components/SettingsRow";
import { currentUser } from "@/lib/api";
import { backupNudge, getStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

export default async function BackupPage() {
  const me = await currentUser();
  if (me?.role !== "admin") redirect("/settings");
  const status = getStatus(me.id);
  const hasData = status.counts.expenses + status.counts.trips > 0;
  return (
    <SubPage title="Backup">
      <BackupCard lastBackupAt={status.lastBackupAt} nudge={backupNudge(status.lastBackupAt, hasData)} />
    </SubPage>
  );
}
