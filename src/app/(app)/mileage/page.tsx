import MileageManager from "@/components/MileageManager";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <main className="space-y-4">
      <h1 className="page-title">Mileage</h1>
      <MileageManager />
    </main>
  );
}
