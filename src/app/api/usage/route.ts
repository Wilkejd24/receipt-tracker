import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/api";
import { getUsage, parsePeriod } from "@/lib/usage";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (me.role !== "admin") return NextResponse.json({ error: "Only an admin can do that." }, { status: 403 });
  return NextResponse.json(getUsage(me.orgId, parsePeriod(req.nextUrl.searchParams.get("period"))));
}
