import LogoutButton from "@/components/LogoutButton";
import { authEnabled } from "@/lib/session";

export const dynamic = "force-dynamic";

export default function Settings() {
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>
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
