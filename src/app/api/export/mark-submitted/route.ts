import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accounts } from "@/db/schema";
import { AuthError, currentUserId } from "@/lib/api";
import { queryExpenses, recordExport } from "@/lib/expense-query";
import { describeFilter, parseFilter } from "@/lib/filters";

export const dynamic = "force-dynamic";

const body = z.object({ query: z.string().max(4000) });

/** After Create PDF with Mark submitted: marks the unsubmitted expenses in the filter as submitted. */
export async function POST(req: NextRequest) {
  let userId: string;
  try {
    userId = await currentUserId();
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    throw e;
  }
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const filter = parseFilter(new URLSearchParams(p.data.query));
  const list = queryExpenses(userId, filter);
  const ids = list.filter((e) => e.status === "unsubmitted").map((e) => e.id);
  if (ids.length === 0) return NextResponse.json({ updated: 0 });
  const acct = filter.accountId ? getDb().select().from(accounts).where(eq(accounts.id, filter.accountId)).get() : undefined;
  const description = describeFilter(filter, acct ? `${acct.number} ${acct.name}` : undefined);
  recordExport(userId, "packet", description, ids, true);
  return NextResponse.json({ updated: ids.length });
}
