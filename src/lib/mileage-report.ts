import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { csvCell } from "./tabular";
import { CONTENT_W, MARGIN, PAGE_H, PAGE_W, makeSafe, wrapText } from "./packet";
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
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const safe = makeSafe(regular);
  const ink = rgb(0.07, 0.09, 0.15);
  const gray = rgb(0.4, 0.45, 0.52);
  const rule = rgb(0.8, 0.82, 0.86);
  const s = summarizeTrips(trips);

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;
  page.drawText("Mileage Reimbursement Report", { x: MARGIN, y: (y -= 24), size: 22, font: bold, color: ink });
  y -= 8;
  const meta: [string, string][] = [
    ["Name", opts.personName || "-"],
    ["Period", opts.periodLabel],
    ["Prepared", (opts.generatedAt ?? new Date()).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })],
  ];
  for (const [k, v] of meta) {
    y -= 15;
    page.drawText(`${k}:`, { x: MARGIN, y, size: 10, font: bold, color: gray });
    page.drawText(safe(v), { x: MARGIN + 70, y, size: 11, font: regular, color: ink });
  }
  y -= 16;

  const col = { date: MARGIN, desc: MARGIN + 62, miles: PAGE_W - MARGIN - 62, rate: PAGE_W - MARGIN };
  const header = () => {
    page.drawText("Date", { x: col.date, y, size: 9, font: bold, color: gray });
    page.drawText("Trip", { x: col.desc, y, size: 9, font: bold, color: gray });
    const m = "Miles";
    page.drawText(m, { x: col.miles - bold.widthOfTextAtSize(m, 9), y, size: 9, font: bold, color: gray });
    const r = "Rate";
    page.drawText(r, { x: col.rate - bold.widthOfTextAtSize(r, 9), y, size: 9, font: bold, color: gray });
    page.drawLine({ start: { x: MARGIN, y: y - 4 }, end: { x: PAGE_W - MARGIN, y: y - 4 }, thickness: 0.75, color: rule });
    y -= 16;
  };
  const ensure = (need: number) => {
    if (y - need < MARGIN) { page = doc.addPage([PAGE_W, PAGE_H]); y = PAGE_H - MARGIN; return true; }
    return false;
  };

  header();
  for (const t of trips) {
    const text = safe([t.description, route(t), t.roundTrip ? "(round trip)" : ""].filter(Boolean).join(" - ") || "-");
    const lines = wrapText(text, regular, 9, col.miles - col.desc - 78).slice(0, 2);
    if (ensure(lines.length * 11 + 5)) header();
    page.drawText(fmtDate(t.date), { x: col.date, y, size: 9, font: regular, color: ink });
    lines.forEach((l, i) => page.drawText(l, { x: col.desc, y: y - i * 11, size: 9, font: regular, color: ink }));
    const m = formatMiles(t.totalMilesX100);
    page.drawText(m, { x: col.miles - regular.widthOfTextAtSize(m, 9), y, size: 9, font: regular, color: ink });
    const r = t.rateX10000 === null ? "no rate" : `$${formatRate(t.rateX10000)}`;
    page.drawText(r, { x: col.rate - regular.widthOfTextAtSize(r, 9), y, size: 9, font: regular, color: t.rateX10000 === null ? rgb(0.75, 0.1, 0.1) : ink });
    y -= lines.length * 11 + 3;
  }
  if (trips.length === 0) page.drawText("No trips in this period.", { x: MARGIN, y, size: 10, font: regular, color: gray });

  // totals
  ensure(120);
  y -= 8;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1, color: ink });
  y -= 18;
  for (const g of milesByRate(trips)) {
    ensure(16);
    const label = g.rate === null ? "Miles with no rate set (not included in total)" : `Miles at $${formatRate(g.rate)} per mile`;
    page.drawText(label, { x: MARGIN, y, size: 10, font: regular, color: ink });
    const v = formatMiles(g.milesX100);
    page.drawText(v, { x: col.rate - regular.widthOfTextAtSize(v, 10), y, size: 10, font: regular, color: ink });
    y -= 14;
  }
  ensure(60);
  y -= 4;
  page.drawText(`Total miles (${s.trips} trip${s.trips === 1 ? "" : "s"})`, { x: MARGIN, y, size: 12, font: bold, color: ink });
  const tm = formatMiles(s.totalMilesX100);
  page.drawText(tm, { x: col.rate - bold.widthOfTextAtSize(tm, 12), y, size: 12, font: bold, color: ink });
  y -= 20;
  page.drawText("Total reimbursement", { x: MARGIN, y, size: 14, font: bold, color: ink });
  const tc = formatCents(s.cents);
  page.drawText(tc, { x: col.rate - bold.widthOfTextAtSize(tc, 14), y, size: 14, font: bold, color: ink });
  y -= 14;
  page.drawText("Miles x rate for every trip, added exactly, then rounded to the cent once.", { x: MARGIN, y, size: 8, font: regular, color: gray });

  // signature
  ensure(90);
  y -= 50;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + 300, y }, thickness: 0.75, color: ink });
  page.drawLine({ start: { x: MARGIN + 340, y }, end: { x: MARGIN + 340 + (CONTENT_W - 340), y }, thickness: 0.75, color: ink });
  page.drawText(safe(opts.personName ? `Signature - ${opts.personName}` : "Signature"), { x: MARGIN, y: y - 12, size: 9, font: regular, color: gray });
  page.drawText("Date", { x: MARGIN + 340, y: y - 12, size: 9, font: regular, color: gray });

  return doc.save();
}
