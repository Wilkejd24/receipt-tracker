import Link from "next/link";
import AccountsManager from "@/components/AccountsManager";

export default function AccountsPage() {
  return (
    <main className="space-y-4">
      <Link href="/settings" className="inline-flex min-h-[44px] items-center text-sm font-medium text-blue-600">← Settings</Link>
      <h1 className="page-title">Chart of accounts</h1>
      <AccountsManager />
    </main>
  );
}
