import { NextResponse, type NextRequest } from "next/server";
import { currentUserId, denyUnlessAdmin } from "@/lib/api";
import { setCheckMonths } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const b = await req.json().catch(() => null);
  const r = setCheckMonths(await currentUserId(), Number(b?.months));
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
