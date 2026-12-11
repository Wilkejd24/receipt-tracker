import { currentUserId } from "@/lib/api";
import { queryExpenses } from "@/lib/expense-query";
import { stripTotalSuffix } from "@/lib/dates";
import HandIn, { type HandInItem } from "@/components/HandIn";

export const dynamic = "force-dynamic";

/** Hand in whenever: tick the receipts to hand in now, then create the PDF. Mileage has its own report on the Mileage tab. */
export default async function HandInPage() {
  const userId = await currentUserId();
  const rows = queryExpenses(userId, { status: "unsubmitted" }, "date_desc");
  const items: HandInItem[] = rows.map((e) => {
    const a = e.allocations;
    return {
      id: e.id,
      title: stripTotalSuffix(e.name || e.vendor || "Untitled", e.totalCents),
      label: a.length === 0 ? null : a.length === 1 ? `${a[0].number} ${a[0].name}` : `Split: ${a.map((x) => x.number).join(", ")}`,
      hasAccount: a.some((x) => x.accountId),
      // What PUT /api/expenses/[id] needs to save an account picked here without changing anything else.
      name: e.name, vendor: e.vendor, date: e.date, totalCents: e.totalCents, paymentMethod: e.paymentMethod,
      purpose: e.purpose, reimbursable: e.reimbursable,
    };
  });
  return <HandIn items={items} />;
}
