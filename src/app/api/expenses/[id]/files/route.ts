import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { addUploadedFile, getExpense } from "@/lib/expenses";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Add more images/pages to an existing expense. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await currentUserId();
  if (!getExpense(userId, id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  try {
    for (const f of files) await addUploadedFile(userId, id, f);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
