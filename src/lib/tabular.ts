import ExcelJS from "exceljs";
import type { ExpenseView } from "./expense-query";

export const EXPENSE_COLUMNS = [
  "Date", "Expense", "Vendor", "Account #", "Account", "Amount", "Receipt total", "Payment method",
  "Business purpose", "Reimbursable", "Status", "Submitted on", "Reimbursed on", "Last exported",
] as const;

type Cell = string | number | boolean | null;

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

/**
 * One row per account allocation (a split expense has several rows; "Amount" is that
 * account's share and "Receipt total" the whole receipt). Amounts are in dollars.
 */
export function expenseRows(list: ExpenseView[]): Cell[][] {
  const rows: Cell[][] = [];
  for (const e of list) {
    const allocs = e.allocations.length ? e.allocations : [{ accountId: null, number: "", name: "", amountCents: e.totalCents }];
    for (const a of allocs) {
      rows.push([
        e.date ?? "", e.name, e.vendor, a.number, a.name,
        a.amountCents === null ? null : a.amountCents / 100,
        e.totalCents === null ? null : e.totalCents / 100,
        e.paymentMethod ?? "", e.purpose, e.reimbursable ? "Yes" : "No", e.status,
        day(e.submittedAt), day(e.reimbursedAt), day(e.lastExportedAt),
      ]);
    }
  }
  return rows;
}

/** RFC 4180 quoting, plus a leading apostrophe-free guard against spreadsheet formula injection. */
export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return "";
  let s = typeof v === "number" ? v.toFixed(2) : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(list: ExpenseView[]): string {
  const lines = [EXPENSE_COLUMNS.join(","), ...expenseRows(list).map((r) => r.map(csvCell).join(","))];
  return "﻿" + lines.join("\r\n") + "\r\n"; // BOM so Excel reads UTF-8 correctly
}

export async function toXlsx(list: ExpenseView[], sheetName = "Expenses"): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Receipts & Mileage";
  const ws = wb.addWorksheet(sheetName, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow([...EXPENSE_COLUMNS]);
  ws.getRow(1).font = { bold: true };
  for (const r of expenseRows(list)) ws.addRow(r.map((c) => (typeof c === "string" && /^[=+\-@]/.test(c) ? "'" + c : c)));
  const widths = [12, 30, 24, 10, 34, 12, 14, 18, 40, 12, 12, 13, 13, 13];
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  for (const col of [6, 7]) ws.getColumn(col).numFmt = '"$"#,##0.00';
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: EXPENSE_COLUMNS.length } };
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}
