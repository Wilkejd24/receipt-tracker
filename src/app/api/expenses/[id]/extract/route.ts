import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { expenses } from "@/db/schema";
import { currentUserId } from "@/lib/api";
import { extractionAvailable } from "@/lib/extract";
import { getExpense, runExtraction } from "@/lib/expenses";

export const dynamic = "force-dynamic";

/** Re-run extraction (after a failure, or after adding more pages). */
export async function POST(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await currentUserId();
  if (!getExpense(userId, id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!extractionAvailable()) return NextResponse.json({ error: "No ANTHROPIC_API_KEY configured" }, { status: 400 });
  getDb().update(expenses).set({ extractionStatus: "pending" }).where(eq(expenses.id, id)).run();
  void runExtraction(userId, id);
  return NextResponse.json({ ok: true });
}
