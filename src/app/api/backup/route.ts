import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { currentUserId, denyUnlessAdmin } from "@/lib/api";
import { securityLog } from "@/lib/security-log";
import { createBackupStream, recordBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

/** GET /api/backup: downloads a zip of the database and every receipt file. */
export async function GET() {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  try {
    const now = new Date();
    const stream = await createBackupStream(now);
    const userId = await currentUserId();
    recordBackup(userId, now);
    securityLog("backup_download", { user: userId });
    const name = `receipts-backup-${now.toISOString().slice(0, 10)}.zip`;
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Could not create the backup." }, { status: 500 });
  }
}
