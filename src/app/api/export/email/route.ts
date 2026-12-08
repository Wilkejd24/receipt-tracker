import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/api";
import { emailAvailable, parseEmailList, sendEmail } from "@/lib/email";
import { recordExport } from "@/lib/expense-query";
import { formatCents } from "@/lib/money";
import { expensePacket } from "@/lib/reports";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const body = z.object({ query: z.string().max(4000) });

/** Email the expense packet (same options as the Create PDF link) to the person's report addresses, copying them. */
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  if (!emailAvailable()) return NextResponse.json({ error: "Email isn’t set up on the server yet." }, { status: 503 });
  const s = getSettings(user.id);
  const to = parseEmailList(s.reportEmails);
  if (!("ok" in to) || to.list.length === 0) return NextResponse.json({ error: "Add where reports go in Settings first." }, { status: 400 });

  const q = new URLSearchParams(p.data.query);
  const pk = await expensePacket(user.id, q);
  if (!pk) return NextResponse.json({ error: "No expenses match this report." }, { status: 400 });

  const who = s.displayName || user.email;
  const sent = await sendEmail({
    to: to.list, cc: [user.email], replyTo: user.email,
    subject: `Expense report from ${who}: ${pk.count} expense${pk.count === 1 ? "" : "s"}, ${formatCents(pk.totalCents)}`,
    text: `${who} sent an expense report with ${pk.count} receipt${pk.count === 1 ? "" : "s"} totaling ${formatCents(pk.totalCents)} (${pk.description}).\n\nThe receipts are in the attached PDF. Reply to this email to reach ${who}.`,
    attachments: [{ filename: pk.filename, content: pk.bytes }],
  });
  if ("error" in sent) return NextResponse.json({ error: sent.error }, { status: 502 });
  // Only after it actually went out: stamp the export, and mark them submitted if asked.
  recordExport(user.id, "packet-email", pk.description, pk.ids, q.get("submit") === "1");
  return NextResponse.json({ ok: true, sentTo: to.list, count: pk.count });
}
