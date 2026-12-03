import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { parseChart } from "@/lib/accounts-import";
import { applyImport, planImport } from "@/lib/accounts";
import { currentUserId, denyUnlessAdmin } from "@/lib/api";

export const dynamic = "force-dynamic";
const body = z.object({
  text: z.string().max(500_000),
  year: z.number().int().min(2000).max(2100),
  /** add = only add new numbers; replace = make the year match the file (archives the rest). */
  mode: z.enum(["add", "replace"]).default("add"),
  apply: z.boolean().optional(),
});

/** apply=false (default): preview only. apply=true: make the change. */
export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const parsed = parseChart(p.data.text);
  if (parsed.accounts.length === 0) {
    return NextResponse.json({ error: "No accounts found. Each line needs an account number and a name." }, { status: 400 });
  }
  const userId = await currentUserId();
  const { year, mode } = p.data;
  const plan = planImport(userId, parsed.accounts, year, mode);
  const summary = {
    year,
    mode,
    found: parsed.accounts.length,
    new: plan.fresh.length,
    alreadyPresent: plan.present,
    renamed: plan.renamed,
    toArchive: plan.toArchive,
    restored: plan.restored,
    duplicates: parsed.duplicates,
    headings: parsed.headings,
  };
  if (!p.data.apply) return NextResponse.json({ preview: summary });
  return NextResponse.json({ result: applyImport(userId, parsed.accounts, year, mode), preview: summary });
}
