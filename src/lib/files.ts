import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { DATA_DIR } from "@/db";

const run = promisify(execFile);

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export type Kind = "image" | "pdf";

export interface StoredFile {
  kind: Kind;
  mime: string;
  originalPath: string; // relative to DATA_DIR
  processedPath: string | null;
  thumbPath: string | null;
  pageCount: number | null;
  sha256: string;
}

export function detectKind(name: string, mime: string, head: Buffer): { kind: Kind; ext: string; mime: string } | null {
  const lower = name.toLowerCase();
  if (head.subarray(0, 4).toString() === "%PDF") return { kind: "pdf", ext: "pdf", mime: "application/pdf" };
  if (head[0] === 0xff && head[1] === 0xd8) return { kind: "image", ext: "jpg", mime: "image/jpeg" };
  if (head.subarray(1, 4).toString() === "PNG") return { kind: "image", ext: "png", mime: "image/png" };
  // HEIC/HEIF: "ftyp" box at offset 4 with heic/heix/mif1/etc. brand
  if (head.subarray(4, 8).toString() === "ftyp") {
    const brand = head.subarray(8, 12).toString();
    if (/^(heic|heix|hevc|hevx|mif1|msf1|heim|heis)/.test(brand) || /\.hei[cf]$/.test(lower) || /hei[cf]/.test(mime)) {
      return { kind: "image", ext: "heic", mime: "image/heic" };
    }
  }
  return null;
}

async function toJpeg(buf: Buffer, ext: string): Promise<Buffer> {
  let input = buf;
  if (ext === "heic") {
    const { default: convert } = await import("heic-convert");
    const out = await convert({ buffer: new Uint8Array(buf), format: "JPEG", quality: 0.92 });
    input = Buffer.from(out);
  }
  return sharp(input).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
}

async function thumb(jpeg: Buffer): Promise<Buffer> {
  return sharp(jpeg).resize({ width: 400, height: 400, fit: "inside" }).jpeg({ quality: 70 }).toBuffer();
}

/**
 * Stores the untouched original, then writes processed JPEG(s) next to it.
 * PDFs: original kept; each page is rasterized to page-N.jpg (processedPath = page-1).
 */
export async function storeUpload(opts: {
  userId: string;
  expenseId: string;
  fileId: string;
  buffer: Buffer;
  kind: Kind;
  ext: string;
  mime: string;
}): Promise<StoredFile> {
  const relDir = path.join("files", opts.userId, opts.expenseId, opts.fileId);
  const absDir = path.join(DATA_DIR, relDir);
  await fs.mkdir(absDir, { recursive: true });

  const originalRel = path.join(relDir, `original.${opts.ext}`);
  // flag "wx": never overwrite an original
  await fs.writeFile(path.join(DATA_DIR, originalRel), opts.buffer, { flag: "wx" });
  const sha256 = crypto.createHash("sha256").update(opts.buffer).digest("hex");

  if (opts.kind === "image") {
    const jpeg = await toJpeg(opts.buffer, opts.ext);
    await fs.writeFile(path.join(absDir, "processed.jpg"), jpeg);
    await fs.writeFile(path.join(absDir, "thumb.jpg"), await thumb(jpeg));
    return {
      kind: "image", mime: opts.mime, originalPath: originalRel,
      processedPath: path.join(relDir, "processed.jpg"), thumbPath: path.join(relDir, "thumb.jpg"),
      pageCount: 1, sha256,
    };
  }

  await run("pdftoppm", ["-jpeg", "-r", "150", "-scale-to", "2400", path.join(DATA_DIR, originalRel), path.join(absDir, "page")]);
  const pages = (await fs.readdir(absDir)).filter((f) => /^page-\d+\.jpg$/.test(f)).sort();
  if (pages.length === 0) throw new Error("Could not read PDF");
  const first = await fs.readFile(path.join(absDir, pages[0]));
  await fs.writeFile(path.join(absDir, "thumb.jpg"), await thumb(first));
  return {
    kind: "pdf", mime: opts.mime, originalPath: originalRel,
    processedPath: path.join(relDir, pages[0]), thumbPath: path.join(relDir, "thumb.jpg"),
    pageCount: pages.length, sha256,
  };
}

/** Resolve a stored relative path safely inside DATA_DIR. */
export function absPath(rel: string): string {
  const p = path.resolve(DATA_DIR, rel);
  if (!p.startsWith(DATA_DIR + path.sep)) throw new Error("bad path");
  return p;
}

export async function pdfPagePaths(processedRel: string): Promise<string[]> {
  const dir = path.dirname(absPath(processedRel));
  const pages = (await fs.readdir(dir)).filter((f) => /^page-\d+\.jpg$/.test(f)).sort();
  return pages.map((f) => path.join(dir, f));
}
