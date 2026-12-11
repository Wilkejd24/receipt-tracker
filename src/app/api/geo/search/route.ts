import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { searchPlaces, takeSearch, type Near } from "@/lib/geo";
import { getChurch, orgIdOf } from "@/lib/org";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const DOWN = "Search isn't responding. Type the address and enter the miles.";

/**
 * ?q=…&near=lat,lon (optional search centre)&areas=1 (optional, towns/cities only) -> matching places with
 * coordinates, nearest first, `far` past 45 miles. Without `near` the centre is the person's home, else the
 * church, else GEO_DEFAULT_NEAR. Each person may search 60 times a minute (429 past that).
 */
export async function GET(req: NextRequest) {
  const userId = await currentUserId();
  const q = req.nextUrl.searchParams;
  if (!takeSearch(userId)) return NextResponse.json({ error: DOWN, places: [] }, { status: 429 });
  try {
    const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(q.get("near") ?? "");
    let near: Near | undefined = m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? { lat: +m[1], lon: +m[2] } : undefined;
    let source: "device" | "home" | "church" | "none" = near ? "device" : "none";
    if (!near) {
      const s = getSettings(userId);
      if (s.homeLat !== null && s.homeLon !== null) { near = { lat: s.homeLat, lon: s.homeLon }; source = "home"; }
    }
    if (!near) {
      const church = getChurch(orgIdOf(userId));
      if (church) { near = { lat: church.lat, lon: church.lon }; source = "church"; }
    }
    return NextResponse.json({ places: await searchPlaces(q.get("q") ?? "", fetch, near, { areasOnly: q.get("areas") === "1" }), source });
  } catch {
    return NextResponse.json({ error: DOWN, places: [] }, { status: 502 });
  }
}
