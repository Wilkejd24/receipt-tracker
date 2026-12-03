import Link from "next/link";

export default function Home() {
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">Receipts &amp; Mileage</h1>
      <Link href="/add" className="block rounded-xl bg-blue-600 py-5 text-center text-xl font-semibold text-white">
        Add receipt
      </Link>
      <Link href="/expenses" className="block rounded-xl bg-white py-4 text-center font-medium ring-1 ring-slate-200">
        View expenses
      </Link>
    </main>
  );
}
