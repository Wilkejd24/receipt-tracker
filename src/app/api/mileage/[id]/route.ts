import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { removeTrip, updateTrip } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = updateTrip(await currentUserId(), (await params).id, b);
  return "error" in r ? NextResponse.json(r, { status: r.error === "Trip not found." ? 404 : 400 }) : NextResponse.json(r);
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  removeTrip(await currentUserId(), (await params).id);
  return NextResponse.json({ ok: true });
}
