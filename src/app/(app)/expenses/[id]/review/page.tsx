import ExpenseForm from "@/components/ExpenseForm";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ExpenseForm id={id} mode="review" />;
}
