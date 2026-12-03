import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { parseCents } from "@/lib/money";
import { getSuggestionsWithFrequent } from "@/lib/suggestions-service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Optional ?vendor=&name=&total= let the review screen ask about values the user just typed. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = req.nextUrl.searchParams;
  const total = q.get("total");
  const s = await getSuggestionsWithFrequent(await currentUserId(), id, {
    vendor: q.get("vendor") ?? undefined,
    name: q.get("name") ?? undefined,
    date: q.get("date") ?? undefined,
    totalCents: total === null ? undefined : parseCents(total),
  });
  if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ suggestions: s.suggestions, frequent: s.frequent });
}
