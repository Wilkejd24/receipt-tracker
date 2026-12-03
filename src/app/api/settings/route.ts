import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/api";
import { getSettings, updateSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ settings: getSettings(await currentUserId()) });
}

const body = z.object({ displayName: z.string().max(200).optional(), roleTitle: z.string().max(200).optional(), defaultReimbursable: z.boolean().optional(), tourDone: z.boolean().optional() });
export async function PUT(req: NextRequest) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const { tourDone, ...rest } = p.data;
  updateSettings(await currentUserId(), { ...rest, ...(tourDone === undefined ? {} : { tourDoneAt: tourDone ? new Date().toISOString() : null }) });
  return NextResponse.json({ ok: true });
}
