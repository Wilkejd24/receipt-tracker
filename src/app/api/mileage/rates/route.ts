import { NextResponse, type NextRequest } from "next/server";
import { currentUserId, denyUnlessAdmin } from "@/lib/api";
import { IRS_RATES_URL, getCheckMonths, getRateCheckedAt, listRates, saveRate } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export const GET = async () => NextResponse.json({ rates: listRates(await currentUserId()), checkedAt: getRateCheckedAt(await currentUserId()), checkMonths: getCheckMonths(await currentUserId()), irsUrl: IRS_RATES_URL });

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = saveRate(await currentUserId(), { from: String(b.from ?? ""), to: b.to ? String(b.to) : null, rate: String(b.rate ?? "") });
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
