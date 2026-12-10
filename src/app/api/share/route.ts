import { NextResponse, type NextRequest } from "next/server";
import { addUploadedFile, createDraft, deleteExpense, runExtraction } from "@/lib/expenses";
import { getDb } from "@/db";
import { clientIp, isShareLimited, recordShareFailure } from "@/lib/ratelimit";
import { userForShareKey } from "@/lib/share-key";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Used by the iPhone Share Sheet shortcut. Signs in with the personal upload key instead of the cookie,
 * and can only add new receipts to that person's "waiting for review" list.
 */
export async function POST(req: NextRequest) {
  const db = getDb();
  const ip = clientIp(req.headers);
  // Only bad keys are counted, per caller address, so staff with valid keys never use up the budget.
  if (isShareLimited(db, ip)) return NextResponse.json({ error: "Too many wrong keys. Try again in 15 minutes." }, { status: 429 });

  const key = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const userId = userForShareKey(key);
  if (!userId) {
    recordShareFailure(db, ip);
    return NextResponse.json({ error: "That upload key isn't valid. Make a new one in Settings." }, { status: 401 });
  }
  const form = await req.formData().catch(() => null);
  const files = [...(form?.getAll("files") ?? []), ...(form?.getAll("file") ?? [])].filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return NextResponse.json({ error: "No file received" }, { status: 400 });
  const id = createDraft(userId);
  try {
    for (const f of files) await addUploadedFile(userId, id, f);
  } catch (e) {
    deleteExpense(userId, id);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status: 400 });
  }
  void runExtraction(userId, id);
  return NextResponse.json({ id, message: "Saved. Open Receipts & Mileage to review it." });
}

/** Lets you open the shortcut's address in Safari to check it is right. */
export async function GET() {
  return NextResponse.json({ ok: true, message: "This address is correct. The Shortcut sends files here with POST." });
}
