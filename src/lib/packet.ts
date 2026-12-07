import sharp from "sharp";
import fs from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb, type PDFEmbeddedPage, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { ExpenseView } from "./expense-query";
import { absPath, pdfPagePaths } from "./files";
import { formatCents } from "./money";

// US Letter, portrait, 0.5in margins (72 points per inch)
export const PAGE_W = 612;
export const PAGE_H = 792;
export const MARGIN = 36;
export const CONTENT_W = PAGE_W - 2 * MARGIN;

export interface PacketOptions {
  summary: boolean;
  personName: string;
  filterDescription: string;
  generatedAt?: Date;
}

/** Largest size that fits inside the box with aspect ratio kept (never crops). */
export function fitRect(w: number, h: number, boxW: number, boxH: number): { w: number; h: number } {
  if (w <= 0 || h <= 0 || boxW <= 0 || boxH <= 0) return { w: 0, h: 0 };
  const s = Math.min(boxW / w, boxH / h);
  return { w: w * s, h: h * s };
}

/** Replace characters the built-in PDF font cannot draw (smart quotes -> plain, others -> "?"). */
export function makeSafe(font: PDFFont) {
  const map: Record<string, string> = { "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", "…": "...", " ": " ", "•": "-" };
  const ok = new Map<string, boolean>();
  const supported = (ch: string) => {
    let v = ok.get(ch);
    if (v === undefined) {
      try { font.encodeText(ch); v = true; } catch { v = false; }
      ok.set(ch, v);
    }
    return v;
  };
  return (s: string) =>
    Array.from(s.replace(/\s+/g, " ").replace(/[‘’“”–—… •]/g, (c) => map[c] ?? c))
      .map((ch) => (supported(ch) ? ch : "?"))
      .join("");
}

export function wrapText(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const word of text.split(" ")) {
    const test = cur ? `${cur} ${word}` : word;
    if (font.widthOfTextAtSize(test, size) <= maxW) { cur = test; continue; }
    if (cur) lines.push(cur);
    // a single word longer than the line: hard-split it
    let w = word;
    while (font.widthOfTextAtSize(w, size) > maxW && w.length > 1) {
      let n = w.length;
      while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > maxW) n--;
      lines.push(w.slice(0, n));
      w = w.slice(n);
    }
    cur = w;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function ellipsize(text: string, font: PDFFont, size: number, maxW: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxW) return text;
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(t + "...", size) > maxW) t = t.slice(0, -1);
  return t.trimEnd() + "...";
}

/** Shrink-to-fit single line: tries `max` then smaller sizes down to `min`, then truncates. */
function fitLine(text: string, font: PDFFont, max: number, min: number, maxW: number): { text: string; size: number } {
  for (let s = max; s >= min; s -= 1) if (font.widthOfTextAtSize(text, s) <= maxW) return { text, size: s };
  return { text: ellipsize(text, font, min, maxW), size: min };
}

type Item =
  | { kind: "jpg"; bytes: Uint8Array }
  | { kind: "pdf"; embedded: PDFEmbeddedPage }
  | { kind: "missing"; note: string };

const statusLabel = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtDate = (d: string | null) => {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
};

/** Phone photos are far sharper than a Letter page needs; shrinking them keeps the packet light so viewers draw it at once. */
async function forPrint(bytes: Uint8Array): Promise<Uint8Array> {
  try {
    return await sharp(bytes).resize({ width: 1700, height: 1700, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
  } catch {
    return bytes;
  }
}

async function loadItems(doc: PDFDocument, e: ExpenseView): Promise<Item[]> {
  const items: Item[] = [];
  for (const f of e.files) {
    try {
      if (f.kind === "image" && f.processedPath) {
        items.push({ kind: "jpg", bytes: await forPrint(await fs.readFile(absPath(f.processedPath))) });
      } else if (f.kind === "pdf") {
        try {
          const src = await PDFDocument.load(await fs.readFile(absPath(f.originalPath)), { ignoreEncryption: true });
          const embedded = await doc.embedPdf(src, src.getPageIndices());
          embedded.forEach((p) => items.push({ kind: "pdf", embedded: p }));
        } catch {
          // fall back to the rasterized pages of the PDF
          if (!f.processedPath) throw new Error("no pages");
          for (const p of await pdfPagePaths(f.processedPath)) items.push({ kind: "jpg", bytes: await fs.readFile(p) });
        }
      }
    } catch {
      items.push({ kind: "missing", note: "A receipt file could not be read." });
    }
  }
  if (items.length === 0) items.push({ kind: "missing", note: "No receipt image attached." });
  return items;
}

interface Fonts { regular: PDFFont; bold: PDFFont; safe: (s: string) => string }

/** Draws the header + detail block. Returns the y coordinate where the image area must end (its top). */
function drawHeader(page: PDFPage, e: ExpenseView, f: Fonts, pageNo: number, pageCount: number): number {
  const { bold, regular, safe } = f;
  let y = PAGE_H - MARGIN;
  const ink = rgb(0.07, 0.09, 0.15);
  const gray = rgb(0.4, 0.45, 0.52);

  // 1. Account (large)
  const accountText = safe(
    e.allocations.length === 0
      ? "No account"
      : e.allocations.length === 1
        ? `${e.allocations[0].number} ${e.allocations[0].name}`
        : e.allocations.map((a) => `${a.number} ${a.name} (${formatCents(a.amountCents)})`).join("  |  "),
  );
  let size = 26;
  let lines: string[];
  const one = fitLine(accountText, bold, 26, 18, CONTENT_W);
  if (bold.widthOfTextAtSize(accountText, one.size) <= CONTENT_W) {
    lines = [one.text]; size = one.size;
  } else {
    size = 16;
    lines = wrapText(accountText, bold, size, CONTENT_W).slice(0, 3);
  }
  for (const line of lines) {
    y -= size;
    page.drawText(line, { x: MARGIN, y, size, font: bold, color: ink });
    y -= 4;
  }

  // 2. Expense name (+ page x of y)
  const suffix = pageCount > 1 ? ` (page ${pageNo} of ${pageCount})` : "";
  const suffixW = regular.widthOfTextAtSize(suffix, 12);
  const nameFit = fitLine(safe(e.name || e.vendor || "Untitled expense"), bold, 18, 12, CONTENT_W - suffixW - 6);
  y -= nameFit.size + 2;
  page.drawText(nameFit.text, { x: MARGIN, y, size: nameFit.size, font: bold, color: ink });
  if (suffix) {
    page.drawText(suffix, { x: MARGIN + bold.widthOfTextAtSize(nameFit.text, nameFit.size) + 6, y, size: 12, font: regular, color: gray });
  }
  y -= 8;

  // 3. Detail block (small)
  const rows: [string, string, string, string][] = [
    ["Vendor", e.vendor, "Date", fmtDate(e.date)],
    ["Total", formatCents(e.totalCents), "Reimbursable", e.reimbursable ? "Yes" : "No"],
    ["Status", statusLabel(e.status), "", ""],
  ];
  const colW = CONTENT_W / 2;
  for (const [l1, v1, l2, v2] of rows) {
    y -= 12;
    page.drawText(`${l1}:`, { x: MARGIN, y, size: 9, font: bold, color: gray });
    page.drawText(ellipsize(safe(v1), regular, 10, colW - 70), { x: MARGIN + 64, y, size: 10, font: regular, color: ink });
    page.drawText(`${l2}:`, { x: MARGIN + colW, y, size: 9, font: bold, color: gray });
    page.drawText(ellipsize(safe(v2), regular, 10, colW - 80), { x: MARGIN + colW + 72, y, size: 10, font: regular, color: ink });
  }
  y -= 12;
  page.drawText("Purpose:", { x: MARGIN, y, size: 9, font: bold, color: gray });
  const purpose = safe(e.purpose || "-");
  const pLines = wrapText(purpose, regular, 10, CONTENT_W - 64);
  const shown = pLines.slice(0, 3);
  if (pLines.length > 3) shown[2] = ellipsize(shown[2] + " " + pLines.slice(3).join(" "), regular, 10, CONTENT_W - 64);
  shown.forEach((line, i) => {
    page.drawText(line, { x: MARGIN + 64, y: y - i * 12, size: 10, font: regular, color: ink });
  });
  y -= (shown.length - 1) * 12 + 8;

  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.75, color: rgb(0.8, 0.82, 0.86) });
  return y - 8;
}

export async function buildPacket(expenses: ExpenseView[], opts: PacketOptions): Promise<Uint8Array> {
  if (expenses.length === 0 && !opts.summary) throw new Error("Nothing to export");
  const doc = await PDFDocument.create();
  doc.setTitle("Expense packet");
  doc.setCreator("Receipts & Mileage");
  doc.setProducer("Receipts & Mileage");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fonts: Fonts = { regular, bold, safe: makeSafe(regular) };

  if (opts.summary) drawSummary(doc, expenses, fonts, opts);

  for (const e of expenses) {
    const items = await loadItems(doc, e);
    for (let i = 0; i < items.length; i++) {
      const page = doc.addPage([PAGE_W, PAGE_H]);
      const top = drawHeader(page, e, fonts, i + 1, items.length);
      const boxW = CONTENT_W;
      const boxH = top - MARGIN;
      const it = items[i];
      if (it.kind === "missing") {
        page.drawText(fonts.safe(it.note), { x: MARGIN, y: top - 24, size: 12, font: regular, color: rgb(0.5, 0.5, 0.5) });
        continue;
      }
      let img: PDFImage | null = null;
      if (it.kind === "jpg") {
        try { img = await doc.embedJpg(it.bytes); } catch {
          try { img = await doc.embedPng(it.bytes); } catch { img = null; }
        }
        if (!img) {
          page.drawText("This image could not be embedded.", { x: MARGIN, y: top - 24, size: 12, font: regular, color: rgb(0.5, 0.5, 0.5) });
          continue;
        }
      }
      const srcW = it.kind === "jpg" ? img!.width : it.embedded.width;
      const srcH = it.kind === "jpg" ? img!.height : it.embedded.height;
      const fit = fitRect(srcW, srcH, boxW, boxH);
      const x = MARGIN + (boxW - fit.w) / 2;
      const y = MARGIN + (boxH - fit.h) / 2; // centered in the remaining area
      if (it.kind === "jpg") page.drawImage(img!, { x, y, width: fit.w, height: fit.h });
      else page.drawPage(it.embedded, { x, y, width: fit.w, height: fit.h });
      // hairline frame so white receipts are visible on white paper
      page.drawRectangle({ x, y, width: fit.w, height: fit.h, borderColor: rgb(0.85, 0.87, 0.9), borderWidth: 0.5 });
    }
  }
  return doc.save();
}

// ---------- summary pages ----------

export interface Subtotal { key: string; label: string; count: number; cents: number }

/** Totals per account from the allocation amounts (unassigned expenses go to "No account"). */
export function subtotalsByAccount(expenses: ExpenseView[]): { rows: Subtotal[]; grandTotalCents: number } {
  const map = new Map<string, Subtotal>();
  let grand = 0;
  for (const e of expenses) {
    grand += e.totalCents ?? 0;
    const allocs = e.allocations.length ? e.allocations : [{ accountId: null, number: "", name: "", amountCents: e.totalCents }];
    for (const a of allocs) {
      const key = a.number ? a.number : "~none";
      const label = a.number ? `${a.number} ${a.name}` : "No account";
      const cur = map.get(key) ?? { key, label, count: 0, cents: 0 };
      cur.count += 1;
      cur.cents += a.amountCents ?? 0;
      map.set(key, cur);
    }
  }
  const rows = [...map.values()].sort((a, b) => {
    const na = parseFloat(a.key);
    const nb = parseFloat(b.key);
    return (Number.isFinite(na) ? na : 1e12) - (Number.isFinite(nb) ? nb : 1e12);
  });
  return { rows, grandTotalCents: grand };
}

function drawSummary(doc: PDFDocument, expenses: ExpenseView[], f: Fonts, o: PacketOptions) {
  const { regular, bold, safe } = f;
  const ink = rgb(0.07, 0.09, 0.15);
  const gray = rgb(0.4, 0.45, 0.52);
  const newPage = () => doc.addPage([PAGE_W, PAGE_H]);
  let page = newPage();
  let y = PAGE_H - MARGIN;

  page.drawText("Expense Summary", { x: MARGIN, y: (y -= 24), size: 24, font: bold, color: ink });
  y -= 10;
  const dates = expenses.map((e) => e.date).filter((d): d is string => !!d).sort();
  const period = dates.length ? (dates[0] === dates[dates.length - 1] ? fmtDate(dates[0]) : `${fmtDate(dates[0])} - ${fmtDate(dates[dates.length - 1])}`) : "-";
  const meta: [string, string][] = [
    ["Name", o.personName || "-"],
    ["Period", period],
    ["Filter", o.filterDescription],
    ["Prepared", (o.generatedAt ?? new Date()).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })],
    ["Expenses", String(expenses.length)],
  ];
  for (const [k, v] of meta) {
    const lines = wrapText(safe(v), regular, 11, CONTENT_W - 80).slice(0, 3);
    y -= 15;
    page.drawText(`${k}:`, { x: MARGIN, y, size: 10, font: bold, color: gray });
    lines.forEach((l, i) => page.drawText(l, { x: MARGIN + 80, y: y - i * 13, size: 11, font: regular, color: ink }));
    y -= (lines.length - 1) * 13;
  }
  y -= 14;

  const cols = { date: MARGIN, name: MARGIN + 66, acct: MARGIN + 66 + 200, amt: PAGE_W - MARGIN };
  const header = () => {
    page.drawText("Date", { x: cols.date, y, size: 9, font: bold, color: gray });
    page.drawText("Expense", { x: cols.name, y, size: 9, font: bold, color: gray });
    page.drawText("Account", { x: cols.acct, y, size: 9, font: bold, color: gray });
    const w = bold.widthOfTextAtSize("Amount", 9);
    page.drawText("Amount", { x: cols.amt - w, y, size: 9, font: bold, color: gray });
    page.drawLine({ start: { x: MARGIN, y: y - 4 }, end: { x: PAGE_W - MARGIN, y: y - 4 }, thickness: 0.75, color: rgb(0.8, 0.82, 0.86) });
    y -= 16;
  };
  const ensure = (need: number) => {
    if (y - need < MARGIN) { page = newPage(); y = PAGE_H - MARGIN; return true; }
    return false;
  };

  header();
  for (const e of expenses) {
    if (ensure(16)) header();
    const acct = e.allocations.length === 0 ? "-" : e.allocations.length === 1 ? `${e.allocations[0].number} ${e.allocations[0].name}` : `Split: ${e.allocations.map((a) => a.number).join(", ")}`;
    page.drawText(fmtDate(e.date) || "-", { x: cols.date, y, size: 9, font: regular, color: ink });
    page.drawText(ellipsize(safe(e.name || e.vendor), regular, 9, 194), { x: cols.name, y, size: 9, font: regular, color: ink });
    page.drawText(ellipsize(safe(acct), regular, 9, cols.amt - cols.acct - 62), { x: cols.acct, y, size: 9, font: regular, color: ink });
    const amt = formatCents(e.totalCents);
    page.drawText(amt, { x: cols.amt - regular.widthOfTextAtSize(amt, 9), y, size: 9, font: regular, color: ink });
    y -= 14;
  }

  // Subtotals by account + grand total
  const { rows, grandTotalCents } = subtotalsByAccount(expenses);
  ensure(60);
  y -= 14;
  page.drawText("Subtotals by account", { x: MARGIN, y, size: 13, font: bold, color: ink });
  y -= 18;
  for (const r of rows) {
    ensure(16);
    page.drawText(ellipsize(safe(r.label), regular, 10, 360), { x: MARGIN, y, size: 10, font: regular, color: ink });
    const cnt = `${r.count} item${r.count === 1 ? "" : "s"}`;
    page.drawText(cnt, { x: MARGIN + 380, y, size: 9, font: regular, color: gray });
    const amt = formatCents(r.cents);
    page.drawText(amt, { x: cols.amt - regular.widthOfTextAtSize(amt, 10), y, size: 10, font: regular, color: ink });
    y -= 14;
  }
  ensure(30);
  y -= 4;
  page.drawLine({ start: { x: MARGIN, y: y + 10 }, end: { x: PAGE_W - MARGIN, y: y + 10 }, thickness: 1, color: ink });
  page.drawText("Grand total", { x: MARGIN, y: y - 6, size: 12, font: bold, color: ink });
  const gt = formatCents(grandTotalCents);
  page.drawText(gt, { x: cols.amt - bold.widthOfTextAtSize(gt, 12), y: y - 6, size: 12, font: bold, color: ink });
}
