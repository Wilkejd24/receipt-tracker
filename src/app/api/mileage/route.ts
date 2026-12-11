import { NextResponse, type NextRequest } from "next/server";
import { currentUser, currentUserId } from "@/lib/api";
import { IRS_RATES_URL, createTrip, getCheckMonths, getRateCheckedAt, hasTrips, listFrequent, listRates, queryTrips, rateForDate, rateReminder, summarizeTrips, todayIso } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const userId = await currentUserId();
  const trips = queryTrips(userId, { from: q.get("from") ?? undefined, to: q.get("to") ?? undefined });
  const rates = listRates(userId);
  const isAdmin = (await currentUser())?.role === "admin";
  const checkedAt = getRateCheckedAt(userId);
  return NextResponse.json({
    trips, summary: summarizeTrips(trips), rates, frequent: listFrequent(userId),
    // any trip ever, so the tab can tell "no trips yet" from "none in this period"
    anyTrips: trips.length > 0 || hasTrips(userId),
    isAdmin,
    // only admins can change the rate, so only they get the "check the IRS rate" reminder
    rateCheck: !isAdmin ? null : { checkedAt, irsUrl: IRS_RATES_URL, ...rateReminder(checkedAt, rates.length > 0, todayIso(), getCheckMonths(userId)), current: rateForDate(rates, todayIso())?.rateX10000 ?? null },
  });
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = createTrip(await currentUserId(), b);
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
