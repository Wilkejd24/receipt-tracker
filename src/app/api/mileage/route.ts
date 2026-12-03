import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { createTrip, listFrequent, listRates, queryTrips, summarizeTrips } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const userId = currentUserId();
  const trips = queryTrips(userId, { from: q.get("from") ?? undefined, to: q.get("to") ?? undefined });
  return NextResponse.json({ trips, summary: summarizeTrips(trips), rates: listRates(userId), frequent: listFrequent(userId) });
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = createTrip(currentUserId(), b);
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
