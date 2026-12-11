import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/api";
import { searchPlaces } from "@/lib/geo";
import { emailAvailable, parseEmailList } from "@/lib/email";
import { getChurch, orgIdOf } from "@/lib/org";
import { getSettings, updateSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await currentUserId();
  // The person's own settings, home place included: only ever their own row (INV-2, TD-5).
  const settings: Partial<ReturnType<typeof getSettings>> = { ...getSettings(userId) };
  delete settings.shareKeyHash; // never send the key's hash to the browser
  // The church place is shared with every member of the organization (TD-2).
  return NextResponse.json({ settings, church: getChurch(orgIdOf(userId)), emailAvailable: emailAvailable() });
}

const body = z.object({ displayName: z.string().max(200).optional(), roleTitle: z.string().max(200).optional(), defaultReimbursable: z.boolean().optional(), tourDone: z.boolean().optional(), reportEmails: z.string().max(1000).optional(), homeArea: z.string().max(200).optional() });
export async function PUT(req: NextRequest) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const { tourDone, homeArea, reportEmails, ...rest } = p.data;
  let emails: { reportEmails: string } | undefined;
  if (reportEmails !== undefined) {
    const r = parseEmailList(reportEmails);
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 422 });
    emails = { reportEmails: r.list.join(", ") };
  }
  const userId = await currentUserId();
  let home: { homeLabel: string | null; homeLat: number | null; homeLon: number | null } | undefined;
  if (homeArea !== undefined) {
    if (!homeArea.trim()) home = { homeLabel: null, homeLat: null, homeLon: null };
    else {
      const hit = (await searchPlaces(homeArea, fetch, undefined, { areasOnly: true }).catch(() => []))[0];
      if (!hit) return NextResponse.json({ error: "Couldn't find that place. Try a city and state, or a ZIP code." }, { status: 422 });
      home = { homeLabel: homeArea.trim(), homeLat: hit.lat, homeLon: hit.lon };
    }
  }
  updateSettings(userId, { ...rest, ...home, ...emails, ...(tourDone === undefined ? {} : { tourDoneAt: tourDone ? new Date().toISOString() : null }) });
  return NextResponse.json({ ok: true });
}
