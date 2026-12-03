import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { addUploadedFile, createDraft, deleteExpense, runExtraction } from "@/lib/expenses";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Upload one or more files (field "files") -> creates a draft expense and starts extraction. */
export async function POST(req: NextRequest) {
  const userId = await currentUserId();
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return NextResponse.json({ error: "No file received" }, { status: 400 });
  const id = createDraft(userId);
  try {
    for (const f of files) await addUploadedFile(userId, id, f);
  } catch (e) {
    deleteExpense(userId, id);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status: 400 });
  }
  void runExtraction(userId, id); // background; the review screen polls for the result
  return NextResponse.json({ id });
}
