import Link from "next/link";
import BackupCard from "@/components/BackupCard";
import LogoutButton from "@/components/LogoutButton";
import ProfileForm from "@/components/ProfileForm";
import StatusCard from "@/components/StatusCard";
import { ChevronIcon } from "@/components/Icons";
import { currentUserId } from "@/lib/api";
import { authEnabled } from "@/lib/session";
import { backupNudge, getStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

const row = "card flex min-h-[56px] items-center justify-between font-medium hover:bg-slate-50";

export default function Settings() {
  const status = getStatus(currentUserId());
  const hasData = status.counts.expenses + status.counts.trips > 0;
  return (
    <main className="space-y-4">
      <h1 className="page-title">Settings</h1>
      <ProfileForm />
      <Link href="/settings/accounts" className={row}>Chart of accounts <ChevronIcon /></Link>
      <Link href="/settings/mileage" className={row}>Mileage rate <ChevronIcon /></Link>
      <BackupCard lastBackupAt={status.lastBackupAt} nudge={backupNudge(status.lastBackupAt, hasData)} />
      <StatusCard s={status} />
      {authEnabled() ? (
        <LogoutButton />
      ) : (
        <p role="note" className="alert alert-warn">
          No password is set (APP_PASSWORD is empty). Only run this on a private network.
        </p>
      )}
    </main>
  );
}
