import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import AdmZip from "adm-zip";
import Database from "better-sqlite3";
import { beforeAll, describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

const U = "me";
let dataDir: string;
let m: {
  backup: typeof import("@/lib/backup");
  status: typeof import("@/lib/status");
  expenses: typeof import("@/lib/expenses");
  mileage: typeof import("@/lib/mileage");
};
const ORIGINAL = Buffer.from("not-really-a-jpeg-but-bytes-that-must-survive-exactly");

async function toBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.from(c as Buffer));
  return Buffer.concat(chunks);
}

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-p6-"));
  process.env.DATA_DIR = dataDir;
  (await import("@/db")).getDb();
  m = {
    backup: await import("@/lib/backup"),
    status: await import("@/lib/status"),
    expenses: await import("@/lib/expenses"),
    mileage: await import("@/lib/mileage"),
  };
  m.expenses.createDraft(U);
  m.mileage.createTrip(U, { date: "2026-05-01", miles: "10", roundTrip: false, description: "Backup test trip" });
  const dir = path.join(dataDir, "files", U, "e1", "f1");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "original.jpg"), ORIGINAL);
});

describe("backup", () => {
  it("zips a consistent database and every receipt file, byte for byte", async () => {
    const zip = new AdmZip(await toBuffer(await m.backup.createBackupStream(new Date("2026-06-01T12:00:00Z"))));
    const names = zip.getEntries().map((e) => e.entryName);
    expect(names).toContain("app.db");
    expect(names).toContain("BACKUP-INFO.txt");
    expect(names).toContain(`files/${U}/e1/f1/original.jpg`);
    expect(zip.readFile(`files/${U}/e1/f1/original.jpg`)!.equals(ORIGINAL)).toBe(true);
    expect(zip.readAsText("BACKUP-INFO.txt")).toContain("2026-06-01");

    // the restored database opens and holds the data
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "rt-restore-"));
    fs.writeFileSync(path.join(out, "app.db"), zip.readFile("app.db")!);
    const db = new Database(path.join(out, "app.db"), { readonly: true });
    expect(db.prepare("select count(*) c from mileage_trips").get()).toEqual({ c: 1 });
    expect(db.prepare("select count(*) c from expenses").get()).toEqual({ c: 1 });
    expect(db.pragma("integrity_check", { simple: true })).toBe("ok");
    db.close();
  });

  it("leaves no temp snapshot behind and records the backup date", async () => {
    const before = fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith("rt-backup-")).length;
    const s = await m.backup.createBackupStream();
    await toBuffer(s);
    await new Promise((r) => setTimeout(r, 50));
    expect(fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith("rt-backup-")).length).toBeLessThanOrEqual(before);
    m.backup.recordBackup(U, new Date("2026-07-04T00:00:00Z"));
    expect(m.backup.getLastBackup(U)).toBe("2026-07-04T00:00:00.000Z");
  });
});

describe("status", () => {
  it("counts data and never exposes the API key", () => {
    const s = m.status.getStatus(U, { ANTHROPIC_API_KEY: "sk-secret-value" });
    expect(s.claude).toEqual({ configured: true, model: "claude-sonnet-5-5", mock: false });
    expect(JSON.stringify(s)).not.toContain("sk-secret-value");
    expect(s.counts).toMatchObject({ expenses: 1, trips: 1 });
    expect(s.dataBytes).toBe(ORIGINAL.length);
    expect(m.status.getStatus(U, {}).claude.configured).toBe(false);
  });
  it("reports storage risk on Railway without a volume", () => {
    expect(m.status.getStatus(U, { RAILWAY_ENVIRONMENT: "production" }).storage.risk).toBe(true);
    expect(m.status.getStatus(U, { RAILWAY_ENVIRONMENT: "production", RAILWAY_VOLUME_MOUNT_PATH: "/data" }).storage).toMatchObject({ risk: false, onVolume: true });
  });
  it("nudges for a backup only when there is data and it is old or missing", () => {
    const now = new Date("2026-07-10T00:00:00Z");
    expect(m.status.backupNudge(null, false, now)).toBeNull();
    expect(m.status.backupNudge(null, true, now)).toMatch(/haven't/);
    expect(m.status.backupNudge("2026-07-01T00:00:00Z", true, now)).toBeNull();
    expect(m.status.backupNudge("2026-05-01T00:00:00Z", true, now)).toMatch(/70 days/);
  });
  it("formats sizes", () => {
    expect(m.status.formatBytes(0)).toBe("0 KB");
    expect(m.status.formatBytes(10)).toBe("1 KB");
    expect(m.status.formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});

describe("PWA", () => {
  it("manifest is installable on iPhone and Android", () => {
    const mf = manifest();
    expect(mf.display).toBe("standalone");
    expect(mf.start_url).toBe("/");
    const sizes = (mf.icons ?? []).map((i) => `${i.sizes}${i.purpose ? ":" + i.purpose : ""}`);
    expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512", "512x512:maskable"]));
    for (const i of mf.icons ?? []) expect(fs.existsSync(path.join("public", i.src.split("?")[0]))).toBe(true);
    expect(fs.existsSync("public/icons/apple-touch-icon.png")).toBe(true);
  });
  it("service worker only fetches pages and build assets, never API or receipt images", () => {
    const sw = fs.readFileSync("public/sw.js", "utf8");
    expect(sw).toContain('req.method !== "GET"');
    expect(sw).toContain("/_next/static/");
    expect(sw).not.toMatch(/["'`]\/api/);
    expect(sw).not.toMatch(/\/files/);
    expect(fs.existsSync("public/offline.html")).toBe(true);
  });
});

describe("listDrafts details", () => {
  it("returns date, total, thumbnail and a hide notice from day 25", async () => {
    const { getDb } = await import("@/db");
    const S = await import("@/db/schema");
    const db = getDb();
    db.insert(S.users).values({ id: "dl", email: "dl@example.com", passwordHash: "h", role: "user" }).run();
    const now = Date.now();
    const mk = (id: string, ageDays: number) => {
      db.insert(S.expenses).values({ id, userId: "dl", isDraft: true, vendor: "V", date: "2026-05-01", totalCents: 1234, createdAt: new Date(now - ageDays * 86_400_000 - 1000).toISOString() }).run();
      db.insert(S.expenseFiles).values({ id: `f-${id}`, expenseId: id, kind: "image", originalPath: "o", thumbPath: "t", mime: "image/jpeg" }).run();
    };
    mk("dl-new", 1); mk("dl-old", 26); mk("dl-gone", 31);
    const rows = m.expenses.listDrafts("dl", now);
    expect(rows.map((r) => r.id)).toEqual(["dl-new", "dl-old"]);
    expect(rows[0]).toMatchObject({ date: "2026-05-01", totalCents: 1234, thumbFileId: "f-dl-new", hiddenInDays: null });
    expect(rows[1].hiddenInDays).toBe(4);
    expect(m.expenses.listDrafts("someone-else", now)).toEqual([]);
  });
});

describe("listDrafts shows every draft", () => {
  it("returns more than ten, so the oldest still carry their hide notice", async () => {
    const { getDb } = await import("@/db");
    const S = await import("@/db/schema");
    const db = getDb();
    db.insert(S.users).values({ id: "dl12", email: "dl12@example.com", passwordHash: "h", role: "user" }).run();
    const now = Date.now();
    for (let i = 0; i < 12; i++) {
      const id = `d12-${i}`;
      // i = 0 is the oldest (27 days); the rest are 1–11 days old.
      db.insert(S.expenses).values({ id, userId: "dl12", isDraft: true, createdAt: new Date(now - (i === 0 ? 27 : i) * 86_400_000 - 1000).toISOString() }).run();
      db.insert(S.expenseFiles).values({ id: `f-${id}`, expenseId: id, kind: "image", originalPath: "o", thumbPath: "t", mime: "image/jpeg" }).run();
    }
    const rows = m.expenses.listDrafts("dl12", now);
    expect(rows).toHaveLength(12);
    expect(rows.find((r) => r.id === "d12-0")?.hiddenInDays).toBe(3);
  });
});
