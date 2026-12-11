import { NextResponse, type NextRequest } from "next/server";
import { currentUser, denyUnlessAdmin } from "@/lib/api";
import { setChurch } from "@/lib/org";
import { BARE_WORD_ERROR, isBareSavedWord, savedPlaceBody } from "@/lib/places";

export const dynamic = "force-dynamic";

/**
 * Sets the church's saved place (TD-2, SM-4). Admins only. The org is the caller's own (`currentUser().orgId`,
 * never a fallback org and never from the body or URL, INV-2). There is no clearing: pick another place instead.
 */
export async function PUT(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const me = (await currentUser())!;
  const p = savedPlaceBody.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  if (isBareSavedWord(p.data.label)) return NextResponse.json({ error: BARE_WORD_ERROR }, { status: 422 });
  return NextResponse.json({ church: setChurch(me.orgId, p.data) });
}
