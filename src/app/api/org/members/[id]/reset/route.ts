import { NextResponse, type NextRequest } from "next/server";
import { currentUser, denyUnlessAdmin } from "@/lib/api";
import { createReset } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Makes a one-time password-reset link for someone who forgot theirs. Valid for 24 hours. */
export async function POST(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const r = createReset((await currentUser())!, (await params).id);
  if ("error" in r) return NextResponse.json(r, { status: 400 });
  return NextResponse.json({ path: `/reset/${r.token}`, email: r.email, expiresAt: r.expiresAt });
}
