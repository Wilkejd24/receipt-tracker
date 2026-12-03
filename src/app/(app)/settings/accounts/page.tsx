import Link from "next/link";
import AccountsManager from "@/components/AccountsManager";

export default function AccountsPage() {
  return (
    <main className="space-y-4">
      <Link href="/settings" className="text-sm text-blue-600">← Settings</Link>
      <h1 className="text-2xl font-semibold">Chart of accounts</h1>
      <AccountsManager />
    </main>
  );
}
