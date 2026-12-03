import { NextResponse, type NextRequest } from "next/server";
import { currentUser, denyUnlessAdmin } from "@/lib/api";
import { createInvite } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Makes a one-time invite link. The admin sends it to the person themselves (text, email, ...). */
export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const me = (await currentUser())!;
  const b = await req.json().catch(() => ({}));
  const r = createInvite(me, b.email, b.role === "admin" ? "admin" : "user");
  if ("error" in r) return NextResponse.json(r, { status: 400 });
  return NextResponse.json({ path: `/invite/${r.token}`, expiresAt: r.expiresAt });
}
