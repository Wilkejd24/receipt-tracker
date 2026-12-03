import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { searchPlaces } from "@/lib/geo";

export const dynamic = "force-dynamic";

/** ?q=…&near=lat,lon (optional, biases results to where the person is) -> up to 5 matching places with coordinates. */
export async function GET(req: NextRequest) {
  await currentUserId();
  try {
    const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(req.nextUrl.searchParams.get("near") ?? "");
    const near = m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? { lat: +m[1], lon: +m[2] } : undefined;
    return NextResponse.json({ places: await searchPlaces(req.nextUrl.searchParams.get("q") ?? "", fetch, near) });
  } catch {
    return NextResponse.json({ error: "Address search isn't available right now. Enter the miles by hand.", places: [] }, { status: 502 });
  }
}
