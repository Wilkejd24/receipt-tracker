import { NextResponse, type NextRequest } from "next/server";
import { currentUser, denyUnlessAdmin } from "@/lib/api";
import { listMembers } from "@/lib/auth";
import { getOrgName, renameOrg } from "@/lib/org";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const me = (await currentUser())!;
  return NextResponse.json({ name: getOrgName(me.orgId), me: { id: me.id }, ...listMembers(me.orgId) });
}

export async function PUT(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const me = (await currentUser())!;
  const b = await req.json().catch(() => ({}));
  const r = renameOrg(me.orgId, String(b.name ?? ""));
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
