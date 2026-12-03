import Link from "next/link";
import MileageRates from "@/components/MileageRates";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <main className="space-y-4">
      <Link href="/mileage" className="text-sm text-brand">← Mileage</Link>
      <h1 className="page-title">Mileage rate</h1>
      <MileageRates />
    </main>
  );
}
