import PageTitle from "@/components/PageTitle";
import AddReceiptButtons from "@/components/AddReceiptButtons";

export default function AddPage() {
  return (
    <main className="space-y-6">
      <div>
        <PageTitle>Add receipt</PageTitle>
        <p className="mt-1 text-sm text-slate-500">We’ll read it and fill in the details for you to check.</p>
      </div>
      <AddReceiptButtons />
    </main>
  );
}
