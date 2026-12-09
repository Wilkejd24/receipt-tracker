import PageTitle from "@/components/PageTitle";
import Link from "next/link";
import { redirect } from "next/navigation";
import BackupCard from "@/components/BackupCard";
import LogoutButton from "@/components/LogoutButton";
import PasswordCard from "@/components/PasswordCard";
import ProfileForm from "@/components/ProfileForm";
import TourButton from "@/components/TourButton";
import ShareKeyCard from "@/components/ShareKeyCard";
import { hasShareKey } from "@/lib/share-key";
import { headers } from "next/headers";
import StatusCard from "@/components/StatusCard";
import { ChevronIcon } from "@/components/Icons";
import { currentUser } from "@/lib/api";
import { getOrgName } from "@/lib/org";
import { backupNudge, getStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

const row = "card flex min-h-[56px] items-center justify-between font-medium hover:bg-slate-50";

export default async function Settings() {
  const me = await currentUser();
  if (!me) redirect("/login");
  const admin = me.role === "admin";
  const status = getStatus(me.id);
  const hasData = status.counts.expenses + status.counts.trips > 0;
  return (
    <main className="space-y-4">
      <div>
        <PageTitle>Settings</PageTitle>
        <p className="text-sm text-slate-500">{getOrgName(me.orgId)} · {admin ? "Admin" : "User"}</p>
      </div>
      <ProfileForm />
      <PasswordCard email={me.email} />
      <ShareKeyCard hasKey={hasShareKey(me.id)} origin={await publicOrigin()} />
      {admin ? (
        <>
          <h2 className="pt-2 text-sm font-display font-bold uppercase tracking-wide text-slate-500">Admin</h2>
          <Link href="/settings/organization" className={row}>People &amp; invites <ChevronIcon /></Link>
          <Link href="/settings/accounts" className={row}>Chart of accounts <ChevronIcon /></Link>
          <Link href="/settings/mileage" className={row}>Mileage rate <ChevronIcon /></Link>
          <BackupCard lastBackupAt={status.lastBackupAt} nudge={backupNudge(status.lastBackupAt, hasData)} />
          <StatusCard s={status} />
        </>
      ) : (
        <Link href="/settings/mileage" className={row}>Mileage rate <ChevronIcon /></Link>
      )}
      <TourButton />
      <LogoutButton />
    </main>
  );
}

async function publicOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}
