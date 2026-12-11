import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { searchPlaces } from "@/lib/geo";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** ?q=…&near=lat,lon (optional, biases results to where the person is)&areas=1 (optional, towns/cities only) -> up to 6 matching places with coordinates. */
export async function GET(req: NextRequest) {
  const userId = await currentUserId();
  try {
    const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(req.nextUrl.searchParams.get("near") ?? "");
    let near = m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? { lat: +m[1], lon: +m[2] } : undefined;
    let source: "device" | "home" | "none" = near ? "device" : "none";
    if (!near) {
      const s = getSettings(userId);
      if (s.homeLat !== null && s.homeLon !== null) { near = { lat: s.homeLat, lon: s.homeLon }; source = "home"; }
    }
    return NextResponse.json({ places: await searchPlaces(req.nextUrl.searchParams.get("q") ?? "", fetch, near, { areasOnly: req.nextUrl.searchParams.get("areas") === "1" }), source });
  } catch {
    return NextResponse.json({ error: "Search isn't responding. Type the address and enter the miles.", places: [] }, { status: 502 });
  }
}
