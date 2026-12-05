import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/api";
import { createShareKey, revokeShareKey } from "@/lib/share-key";

export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json({ key: createShareKey(await currentUserId()) });
}
export async function DELETE() {
  revokeShareKey(await currentUserId());
  return NextResponse.json({ ok: true });
}
