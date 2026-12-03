import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { updateAccount } from "@/lib/accounts";
import { currentUserId, denyUnlessAdmin } from "@/lib/api";

export const dynamic = "force-dynamic";
const body = z.object({ number: z.string().optional(), name: z.string().optional(), archived: z.boolean().optional() });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const { id } = await params;
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const r = updateAccount(await currentUserId(), id, p.data);
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
