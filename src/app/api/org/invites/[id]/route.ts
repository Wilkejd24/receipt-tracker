import { NextResponse, type NextRequest } from "next/server";
import { currentUser, denyUnlessAdmin } from "@/lib/api";
import { revokeInvite } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  revokeInvite((await currentUser())!, (await params).id);
  return NextResponse.json({ ok: true });
}
