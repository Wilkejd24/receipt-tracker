import PageTitle from "@/components/PageTitle";
import MileageManager from "@/components/MileageManager";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const { add } = await searchParams;
  return (
    <main className="space-y-4">
      <PageTitle>Mileage</PageTitle>
      <MileageManager startWithNewTrip={add === "1"} />
    </main>
  );
}
