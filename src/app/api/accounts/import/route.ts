import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { parseChart } from "@/lib/accounts-import";
import { applyImport, planImport } from "@/lib/accounts";
import { currentUserId } from "@/lib/api";

export const dynamic = "force-dynamic";
const body = z.object({ text: z.string().max(500_000), apply: z.boolean().optional() });

/** apply=false (default): preview only. apply=true: add the new accounts. */
export async function POST(req: NextRequest) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const parsed = parseChart(p.data.text);
  if (parsed.accounts.length === 0) {
    return NextResponse.json({ error: "No accounts found. Each line needs an account number and a name." }, { status: 400 });
  }
  const userId = currentUserId();
  const plan = planImport(userId, parsed.accounts);
  const summary = {
    found: parsed.accounts.length,
    new: plan.fresh.length,
    alreadyPresent: plan.present,
    renamed: plan.renamed,
    duplicates: parsed.duplicates,
    headings: parsed.headings,
  };
  if (!p.data.apply) return NextResponse.json({ preview: summary, sample: plan.fresh.slice(0, 8) });
  return NextResponse.json({ result: applyImport(userId, parsed.accounts), preview: summary });
}
