import path from "node:path";

export interface StorageStatus { risk: boolean; message: string }

/**
 * On Railway, files outside an attached volume are wiped on every deploy. Railway sets
 * RAILWAY_VOLUME_MOUNT_PATH only when a volume is attached, so we can tell whether the
 * data folder is on one. Elsewhere (Docker on your own machine, local dev) we can't tell, so no warning.
 */
export function storageStatus(env: Record<string, string | undefined> = process.env): StorageStatus {
  const onRailway = !!(env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID || env.RAILWAY_SERVICE_ID);
  if (!onRailway) return { risk: false, message: "" };
  const mount = env.RAILWAY_VOLUME_MOUNT_PATH;
  const data = path.resolve(env.DATA_DIR ?? "./data");
  if (!mount) return { risk: true, message: "No storage volume is attached, so your receipts and mileage are erased every time the app is redeployed." };
  if (path.resolve(mount) !== data) return { risk: true, message: `The storage volume is mounted at ${mount} but the app saves to ${data}, so everything is erased on each redeploy.` };
  return { risk: false, message: "" };
}
