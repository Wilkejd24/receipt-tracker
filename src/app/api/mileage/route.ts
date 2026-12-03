import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { IRS_RATES_URL, createTrip, getCheckMonths, getRateCheckedAt, listFrequent, listRates, queryTrips, rateReminder, summarizeTrips, todayIso } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const userId = currentUserId();
  const trips = queryTrips(userId, { from: q.get("from") ?? undefined, to: q.get("to") ?? undefined });
  const rates = listRates(userId);
  const checkedAt = getRateCheckedAt(userId);
  return NextResponse.json({
    trips, summary: summarizeTrips(trips), rates, frequent: listFrequent(userId),
    rateCheck: { checkedAt, irsUrl: IRS_RATES_URL, ...rateReminder(checkedAt, rates.length > 0, todayIso(), getCheckMonths(userId)), current: rates.find((r) => r.effectiveTo === null)?.rateX10000 ?? null },
  });
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = createTrip(currentUserId(), b);
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
