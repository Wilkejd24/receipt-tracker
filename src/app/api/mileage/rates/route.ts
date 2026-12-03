import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { IRS_RATES_URL, getCheckMonths, getRateCheckedAt, listRates, saveRate } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export const GET = () => NextResponse.json({ rates: listRates(currentUserId()), checkedAt: getRateCheckedAt(currentUserId()), checkMonths: getCheckMonths(currentUserId()), irsUrl: IRS_RATES_URL });

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = saveRate(currentUserId(), { from: String(b.from ?? ""), to: b.to ? String(b.to) : null, rate: String(b.rate ?? "") });
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
