import { NextResponse, type NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { savedFilters } from "@/db/schema";
import { currentUserId } from "@/lib/api";
import { newId } from "@/lib/expenses";
import { filterToParams, parseFilter } from "@/lib/filters";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = getDb().select().from(savedFilters).where(eq(savedFilters.userId, await currentUserId())).orderBy(asc(savedFilters.createdAt)).all();
  return NextResponse.json({ filters: rows.map((r) => ({ id: r.id, name: r.name, query: String(r.query) })) });
}

const body = z.object({ name: z.string().trim().min(1).max(80), query: z.string().max(2000) });

export async function POST(req: NextRequest) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Give the filter a name." }, { status: 400 });
  // normalize through the parser so only valid filter fields are stored
  const query = filterToParams(parseFilter(new URLSearchParams(p.data.query))).toString();
  const userId = await currentUserId();
  const dup = getDb().select().from(savedFilters).where(and(eq(savedFilters.userId, userId), eq(savedFilters.name, p.data.name))).get();
  if (dup) getDb().update(savedFilters).set({ query }).where(eq(savedFilters.id, dup.id)).run(); // same name = update
  else getDb().insert(savedFilters).values({ id: newId(), userId, name: p.data.name, query }).run();
  return NextResponse.json({ ok: true });
}
