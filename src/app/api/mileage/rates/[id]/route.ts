import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { removeRate, saveRate } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = saveRate(currentUserId(), { id: (await params).id, from: String(b.from ?? ""), to: b.to ? String(b.to) : null, rate: String(b.rate ?? "") });
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  removeRate(currentUserId(), (await params).id);
  return NextResponse.json({ ok: true });
}
