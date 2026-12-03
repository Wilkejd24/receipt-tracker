import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { savedFilters } from "@/db/schema";
import { currentUserId } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  getDb().delete(savedFilters).where(and(eq(savedFilters.id, id), eq(savedFilters.userId, await currentUserId()))).run();
  return NextResponse.json({ ok: true });
}
