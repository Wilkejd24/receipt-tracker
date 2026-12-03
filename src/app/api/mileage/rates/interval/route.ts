import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { setCheckMonths } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  const r = setCheckMonths(currentUserId(), Number(b?.months));
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
