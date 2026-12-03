import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { removeFrequent } from "@/lib/mileage";

export const dynamic = "force-dynamic";

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  removeFrequent(await currentUserId(), (await params).id);
  return NextResponse.json({ ok: true });
}
