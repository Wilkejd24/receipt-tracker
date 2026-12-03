import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api";
import { confirmRateChecked } from "@/lib/mileage";

export const dynamic = "force-dynamic";

/** "I checked the IRS page and the rate on file is current." */
export function POST() {
  confirmRateChecked(currentUserId());
  return NextResponse.json({ ok: true });
}
