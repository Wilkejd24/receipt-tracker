import { NextResponse } from "next/server";
import { currentUserId, denyUnlessAdmin } from "@/lib/api";
import { confirmRateChecked } from "@/lib/mileage";

export const dynamic = "force-dynamic";

/** "I checked the IRS page and the rate on file is current." */
export async function POST() {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  confirmRateChecked(await currentUserId());
  return NextResponse.json({ ok: true });
}
