import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/api";
import { emailAvailable, parseEmailList } from "@/lib/email";
import { getChurch, orgIdOf } from "@/lib/org";
import { BARE_WORD_ERROR, PRECISIONS, isBareSavedWord, round5, savedPlaceBody } from "@/lib/places";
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

/**
 * `home` has three states (TD-4): absent leaves it untouched, null clears label, coordinates and precision
 * together, and a picked place `{label, lat, lon, precision}` sets all four. The precision comes from the
 * place search result; it is not geocoded again here.
 */
const home = savedPlaceBody.extend({ precision: z.enum(PRECISIONS) });
const body = z.object({
  displayName: z.string().max(200).optional(), roleTitle: z.string().max(200).optional(), defaultReimbursable: z.boolean().optional(),
  tourDone: z.boolean().optional(), reportEmails: z.string().max(1000).optional(), home: z.union([home, z.null()]).optional(),
});
export async function PUT(req: NextRequest) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const { tourDone, home: place, reportEmails, ...rest } = p.data;
  let emails: { reportEmails: string } | undefined;
  if (reportEmails !== undefined) {
    const r = parseEmailList(reportEmails);
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 422 });
    emails = { reportEmails: r.list.join(", ") };
  }
  if (place && isBareSavedWord(place.label)) return NextResponse.json({ error: BARE_WORD_ERROR }, { status: 422 });
  const homePatch = place === undefined ? {}
    : place === null ? { homeLabel: null, homeLat: null, homeLon: null, homePrecision: null }
    : { homeLabel: place.label, homeLat: round5(place.lat), homeLon: round5(place.lon), homePrecision: place.precision };
  const userId = await currentUserId();
  updateSettings(userId, { ...rest, ...homePatch, ...emails, ...(tourDone === undefined ? {} : { tourDoneAt: tourDone ? new Date().toISOString() : null }) });
  return NextResponse.json({ ok: true });
}
