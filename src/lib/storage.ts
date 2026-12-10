import fs from "node:fs";
import path from "node:path";

type Env = Record<string, string | undefined>;
export interface StorageStatus { risk: boolean; message: string }

/**
 * Where the database and receipt files live. On Railway, the attached volume's mount path
 * (RAILWAY_VOLUME_MOUNT_PATH) always wins, so a wrong or missing DATA_DIR can't send data to a
 * folder that is erased on every deploy. Everywhere else it is DATA_DIR, else ./data.
 */
export function resolveDataDir(env: Env = process.env): string {
  const volume = env.RAILWAY_VOLUME_MOUNT_PATH;
  return path.resolve(volume ? volume : env.DATA_DIR ?? "./data");
}

/** On Railway with no volume at all, data is erased on every deploy. (Elsewhere we can't tell, so no warning.) */
export function storageStatus(env: Env = process.env): StorageStatus {
  const onRailway = !!(env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID || env.RAILWAY_SERVICE_ID);
  if (onRailway && !env.RAILWAY_VOLUME_MOUNT_PATH)
    return { risk: true, message: "No storage volume is attached, so your receipts and mileage are erased every time the app is redeployed." };
  return { risk: false, message: "" };
}

export interface DiskSpace { freeBytes: number; totalBytes: number }

/** Free and total space on the disk holding the data folder, or null if it can't be read. */
export function diskSpace(dir: string = resolveDataDir()): DiskSpace | null {
  try {
    const s = fs.statfsSync(dir);
    const totalBytes = s.blocks * s.bsize;
    return totalBytes > 0 ? { freeBytes: s.bavail * s.bsize, totalBytes } : null;
  } catch {
    return null;
  }
}

/** A warning for admins once less than 20% of the data disk is free. */
export function diskWarning(d: DiskSpace | null): string | null {
  if (!d || d.freeBytes / d.totalBytes >= 0.2) return null;
  return `Only ${Math.floor((d.freeBytes / d.totalBytes) * 100)}% of the data disk is free. Download a backup, then make the volume larger in Railway before it fills and receipts can't be saved.`;
}
