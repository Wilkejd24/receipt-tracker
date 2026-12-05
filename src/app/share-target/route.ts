import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/api";
import { addUploadedFile, createDraft, deleteExpense, runExtraction } from "@/lib/expenses";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Android's Share menu posts here (the manifest's share_target). iPhone can't do this; it uses /api/share. */
export async function POST(req: NextRequest) {
  const user = await currentUser();
  const home = (p: string) => NextResponse.redirect(new URL(p, req.url), 303);
  if (!user) return home("/login");
  const form = await req.formData().catch(() => null);
  const files = (form?.getAll("files") ?? []).filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return home("/add");
  const id = createDraft(user.id);
  try {
    for (const f of files) await addUploadedFile(user.id, id, f);
  } catch {
    deleteExpense(user.id, id);
    return home("/add");
  }
  void runExtraction(user.id, id);
  return home(`/expenses/${id}/review`);
}
