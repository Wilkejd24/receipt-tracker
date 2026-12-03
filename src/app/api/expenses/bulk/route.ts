import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/api";
import { bulkSetStatus, queryExpenses } from "@/lib/expense-query";
import { parseFilter } from "@/lib/filters";

export const dynamic = "force-dynamic";

const body = z.object({
  /** The filter as a query string, exactly as in the URL. */
  query: z.string(),
  status: z.enum(["submitted", "reimbursed", "unsubmitted"]),
  /** How many expenses the user saw; refuse if the filter now matches a different number. */
  expectedCount: z.number().int().nonnegative(),
});

/** Apply a status change to every expense matching the filter. */
export async function POST(req: NextRequest) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const userId = await currentUserId();
  const list = queryExpenses(userId, parseFilter(new URLSearchParams(p.data.query)));
  if (list.length !== p.data.expectedCount) {
    return NextResponse.json({ error: `The list changed (now ${list.length} expenses). Reload and try again.` }, { status: 409 });
  }
  const updated = bulkSetStatus(userId, list.map((e) => e.id), p.data.status);
  return NextResponse.json({ updated });
}
