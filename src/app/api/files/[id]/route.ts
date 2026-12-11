import fs from "node:fs/promises";
import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { expenseFiles, expenses } from "@/db/schema";
import { currentUserId } from "@/lib/api";
import { absPath } from "@/lib/files";

export const dynamic = "force-dynamic";

/**
 * Authenticated image delivery (middleware enforces the session; ownership checked here).
 * ?v=processed (default) | thumb | original ; ?page=N for PDF page images.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = getDb()
    .select({ f: expenseFiles, userId: expenses.userId })
    .from(expenseFiles)
    .innerJoin(expenses, eq(expenses.id, expenseFiles.expenseId))
    .where(eq(expenseFiles.id, id))
    .get();
  if (!row || row.userId !== await currentUserId()) return new NextResponse("Not found", { status: 404 });

  const v = req.nextUrl.searchParams.get("v") ?? "processed";
  const page = Math.max(1, parseInt(req.nextUrl.searchParams.get("page") ?? "1", 10) || 1);
  let rel: string | null;
  let type = "image/jpeg";
  if (v === "original") {
    rel = row.f.originalPath;
    type = row.f.mime === "image/heic" ? "image/heic" : row.f.mime;
  } else if (v === "thumb") {
    rel = row.f.thumbPath;
  } else if (row.f.kind === "pdf" && page > 1) {
    rel = row.f.processedPath?.replace(/page-\d+\.jpg$/, "") ?? null;
    if (rel) {
      const dir = absPath(rel);
      const names = (await fs.readdir(dir).catch(() => [] as string[])).filter((n) => /^page-\d+\.jpg$/.test(n)).sort();
      const name = names[page - 1];
      rel = name ? rel + name : null;
    }
  } else {
    rel = row.f.processedPath;
  }
  if (!rel) return new NextResponse("Not found", { status: 404 });
  // A file recorded in the database but gone from disk is a missing image, not a server error.
  const data = await fs.readFile(absPath(rel)).catch(() => null);
  if (!data) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(data), {
    headers: { "content-type": type, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" },
  });
}
