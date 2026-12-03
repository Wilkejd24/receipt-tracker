import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/api";
import { routeMiles } from "@/lib/geo";

export const dynamic = "force-dynamic";

const pt = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });
export async function POST(req: NextRequest) {
  await currentUserId();
  const p = z.object({ from: pt, to: pt }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Pick both places first." }, { status: 400 });
  try {
    const r = await routeMiles(p.data.from, p.data.to);
    return "error" in r ? NextResponse.json(r, { status: 422 }) : NextResponse.json(r);
  } catch {
    return NextResponse.json({ error: "Couldn't calculate the route right now. Enter the miles by hand." }, { status: 502 });
  }
}
