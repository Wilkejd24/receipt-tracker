import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { saveFrequent } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = saveFrequent(await currentUserId(), String(b.label ?? ""), b);
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
