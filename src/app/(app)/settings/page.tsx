import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";
import ProfileForm from "@/components/ProfileForm";
import { authEnabled } from "@/lib/session";

export const dynamic = "force-dynamic";

export default function Settings() {
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <ProfileForm />
      <Link href="/settings/accounts" className="block rounded-xl bg-white p-4 font-medium ring-1 ring-slate-200">
        Chart of accounts →
      </Link>
      {authEnabled() ? (
        <LogoutButton />
      ) : (
        <p className="rounded bg-amber-50 p-3 text-sm text-amber-800">
          No password is set (APP_PASSWORD is empty). Only run this on a private network.
        </p>
      )}
    </main>
  );
}
