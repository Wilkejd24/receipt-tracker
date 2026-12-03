import Link from "next/link";
import MileageRates from "@/components/MileageRates";
import { currentUser } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function Page() {
  const admin = (await currentUser())?.role === "admin";
  return (
    <main className="space-y-4">
      <Link href={admin ? "/settings" : "/mileage"} className="inline-flex min-h-[44px] items-center text-sm font-medium text-brand">← {admin ? "Settings" : "Mileage"}</Link>
      <h1 className="page-title">Mileage rate</h1>
      <MileageRates readOnly={!admin} />
    </main>
  );
}
