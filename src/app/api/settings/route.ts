import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/api";
import { searchPlaces } from "@/lib/geo";
import { getSettings, updateSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ settings: getSettings(await currentUserId()) });
}

const body = z.object({ displayName: z.string().max(200).optional(), roleTitle: z.string().max(200).optional(), defaultReimbursable: z.boolean().optional(), tourDone: z.boolean().optional(), homeArea: z.string().max(200).optional() });
export async function PUT(req: NextRequest) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const { tourDone, homeArea, ...rest } = p.data;
  const userId = await currentUserId();
  let home: { homeLabel: string | null; homeLat: number | null; homeLon: number | null } | undefined;
  if (homeArea !== undefined) {
    if (!homeArea.trim()) home = { homeLabel: null, homeLat: null, homeLon: null };
    else {
      const hit = (await searchPlaces(homeArea).catch(() => []))[0];
      if (!hit) return NextResponse.json({ error: "Couldn't find that place. Try a city and state, or a ZIP code." }, { status: 422 });
      home = { homeLabel: homeArea.trim(), homeLat: hit.lat, homeLon: hit.lon };
    }
  }
  updateSettings(userId, { ...rest, ...home, ...(tourDone === undefined ? {} : { tourDoneAt: tourDone ? new Date().toISOString() : null }) });
  return NextResponse.json({ ok: true });
}
