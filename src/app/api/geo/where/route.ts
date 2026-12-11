import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { reverseArea, reverseHere, type SavedPlace } from "@/lib/geo";
import { getChurch, orgIdOf } from "@/lib/org";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * ?near=lat,lon -> { label: "Peoria, IL" }, the search-centre line.
 * ?near=lat,lon&mode=here -> { label, name, saved, area }: what to call "Here" (TD-8). A saved place within
 * 0.1 mi wins ("Church", "Home"); else the street address; a business name only within 30 m.
 */
export async function GET(req: NextRequest) {
  const userId = await currentUserId();
  const q = req.nextUrl.searchParams;
  const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(q.get("near") ?? "");
  if (!m || Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) return NextResponse.json({ label: "" }, { status: 400 });
  const point = { lat: +m[1], lon: +m[2] };
  if (q.get("mode") === "here") {
    const saved: SavedPlace[] = [];
    const church = getChurch(orgIdOf(userId));
    if (church) saved.push({ kind: "church", lat: church.lat, lon: church.lon });
    const s = getSettings(userId);
    if (s.homePrecision === "address" && s.homeLat !== null && s.homeLon !== null) saved.push({ kind: "home", lat: s.homeLat, lon: s.homeLon });
    return NextResponse.json(await reverseHere(point, saved));
  }
  return NextResponse.json({ label: await reverseArea(point) });
}
