import MileageManager from "@/components/MileageManager";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const { add } = await searchParams;
  return (
    <main className="space-y-4">
      <h1 className="page-title">Mileage</h1>
      <MileageManager startWithNewTrip={add === "1"} />
    </main>
  );
}
