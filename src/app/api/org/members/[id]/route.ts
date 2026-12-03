import { NextResponse, type NextRequest } from "next/server";
import { currentUser, denyUnlessAdmin } from "@/lib/api";
import { updateMember } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  const r = updateMember((await currentUser())!, (await params).id, {
    role: b.role === undefined ? undefined : b.role,
    disabled: typeof b.disabled === "boolean" ? b.disabled : undefined,
  });
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
