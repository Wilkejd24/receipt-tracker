import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { exportBatches } from "@/db/schema";
import { currentUserId } from "@/lib/api";
import { newId } from "@/lib/expenses";
import { isDate, queryTrips } from "@/lib/mileage";
import { buildMileageReport, mileageCsv, mileageXlsx } from "@/lib/mileage-report";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** GET /api/mileage/export/report|csv|xlsx?from=&to= . Records the export date. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!["report", "csv", "xlsx"].includes(kind)) return NextResponse.json({ error: "Unknown export" }, { status: 404 });
  const userId = await currentUserId();
  const q = req.nextUrl.searchParams;
  const from = isDate(q.get("from")) ? q.get("from")! : undefined;
  const to = isDate(q.get("to")) ? q.get("to")! : undefined;
  const trips = queryTrips(userId, { from, to }, "asc");
  if (trips.length === 0) return NextResponse.json({ error: "No trips in this period." }, { status: 400 });

  const nice = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const periodLabel = from || to ? `${from ? nice(from) : "the start"} to ${to ? nice(to) : "today"}` : "All dates";
  const opts = { personName: getSettings(userId).displayName, periodLabel };
  const stamp = new Date().toISOString().slice(0, 10);
  let body: Uint8Array | string, type: string, name: string;
  if (kind === "report") { body = await buildMileageReport(trips, opts); type = "application/pdf"; name = `mileage-report-${stamp}.pdf`; }
  else if (kind === "csv") { body = mileageCsv(trips); type = "text/csv; charset=utf-8"; name = `mileage-${stamp}.csv`; }
  else { body = await mileageXlsx(trips, opts); type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; name = `mileage-${stamp}.xlsx`; }

  getDb().insert(exportBatches).values({ id: newId(), userId, kind: "mileage", filterDescription: `${kind}: ${periodLabel}`, expenseCount: trips.length }).run();
  return new NextResponse(typeof body === "string" ? body : new Uint8Array(body), {
    headers: { "content-type": type, "content-disposition": `${kind === "report" ? "inline" : "attachment"}; filename="${name}"`, "cache-control": "private, no-store" },
  });
}
