import { NextResponse, type NextRequest } from "next/server";
import { currentUser, denyUnlessAdmin } from "@/lib/api";
import { getUsage, parsePeriod } from "@/lib/usage";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const me = (await currentUser())!;
  return NextResponse.json(getUsage(me.orgId, parsePeriod(req.nextUrl.searchParams.get("period"))));
}
