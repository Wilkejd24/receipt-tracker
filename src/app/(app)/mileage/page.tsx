import { CarIcon } from "@/components/Icons";

export default function Page() {
  return (
    <main className="space-y-4">
      <h1 className="page-title">Mileage</h1>
      <div className="card flex flex-col items-center py-10 text-center text-slate-500">
        <CarIcon />
        <p className="mt-2 font-medium text-slate-700">Mileage tracking is coming soon</p>
      </div>
    </main>
  );
}
