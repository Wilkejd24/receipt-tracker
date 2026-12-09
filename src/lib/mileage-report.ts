import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { csvCell } from "./tabular";
import { CONTENT_W, FOOT, MARGIN, PAGE_H, PAGE_W, ellipsize, makeSafe, wrapText } from "./packet";
import { C, drawFooters, drawLabel, drawRunningHeader } from "./pdf-brand";
import { formatCents } from "./money";
import { formatMiles, formatRate, summarizeTrips, type TripView } from "./mileage";

export interface MileageReportOptions { personName: string; periodLabel: string; generatedAt?: Date }

const route = (t: TripView) => [t.startLocation, t.endLocation].filter(Boolean).join(" to ");
const fmtDate = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;

/** Miles at each rate, e.g. [{rate: 7000, milesX100: 12000}] (rate null = no rate set). */
export function milesByRate(trips: TripView[]) {
  const m = new Map<number | null, number>();
  for (const t of trips) m.set(t.rateX10000, (m.get(t.rateX10000) ?? 0) + t.totalMilesX100);
  return [...m.entries()].map(([rate, milesX100]) => ({ rate, milesX100 })).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
}

// ---------- CSV / XLSX ----------
const COLS = ["Date", "Description", "From", "To", "Round trip", "Miles entered (one way)", "Miles claimed", "Rate ($/mile)", "Amount"] as const;
type Cell = string | number | null;

function rows(trips: TripView[]): Cell[][] {
  return trips.map((t) => [
    t.date, t.description, t.startLocation ?? "", t.endLocation ?? "", t.roundTrip ? "Yes" : "No",
    t.milesX100 / 100, t.totalMilesX100 / 100, t.rateX10000 === null ? null : t.rateX10000 / 10000,
    t.rateX10000 === null ? null : (t.totalMilesX100 * t.rateX10000) / 1e6,
  ]);
}

export function mileageCsv(trips: TripView[]): string {
  const s = summarizeTrips(trips);
  const out = [COLS.join(","), ...rows(trips).map((r) => r.map((c, i) => (i === 7 && typeof c === "number" ? c.toFixed(4) : i === 8 && typeof c === "number" ? c.toFixed(4) : csvCell(c))).join(","))];
  out.push(["", "TOTAL (rounded once)", "", "", "", "", (s.totalMilesX100 / 100).toFixed(2), "", (s.cents / 100).toFixed(2)].join(","));
  return "﻿" + out.join("\r\n") + "\r\n";
}

export async function mileageXlsx(trips: TripView[], opts: MileageReportOptions): Promise<Uint8Array> {
  const s = summarizeTrips(trips);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Receipts & Mileage";
  const ws = wb.addWorksheet("Mileage", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow([...COLS]);
  ws.getRow(1).font = { bold: true };
  for (const r of rows(trips)) ws.addRow(r.map((c) => (typeof c === "string" && /^[=+\-@]/.test(c) ? "'" + c : c)));
  const total = ws.addRow(["", "TOTAL (rounded once)", "", "", "", "", s.totalMilesX100 / 100, "", s.cents / 100]);
  total.font = { bold: true };
  [12, 36, 22, 22, 11, 16, 14, 13, 12].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.getColumn(6).numFmt = "0.00";
  ws.getColumn(7).numFmt = "0.00";
  ws.getColumn(8).numFmt = "0.0000";
  ws.getColumn(9).numFmt = '"$"#,##0.00';
  ws.addRow([]);
  ws.addRow(["", `${opts.personName || ""} ${opts.periodLabel}`.trim()]);
  return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

// ---------- PDF ----------
export async function buildMileageReport(trips: TripView[], opts: MileageReportOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Mileage reimbursement report");
  doc.setCreator("Receipts & Mileage");
  doc.setProducer("Receipts & Mileage");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const safe = makeSafe(regular);
  const ink = C.charcoal;
  const gray = C.muted;
  const right = PAGE_W - MARGIN;
  const s = summarizeTrips(trips);
  const prepared = (opts.generatedAt ?? new Date()).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  const newPage = () => {
    const p = doc.addPage([PAGE_W, PAGE_H]);
    return { p, y: drawRunningHeader(p, { left: MARGIN, right, top: PAGE_H - MARGIN, title: "Mileage report", font: bold }) };
  };
  let { p: page, y } = newPage();
  page.drawText("Mileage Reimbursement Report", { x: MARGIN, y: (y -= 24), size: 24, font: bold, color: ink });
  y -= 16;

  // Who and when: a quiet band of label-over-value cells
  const cells: [string, string, number][] = [["Name", opts.personName || "-", 0.36], ["Period", opts.periodLabel, 0.38], ["Prepared", prepared, 0.26]];
  page.drawRectangle({ x: MARGIN, y: y - 44, width: CONTENT_W, height: 44, color: C.fill });
  let cx = MARGIN + 10;
  for (const [k, v, w] of cells) {
    const cw = w * (CONTENT_W - 20);
    drawLabel(page, k, cx, y - 15, bold, 7);
    page.drawText(ellipsize(safe(v), regular, 11, cw - 8), { x: cx, y: y - 30, size: 11, font: regular, color: ink });
    cx += cw;
  }
  y -= 44 + 22;

  const col = { date: MARGIN + 6, desc: MARGIN + 70, miles: right - 70, rate: right - 6 };
  const header = () => {
    page.drawRectangle({ x: MARGIN, y: y - 6, width: CONTENT_W, height: 18, color: C.fill });
    drawLabel(page, "Date", col.date, y, bold, 7);
    drawLabel(page, "Trip", col.desc, y, bold, 7);
    drawLabel(page, "Miles", col.miles, y, bold, 7, gray, "right");
    drawLabel(page, "Rate", col.rate, y, bold, 7, gray, "right");
    y -= 22;
  };
  const ensure = (need: number) => {
    if (y - need < FOOT) { ({ p: page, y } = newPage()); return true; }
    return false;
  };

  header();
  for (const t of trips) {
    const text = safe([t.description, route(t), t.roundTrip ? "(round trip)" : ""].filter(Boolean).join(" - ") || "-");
    const lines = wrapText(text, regular, 9, col.miles - col.desc - 78).slice(0, 2);
    if (ensure(lines.length * 11 + 8)) header();
    page.drawText(fmtDate(t.date), { x: col.date, y, size: 9, font: regular, color: ink });
    lines.forEach((l, i) => page.drawText(l, { x: col.desc, y: y - i * 11, size: 9, font: regular, color: ink }));
    const m = formatMiles(t.totalMilesX100);
    page.drawText(m, { x: col.miles - regular.widthOfTextAtSize(m, 9), y, size: 9, font: regular, color: ink });
    const r = t.rateX10000 === null ? "no rate" : `$${formatRate(t.rateX10000)}`;
    page.drawText(r, { x: col.rate - (t.rateX10000 === null ? bold : regular).widthOfTextAtSize(r, 9), y, size: 9, font: t.rateX10000 === null ? bold : regular, color: t.rateX10000 === null ? C.danger : ink });
    const bottom = y - (lines.length - 1) * 11 - 6;
    page.drawLine({ start: { x: MARGIN, y: bottom }, end: { x: right, y: bottom }, thickness: 0.4, color: C.rule });
    y = bottom - 11;
  }
  if (trips.length === 0) page.drawText("No trips in this period.", { x: col.date, y, size: 10, font: regular, color: gray });

  // totals
  ensure(130);
  y -= 10;
  drawLabel(page, "Totals", MARGIN, y, bold, 7.5, C.accent);
  y -= 18;
  for (const g of milesByRate(trips)) {
    ensure(16);
    const label = g.rate === null ? "Miles with no rate set (not included in total)" : `Miles at $${formatRate(g.rate)} per mile`;
    page.drawText(label, { x: col.date, y, size: 10, font: regular, color: g.rate === null ? C.danger : ink });
    const v = formatMiles(g.milesX100);
    page.drawText(v, { x: col.rate - regular.widthOfTextAtSize(v, 10), y, size: 10, font: regular, color: ink });
    y -= 15;
  }
  ensure(70);
  y -= 4;
  page.drawText(`Total miles (${s.trips} trip${s.trips === 1 ? "" : "s"})`, { x: col.date, y, size: 11, font: bold, color: ink });
  const tm = formatMiles(s.totalMilesX100);
  page.drawText(tm, { x: col.rate - bold.widthOfTextAtSize(tm, 11), y, size: 11, font: bold, color: ink });
  y -= 14;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: right, y }, thickness: 1.25, color: ink });
  y -= 20;
  page.drawText("Total reimbursement", { x: col.date, y, size: 14, font: bold, color: ink });
  const tc = formatCents(s.cents);
  page.drawText(tc, { x: col.rate - bold.widthOfTextAtSize(tc, 14), y, size: 14, font: bold, color: ink });
  y -= 15;
  page.drawText("Miles x rate for every trip, added exactly, then rounded to the cent once.", { x: col.date, y, size: 8, font: regular, color: gray });

  drawFooters(doc.getPages(), { left: MARGIN, right, bottom: MARGIN, font: regular, safe,
    text: [opts.personName, `Mileage report, prepared ${prepared}`].filter(Boolean).join("  |  ") });
  return doc.save();
}
