import PageTitle from "@/components/PageTitle";
import Link from "next/link";
import { redirect } from "next/navigation";
import AccountsManager from "@/components/AccountsManager";
import { currentUser } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  if ((await currentUser())?.role !== "admin") redirect("/settings");
  return (
    <main className="space-y-4">
      <Link href="/settings" className="inline-flex min-h-[44px] items-center text-sm font-medium text-brand">← Settings</Link>
      <PageTitle>Chart of accounts</PageTitle>
      <AccountsManager />
    </main>
  );
}
