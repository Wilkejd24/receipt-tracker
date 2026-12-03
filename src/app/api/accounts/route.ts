import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAccount, listAccounts, listChartYears } from "@/lib/accounts";
import { currentUserId, denyUnlessAdmin } from "@/lib/api";

export const dynamic = "force-dynamic";

/** All accounts across all years (each has chartYear), plus the list of years. */
export async function GET() {
  const userId = await currentUserId();
  return NextResponse.json({ accounts: listAccounts(userId, true), years: listChartYears(userId) });
}

const body = z.object({
  number: z.string(),
  name: z.string(),
  group: z.string().nullable().optional(),
  year: z.number().int().min(2000).max(2100),
});
export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const r = createAccount(await currentUserId(), p.data.number, p.data.name, p.data.group ?? null, p.data.year);
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
