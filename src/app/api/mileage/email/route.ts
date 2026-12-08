import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/api";
import { emailAvailable, parseEmailList, sendEmail } from "@/lib/email";
import { isDate } from "@/lib/mileage";
import { mileagePdf, recordMileageExport } from "@/lib/reports";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const body = z.object({ from: z.string().optional(), to: z.string().optional() });

/** Email the mileage report for a period to the person's report addresses, copying them. */
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  if (!emailAvailable()) return NextResponse.json({ error: "Email isn’t set up on the server yet." }, { status: 503 });
  const s = getSettings(user.id);
  const to = parseEmailList(s.reportEmails);
  if (!("ok" in to) || to.list.length === 0) return NextResponse.json({ error: "Add where reports go in Settings first." }, { status: 400 });

  const from = isDate(p.data.from) ? p.data.from : undefined;
  const until = isDate(p.data.to) ? p.data.to : undefined;
  const r = await mileagePdf(user.id, from, until);
  if (!r) return NextResponse.json({ error: "No trips in this period." }, { status: 400 });

  const who = s.displayName || user.email;
  const sent = await sendEmail({
    to: to.list, cc: [user.email], replyTo: user.email,
    subject: `Mileage report from ${who}: ${r.periodLabel}`,
    text: `${who} sent a mileage report for ${r.periodLabel} (${r.count} trip${r.count === 1 ? "" : "s"}). The trips, miles and reimbursement are in the attached PDF.\n\nReply to this email to reach ${who}.`,
    attachments: [{ filename: r.filename, content: r.bytes }],
  });
  if ("error" in sent) return NextResponse.json({ error: sent.error }, { status: 502 });
  recordMileageExport(user.id, "emailed report", r.periodLabel, r.count);
  return NextResponse.json({ ok: true, sentTo: to.list, count: r.count });
}
