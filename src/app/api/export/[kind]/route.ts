import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accounts } from "@/db/schema";
import { currentUserId } from "@/lib/api";
import { queryExpenses, recordExport } from "@/lib/expense-query";
import { describeFilter, parseFilter, parseSort } from "@/lib/filters";
import { buildPacket } from "@/lib/packet";
import { getSettings } from "@/lib/settings";
import { toCsv, toXlsx } from "@/lib/tabular";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * GET /api/export/packet|csv|xlsx?<filter params>&sort=date_asc|account&summary=1
 * Records the export (date stamped on every expense included). With submit=1 on a packet, the
 * unsubmitted expenses in it are also marked submitted, in the same request.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!["packet", "csv", "xlsx"].includes(kind)) return NextResponse.json({ error: "Unknown export" }, { status: 404 });
  const userId = await currentUserId();
  const q = req.nextUrl.searchParams;
  const filter = parseFilter(q);
  const sort = parseSort(q.get("sort") ?? "date_asc");
  const list = queryExpenses(userId, filter, sort, { withFiles: kind === "packet" });
  if (list.length === 0) return NextResponse.json({ error: "No expenses match this filter." }, { status: 400 });

  const acct = filter.accountId ? getDb().select().from(accounts).where(eq(accounts.id, filter.accountId)).get() : undefined;
  const description = describeFilter(filter, acct ? `${acct.number} ${acct.name}` : undefined);
  const stamp = new Date().toISOString().slice(0, 10);

  let body: Uint8Array | string;
  let type: string;
  let name: string;
  if (kind === "packet") {
    body = await buildPacket(list, {
      summary: q.get("summary") !== "0",
      personName: getSettings(userId).displayName,
      filterDescription: description,
    });
    type = "application/pdf";
    name = `expense-packet-${stamp}.pdf`;
  } else if (kind === "csv") {
    body = toCsv(list);
    type = "text/csv; charset=utf-8";
    name = `expenses-${stamp}.csv`;
  } else {
    body = await toXlsx(list);
    type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    name = `expenses-${stamp}.xlsx`;
  }
  recordExport(userId, kind, description, list.map((e) => e.id), kind === "packet" && q.get("submit") === "1");

  const disposition = kind === "packet" ? "inline" : "attachment";
  return new NextResponse(typeof body === "string" ? body : new Uint8Array(body), {
    headers: {
      "content-type": type,
      "content-disposition": `${disposition}; filename="${name}"`,
      "cache-control": "private, no-store",
    },
  });
}
