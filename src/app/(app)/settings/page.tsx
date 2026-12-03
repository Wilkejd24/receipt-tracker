import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";
import ProfileForm from "@/components/ProfileForm";
import { ChevronIcon } from "@/components/Icons";
import { authEnabled } from "@/lib/session";

export const dynamic = "force-dynamic";

export default function Settings() {
  return (
    <main className="space-y-4">
      <h1 className="page-title">Settings</h1>
      <ProfileForm />
      <Link href="/settings/accounts" className="card flex min-h-[56px] items-center justify-between font-medium hover:bg-slate-50">
        Chart of accounts <ChevronIcon />
      </Link>
      <Link href="/settings/mileage" className="card flex min-h-[56px] items-center justify-between font-medium hover:bg-slate-50">
        Mileage rate <ChevronIcon />
      </Link>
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
