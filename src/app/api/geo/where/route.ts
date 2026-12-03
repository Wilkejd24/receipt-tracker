import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { reversePlace } from "@/lib/geo";

export const dynamic = "force-dynamic";

/** ?near=lat,lon -> a short place name like "Peoria, IL", so people can see where searches are centered. */
export async function GET(req: NextRequest) {
  await currentUserId();
  const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(req.nextUrl.searchParams.get("near") ?? "");
  if (!m || Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) return NextResponse.json({ label: "" }, { status: 400 });
  try { return NextResponse.json({ label: await reversePlace({ lat: +m[1], lon: +m[2] }) }); } catch { return NextResponse.json({ label: "" }); }
}
