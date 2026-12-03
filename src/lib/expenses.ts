import crypto from "node:crypto";
import fs from "node:fs/promises";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import sharp from "sharp";
import { DEFAULT_USER_ID, getDb } from "@/db";
import { expenseFiles, expenseLineItems, expenses, extractions } from "@/db/schema";
import { absPath, detectKind, storeUpload, MAX_UPLOAD_BYTES } from "./files";
import { extractWithRetry, extractionAvailable, getModel, type Extraction } from "./extract";
import { parseCents } from "./money";
import { checkTotals } from "./totals";
import { normalizeVendor } from "./vendor";

export const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export function createDraft(userId = DEFAULT_USER_ID) {
  const id = newId();
  getDb()
    .insert(expenses)
    .values({ id, userId, extractionStatus: extractionAvailable() ? "pending" : "skipped" })
    .run();
  return id;
}

export async function addUploadedFile(userId: string, expenseId: string, file: File) {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name} is larger than 25 MB`);
  const buffer = Buffer.from(await file.arrayBuffer());
  const info = detectKind(file.name, file.type, buffer.subarray(0, 16));
  if (!info) throw new Error(`${file.name}: unsupported file type (use JPEG, PNG, HEIC or PDF)`);
  const db = getDb();
  const fileId = newId();
  const stored = await storeUpload({ userId, expenseId, fileId, buffer, kind: info.kind, ext: info.ext, mime: info.mime });
  const position = db.select().from(expenseFiles).where(eq(expenseFiles.expenseId, expenseId)).all().length;
  db.insert(expenseFiles).values({ id: fileId, expenseId, position, ...stored }).run();
  return fileId;
}

/** Runs in the background after upload. Never throws; failure leaves fields empty. */
export async function runExtraction(userId: string, expenseId: string) {
  const db = getDb();
  const started = Date.now();
  try {
    const files = db.select().from(expenseFiles).where(eq(expenseFiles.expenseId, expenseId)).orderBy(asc(expenseFiles.position)).all();
    const inputs: { mime: string; data: Buffer }[] = [];
    for (const f of files) {
      if (f.kind === "pdf") {
        inputs.push({ mime: "application/pdf", data: await fs.readFile(absPath(f.originalPath)) });
      } else if (f.processedPath) {
        const data = await sharp(await fs.readFile(absPath(f.processedPath)))
          .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toBuffer();
        inputs.push({ mime: "image/jpeg", data });
      }
    }
    if (inputs.length === 0) throw new Error("no files");
    const { result, attempts } = await extractWithRetry({ files: inputs });
    applyExtraction(userId, expenseId, result);
    db.insert(extractions).values({ id: newId(), expenseId, model: getModel(), rawJson: result, attempts, durationMs: Date.now() - started }).run();
  } catch (e) {
    console.error("[extract] failed for expense", expenseId, e instanceof Error ? e.message : e);
    db.update(expenses).set({ extractionStatus: "failed", updatedAt: now() }).where(eq(expenses.id, expenseId)).run();
    db.insert(extractions).values({ id: newId(), expenseId, model: getModel(), error: String(e instanceof Error ? e.message : e), durationMs: Date.now() - started }).run();
  }
}

export function applyExtraction(userId: string, expenseId: string, x: Extraction) {
  const db = getDb();
  const items = x.line_items.map((li, i) => ({
    id: newId(), expenseId, description: li.description, qty: li.qty, amountCents: parseCents(li.amount), position: i,
  }));
  const totals = {
    subtotalCents: parseCents(x.subtotal), taxCents: parseCents(x.tax), tipCents: parseCents(x.tip), totalCents: parseCents(x.total),
  };
  const check = checkTotals({ lineItemsCents: items.map((i) => i.amountCents), ...totals });
  const vendor = x.vendor ?? "";
  const missing: Record<string, boolean> = {
    vendor: !x.vendor, date: !x.date, total: totals.totalCents === null,
  };
  db.transaction((tx) => {
    tx.delete(expenseLineItems).where(eq(expenseLineItems.expenseId, expenseId)).run();
    if (items.length) tx.insert(expenseLineItems).values(items).run();
    tx.update(expenses)
      .set({
        name: x.suggested_name ?? (vendor && totals.totalCents !== null ? `${vendor}, $${(totals.totalCents / 100).toFixed(2)}` : vendor),
        vendor, vendorNormalized: normalizeVendor(vendor),
        date: /^\d{4}-\d{2}-\d{2}$/.test(x.date ?? "") ? x.date : null,
        ...totals,
        currency: x.currency ?? "USD",
        paymentMethod: x.payment_method, cardLast4: x.card_last4,
        extractionStatus: "ok",
        fieldConfidence: x.confidence,
        flags: { totalsMismatch: check.mismatch, totalsDiffCents: check.diffCents, missing },
        updatedAt: now(),
      })
      .where(and(eq(expenses.id, expenseId), eq(expenses.userId, userId)))
      .run();
  });
}

export function getExpense(userId: string, id: string) {
  const db = getDb();
  const e = db.select().from(expenses).where(and(eq(expenses.id, id), eq(expenses.userId, userId))).get();
  if (!e) return null;
  const lastExtraction = getDb().select({ error: extractions.error }).from(extractions).where(eq(extractions.expenseId, id)).orderBy(desc(extractions.createdAt)).limit(1).get();
  return {
    ...e,
    extractionError: lastExtraction?.error ?? null,
    files: db.select().from(expenseFiles).where(eq(expenseFiles.expenseId, id)).orderBy(asc(expenseFiles.position)).all(),
    lineItems: db.select().from(expenseLineItems).where(eq(expenseLineItems.expenseId, id)).orderBy(asc(expenseLineItems.position)).all(),
  };
}

export function findDuplicates(userId: string, id: string) {
  const e = getExpense(userId, id);
  if (!e || !e.vendorNormalized || !e.date || e.totalCents === null) return [];
  return getDb()
    .select({ id: expenses.id, name: expenses.name, date: expenses.date, totalCents: expenses.totalCents })
    .from(expenses)
    .where(and(eq(expenses.userId, userId), eq(expenses.vendorNormalized, e.vendorNormalized), eq(expenses.date, e.date), eq(expenses.totalCents, e.totalCents), eq(expenses.isDraft, false), ne(expenses.id, id)))
    .all();
}

export interface SaveInput {
  name: string; vendor: string; date: string | null; total: string | number | null;
  paymentMethod: string | null; purpose: string; reimbursable: boolean;
  status: "unsubmitted" | "submitted" | "reimbursed";
}

export function saveExpense(userId: string, id: string, p: SaveInput) {
  const db = getDb();
  const cur = getExpense(userId, id);
  if (!cur) return false;
  const ts = now();
  db.update(expenses)
    .set({
      name: p.name.trim(), vendor: p.vendor.trim(), vendorNormalized: normalizeVendor(p.vendor),
      date: p.date || null, totalCents: parseCents(p.total),
      paymentMethod: p.paymentMethod?.trim() || null, purpose: p.purpose, reimbursable: p.reimbursable,
      status: p.status,
      submittedAt: p.status === "unsubmitted" ? null : cur.submittedAt ?? ts,
      reimbursedAt: p.status === "reimbursed" ? cur.reimbursedAt ?? ts : null,
      isDraft: false, updatedAt: ts,
    })
    .where(and(eq(expenses.id, id), eq(expenses.userId, userId)))
    .run();
  return true;
}

export function listExpenses(userId: string) {
  return getDb()
    .select()
    .from(expenses)
    .where(and(eq(expenses.userId, userId), eq(expenses.isDraft, false)))
    .orderBy(desc(expenses.date), desc(expenses.createdAt))
    .all();
}

export function deleteExpense(userId: string, id: string) {
  getDb().delete(expenses).where(and(eq(expenses.id, id), eq(expenses.userId, userId))).run();
  // files are left on disk intentionally (originals are never auto-deleted); see README
}
