import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { copyYear } from "@/lib/accounts";
import { currentUserId, denyUnlessAdmin } from "@/lib/api";

export const dynamic = "force-dynamic";
const body = z.object({ from: z.number().int(), to: z.number().int().min(2000).max(2100) });

/** Start a new year's chart as a copy of another year's active accounts. */
export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const r = copyYear(await currentUserId(), p.data.from, p.data.to);
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
